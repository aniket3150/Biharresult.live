import fs from "node:fs";
import path from "node:path";
import { getRepoRoot, readJson, writeJson, normalizeUrl, todayIso, nowIso, safeFetch } from "./utils.mjs";
import { AutomationDB } from "./db.mjs";
import { discoverUpdates } from "./discover.mjs";
import { loadExistingPostsData, classifyCandidate, collapseMultiSourceCandidates, verifyCandidate } from "./verify.mjs";
import { generateArticle } from "./generate.mjs";
import { validateGeneratedArticle } from "./validate.mjs";
import { publishPost, updateExistingPost } from "./publish.mjs";
import { runSiteQa } from "./qa.mjs";

async function sendAlertWebhook(report) {
  const hook = process.env.ALERT_WEBHOOK_URL;
  if (!hook) return;
  const failedSources = report.sourcesChecked.filter((s) => s.status === "FAILED").length;
  const totalAttempted = report.sourcesChecked.filter((s) => s.status !== "SKIPPED").length;
  const shouldAlert = !report.qa?.ok || report.errors.length > 0 || (totalAttempted >= 5 && failedSources / totalAttempted > 0.6);
  if (!shouldAlert) return;

  try {
    await safeFetch(
      hook,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: `[BiharResult.Live Monitor Alert] date=${report.date} tier=${report.tier} qaOk=${report.qa?.ok} errors=${report.errors.length} failedSources=${failedSources}/${totalAttempted}`
        })
      },
      1,
      8000
    );
  } catch {
    // Never crash monitoring due to webhook error
  }
}

export async function runMonitoringCycle(options = {}) {
  const repoRoot = getRepoRoot(options.repoRoot);
  const dryRun = Boolean(options.dryRun);
  const tier = options.tier || "all";
  const force = Boolean(options.force);
  const skipRateLimit = Boolean(options.skipRateLimit);
  const startedAt = nowIso();
  const today = todayIso();

  const configPath = path.join(repoRoot, "automation", "sources.json");
  const statePath = path.join(repoRoot, "automation", "state", "processed.json");
  const config = options.configOverride || readJson(configPath);
  const state = readJson(statePath, {
    lastRunAt: null,
    processedUrls: [],
    processedSlugs: [],
    processedAdvtNos: [],
    sourceStats: {}
  });

  const maxPosts = Number(options.maxPosts ?? config.defaultMaxPostsPerRun ?? 5);
  const db = new AutomationDB(repoRoot);
  const preRunBackup = !dryRun ? db.createBackup("pre-run") : null;

  db.syncSourcesFromConfig(config);
  db.syncPostsFromSite();
  const existingPosts = loadExistingPostsData(repoRoot);

  const report = {
    date: today,
    startedAt,
    finishedAt: null,
    dryRun,
    tier,
    maxPosts,
    sourcesChecked: [],
    discoveredRawCount: 0,
    multiSourceCollapsed: 0,
    discoveredCount: 0,
    duplicatesSkipped: [],
    verifiedCount: 0,
    published: [],
    comingSoonPublished: [],
    updated: [],
    needsReview: [],
    errors: [],
    retriedJobs: 0,
    qa: null
  };

  // Process any pending failed SOURCE_FETCH jobs whose backoff has elapsed
  const failedJobsTbl = db.loadTable("failed-jobs");
  const nowMs = Date.now();
  for (const job of failedJobsTbl.items) {
    if (job.status === "PENDING" && (!job.nextRetryAt || Date.parse(job.nextRetryAt) <= nowMs)) {
      if (job.type === "SOURCE_FETCH" && job.payload?.sourceId) {
        const srcRow = db.loadTable("sources").items[job.payload.sourceId];
        if (srcRow) {
          srcRow.backoffUntil = null;
          srcRow.nextCheckAfter = null;
          report.retriedJobs++;
        }
      }
    }
  }

  // 1. Discover updates across enabled, due sources
  const { candidates: rawCandidates, sourceReport } = await discoverUpdates(config, state, {
    db,
    tier,
    force,
    skipRateLimit
  });
  report.sourcesChecked = sourceReport;
  report.discoveredRawCount = rawCandidates.length;

  // Resolve any previously failed SOURCE_FETCH jobs that succeeded now
  for (const s of sourceReport) {
    if (s.status === "OK" || s.status === "UNCHANGED") {
      for (const job of db.loadTable("failed-jobs").items) {
        if (job.type === "SOURCE_FETCH" && job.payload?.sourceId === s.id && (job.status === "PENDING" || job.status === "RETRYING")) {
          db.resolveFailedJob(job.jobId, `Recovered on ${nowIso()}`);
        }
      }
    }
  }

  // 2. Collapse multi-source duplicates (e.g., same exam spotted on 3 websites)
  const { uniqueCandidates, collapsedCount } = collapseMultiSourceCandidates(rawCandidates, db);
  report.multiSourceCollapsed = collapsedCount;
  report.discoveredCount = uniqueCandidates.length;

  // Load 301-redirected paths from .htaccess so automation NEVER recreates a pruned/redirected post
  const redirectedPaths = new Set();
  const htPath = path.join(repoRoot, ".htaccess");
  if (fs.existsSync(htPath)) {
    const ht = fs.readFileSync(htPath, "utf8");
    for (const m of ht.matchAll(/RewriteRule\s+\^([^\s]+)\s+([^\s]+)\s+\[[^\]]*R=301/g)) {
      const src = m[1].replace(/\\\./g, ".").replace(/\$$/, "");
      if (src) redirectedPaths.add(src);
    }
  }

  // 3. Process each unique candidate through dedupe -> verify -> generate -> validate -> publish/update
  for (const candidate of uniqueCandidates) {
    if (report.published.length + report.comingSoonPublished.length + report.updated.length >= maxPosts) break;

    const excluded = (config.excludeTitlePatterns || []).find((p) => new RegExp(p, "i").test(candidate.title));
    if (excluded) {
      report.duplicatesSkipped.push({ title: candidate.title, reason: `excluded-by-config:${excluded}` });
      continue;
    }

    const classification = classifyCandidate(candidate, state, existingPosts, db);
    if (classification.action === "SKIP_DUPLICATE") {
      report.duplicatesSkipped.push({ title: candidate.title, reason: classification.reason });
      continue;
    }

    if (classification.action !== "UPDATE_EXISTING") {
      const targetRelUrl = `posts/${candidate.folder}/${candidate.slug}.html`;
      if (redirectedPaths.has(targetRelUrl) || fs.existsSync(path.join(repoRoot, targetRelUrl))) {
        const skipReason = redirectedPaths.has(targetRelUrl) ? "redirected-in-htaccess" : "file-already-exists";
        report.duplicatesSkipped.push({ title: candidate.title, reason: skipReason });
        if (!dryRun && !state.processedSlugs.includes(candidate.slug)) {
          state.processedSlugs.push(candidate.slug);
        }
        continue;
      }
    }

    const verification = await verifyCandidate(candidate, config, db);
    if (verification.verified) report.verifiedCount++;

    if (!verification.verified) {
      const item = {
        detectedAt: candidate.detectedAt || nowIso(),
        candidate,
        verification,
        classification: classification.action,
        existingPostUrl: classification.existingPost?.url || null,
        decision: "NEEDS_REVIEW",
        reasons: verification.reasons
      };
      report.needsReview.push({ title: candidate.title, reasons: verification.reasons });
      db.recordUpdateEvent({
        firstDetectedAt: candidate.detectedAt || nowIso(),
        lastCheckedAt: nowIso(),
        title: candidate.title,
        sourceId: candidate.sourceId,
        sourceUrl: candidate.sourceUrl,
        officialUrl: verification.officialUrl,
        previousStatus: classification.existingPost?.status || null,
        newStatus: null,
        previousStage: classification.currentStage || null,
        newStage: candidate.lifecycleStage || null,
        verificationStatus: verification.verificationStatus,
        action: verification.conflicts?.length ? "CONFLICT_FLAGGED" : "QUEUED_REVIEW",
        changes: verification.reasons,
        evidence: { mergedSources: candidate.mergedSources || [], conflicts: verification.conflicts || [] }
      });
      if (!dryRun) {
        writeJson(path.join(repoRoot, "automation", "review-queue", `${today}-${candidate.slug}.json`), item);
      }
      continue;
    }

    const existingCtx =
      classification.action === "UPDATE_EXISTING"
        ? {
            title: classification.existingPost.title,
            previousStage: classification.currentStage,
            status: classification.existingPost.status
          }
        : null;

    const gen = await generateArticle(candidate, verification, existingCtx);
    if (!gen.ok) {
      report.needsReview.push({ title: candidate.title, reasons: [gen.error] });
      report.errors.push(`${candidate.slug}: ${gen.error}`);
      db.enqueueFailedJob("GENERATE", { key: `gen:${candidate.slug}`, slug: candidate.slug, title: candidate.title }, gen.error);
      continue;
    }

    const val = validateGeneratedArticle(gen.article, candidate, verification, config);
    if (val.decision !== "AUTO_PUBLISH") {
      report.needsReview.push({ title: candidate.title, reasons: val.reasons });
      if (!dryRun) {
        writeJson(path.join(repoRoot, "automation", "review-queue", `${today}-${candidate.slug}.json`), {
          detectedAt: candidate.detectedAt || nowIso(),
          candidate,
          verification,
          article: gen.article,
          classification: classification.action,
          existingPostUrl: classification.existingPost?.url || null,
          decision: "NEEDS_REVIEW",
          reasons: val.reasons
        });
      }
      continue;
    }

    if (classification.action === "UPDATE_EXISTING") {
      const existing = classification.existingPost;
      if (dryRun) {
        report.updated.push({
          id: existing.id,
          title: existing.title,
          relUrl: existing.url,
          liveUrl: `https://biharresult.live/${existing.url}`,
          previousStage: classification.currentStage,
          newStage: classification.incomingStage,
          transitionType: classification.transitionType,
          reason: classification.reason,
          provider: gen.provider,
          dryRunSimulated: true
        });
      } else {
        const postsDataFile = path.join(repoRoot, "js", "posts-data.js");
        const sitemapFile = path.join(repoRoot, "sitemap.xml");
        const targetHtmlFile = path.join(repoRoot, String(existing.url || "").replace(/^\/+/, ""));
        const snapPostsData = fs.readFileSync(postsDataFile, "utf8");
        const snapSitemap = fs.readFileSync(sitemapFile, "utf8");
        const snapHtml = fs.existsSync(targetHtmlFile) ? fs.readFileSync(targetHtmlFile, "utf8") : null;
        const snapExisting = { ...existing };
        try {
          const upd = updateExistingPost(existing, gen.article, candidate, verification, {
            repoRoot,
            db,
            provider: gen.provider,
            currentStage: classification.currentStage,
            existingExam: classification.existingExam,
            transitionType: classification.transitionType
          });
          const postQa = runSiteQa(repoRoot);
          if (!postQa.ok) {
            // Atomic rollback for this single bad candidate + quarantine so it never fails in a loop!
            fs.writeFileSync(postsDataFile, snapPostsData, "utf8");
            fs.writeFileSync(sitemapFile, snapSitemap, "utf8");
            if (snapHtml !== null) fs.writeFileSync(targetHtmlFile, snapHtml, "utf8");
            Object.assign(existing, snapExisting);
            report.needsReview.push({
              title: existing.title,
              reasons: [`Auto-quarantined update after QA check failed: ${postQa.errors.join("; ")}`]
            });
            if (!state.processedUrls.includes(normalizeUrl(candidate.sourceUrl))) {
              state.processedUrls.push(normalizeUrl(candidate.sourceUrl));
            }
          } else {
            report.updated.push({ title: existing.title, ...upd, reason: classification.reason, provider: gen.provider });
            if (!state.processedUrls.includes(normalizeUrl(candidate.sourceUrl))) {
              state.processedUrls.push(normalizeUrl(candidate.sourceUrl));
            }
          }
        } catch (err) {
          fs.writeFileSync(postsDataFile, snapPostsData, "utf8");
          fs.writeFileSync(sitemapFile, snapSitemap, "utf8");
          if (snapHtml !== null) fs.writeFileSync(targetHtmlFile, snapHtml, "utf8");
          Object.assign(existing, snapExisting);
          report.needsReview.push({ title: existing.title, reasons: [`Update quarantined: ${err.message}`] });
          if (!state.processedUrls.includes(normalizeUrl(candidate.sourceUrl))) {
            state.processedUrls.push(normalizeUrl(candidate.sourceUrl));
          }
        }
      }
      continue;
    }

    // Action === NEW (either Confirmed Official Post or Verified Coming Soon Post)
    if (dryRun) {
      const sim = {
        title: gen.article.title,
        relUrl: `posts/${candidate.folder}/${candidate.slug}.html`,
        liveUrl: `https://biharresult.live/posts/${candidate.folder}/${candidate.slug}.html`,
        provider: gen.provider,
        verifiedOfficialUrl: verification.officialUrl,
        isComingSoon: Boolean(gen.article.isComingSoon),
        lifecycleStage: gen.article.lifecycleStage,
        dryRunSimulated: true
      };
      if (sim.isComingSoon) report.comingSoonPublished.push(sim);
      else report.published.push(sim);
    } else {
      const postsDataFile = path.join(repoRoot, "js", "posts-data.js");
      const sitemapFile = path.join(repoRoot, "sitemap.xml");
      const targetHtmlFile = path.join(repoRoot, "posts", candidate.folder, `${candidate.slug}.html`);
      const snapPostsData = fs.readFileSync(postsDataFile, "utf8");
      const snapSitemap = fs.readFileSync(sitemapFile, "utf8");
      const snapLen = existingPosts.length;
      try {
        const pub = publishPost(gen.article, candidate, verification, existingPosts, {
          repoRoot,
          db,
          provider: gen.provider
        });
        const postQa = runSiteQa(repoRoot);
        if (!postQa.ok) {
          // Atomic rollback for this single bad candidate + quarantine so automation NEVER enters a failure loop!
          fs.writeFileSync(postsDataFile, snapPostsData, "utf8");
          fs.writeFileSync(sitemapFile, snapSitemap, "utf8");
          if (fs.existsSync(targetHtmlFile)) fs.unlinkSync(targetHtmlFile);
          while (existingPosts.length > snapLen) existingPosts.shift();
          report.needsReview.push({
            title: gen.article.title,
            reasons: [`Auto-quarantined new post after QA check failed: ${postQa.errors.join("; ")}`]
          });
          if (!state.processedUrls.includes(normalizeUrl(candidate.sourceUrl))) {
            state.processedUrls.push(normalizeUrl(candidate.sourceUrl));
          }
          if (!state.processedSlugs.includes(candidate.slug)) {
            state.processedSlugs.push(candidate.slug);
          }
        } else {
          const rec = { title: gen.article.title, ...pub, provider: gen.provider };
          if (pub.isComingSoon) report.comingSoonPublished.push(rec);
          else report.published.push(rec);

          if (!state.processedUrls.includes(normalizeUrl(candidate.sourceUrl))) {
            state.processedUrls.push(normalizeUrl(candidate.sourceUrl));
          }
          if (!state.processedSlugs.includes(candidate.slug)) {
            state.processedSlugs.push(candidate.slug);
          }
          if (candidate.advtNo && !state.processedAdvtNos.includes(candidate.advtNo)) {
            state.processedAdvtNos.push(candidate.advtNo);
          }
        }
      } catch (err) {
        fs.writeFileSync(postsDataFile, snapPostsData, "utf8");
        fs.writeFileSync(sitemapFile, snapSitemap, "utf8");
        if (fs.existsSync(targetHtmlFile)) fs.unlinkSync(targetHtmlFile);
        while (existingPosts.length > snapLen) existingPosts.shift();
        report.needsReview.push({ title: candidate.title, reasons: [`Publish quarantined: ${err.message}`] });
        if (!state.processedUrls.includes(normalizeUrl(candidate.sourceUrl))) {
          state.processedUrls.push(normalizeUrl(candidate.sourceUrl));
        }
        if (!state.processedSlugs.includes(candidate.slug)) {
          state.processedSlugs.push(candidate.slug);
        }
      }
    }
  }

  // 4. Sitewide QA validation (with automatic DB rollback note if QA fails)
  report.qa = runSiteQa(repoRoot);
  if (!report.qa.ok) {
    report.errors.push(...report.qa.errors);
    if (preRunBackup && !dryRun) {
      db.restoreBackup(preRunBackup);
    }
  }

  report.finishedAt = nowIso();

  const workingCount = report.sourcesChecked.filter((s) => s.status === "OK" || s.status === "UNCHANGED").length;
  const failedCount = report.sourcesChecked.filter((s) => s.status === "FAILED" || s.status === "RESTRICTED").length;

  db.recordMonitoringLog({
    startedAt: report.startedAt,
    finishedAt: report.finishedAt,
    mode: dryRun ? "DRY_RUN" : "PRODUCTION",
    tier,
    sourcesChecked: report.sourcesChecked.length,
    sourcesWorking: workingCount,
    sourcesFailed: failedCount,
    discoveredCount: report.discoveredCount,
    newPosts: report.published.length,
    comingSoonPosts: report.comingSoonPublished.length,
    updatedPosts: report.updated.length,
    duplicatesPrevented: report.duplicatesSkipped.length + report.multiSourceCollapsed,
    pendingReview: report.needsReview.length,
    failedJobs: report.errors.length,
    qaOk: report.qa.ok
  });

  const md = `# Automation Monitoring Report — ${today} (${tier.toUpperCase()})

- **Mode:** ${dryRun ? "DRY-RUN (no site files modified)" : "PRODUCTION"}
- **Run Window:** ${report.startedAt} → ${report.finishedAt}
- **Max Auto-Publish Cap:** ${maxPosts}
- **Sources Checked:** ${report.sourcesChecked.length} (Working: ${workingCount}, Failed/Restricted: ${failedCount})
- **Raw Candidates Discovered:** ${report.discoveredRawCount} (Multi-source duplicates collapsed: ${report.multiSourceCollapsed})
- **Duplicates Skipped:** ${report.duplicatesSkipped.length}
- **Official Authorities Verified:** ${report.verifiedCount}
- **New Official Posts Published (${dryRun ? "Simulated" : "Live"}):** ${report.published.length}
- **Coming Soon Posts Published (${dryRun ? "Simulated" : "Live"}):** ${report.comingSoonPublished.length}
- **Existing Posts Updated In-Place (${dryRun ? "Simulated" : "Live"}):** ${report.updated.length}
- **Sent to NEEDS_REVIEW (Unverified / Conflict):** ${report.needsReview.length}
- **Sitewide QA:** ${report.qa.ok ? `PASS (${report.qa.htmlCount} HTML files, ${report.qa.sitemapUrlCount} sitemap URLs)` : `FAIL (${report.qa.errors.length} errors)`}

## Source Health
${report.sourcesChecked.map((s) => `- **${s.name}** (${s.id}): \`${s.status}\` — ${s.discovered} items${s.reason ? ` (${s.reason})` : ""}${s.error ? ` (${s.error})` : ""}`).join("\n")}

## Published Official Posts
${report.published.length ? report.published.map((p) => `- ${p.title} → \`${p.relUrl}\` (${p.provider})`).join("\n") : "- None in this run."}

## Published Coming Soon Trackers
${report.comingSoonPublished.length ? report.comingSoonPublished.map((p) => `- ${p.title} → \`${p.relUrl}\` (${p.provider})`).join("\n") : "- None in this run."}

## Updated Existing Posts (Exact URL & History Preserved)
${report.updated.length ? report.updated.map((u) => `- ${u.title} → \`${u.relUrl}\` [${u.previousStage || "?"} → ${u.newStage || "?"}] (${u.reason})`).join("\n") : "- None in this run."}

## Needs Review Queue (Unverified / Conflict)
${report.needsReview.length ? report.needsReview.map((r) => `- ${r.title} — ${r.reasons.join("; ")}`).join("\n") : "- None."}

## Errors & Warnings
${report.errors.length ? report.errors.map((e) => `- ${e}`).join("\n") : "- None."}
`;

  if (!dryRun) {
    state.lastRunAt = report.finishedAt;
    writeJson(statePath, state);
    const reportPath = path.join(repoRoot, "automation", "reports", `${today}.md`);
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, md, "utf8");
    writeJson(path.join(repoRoot, "automation", "state", "last-published-urls.json"), {
      date: today,
      updatedAt: report.finishedAt,
      urls: [
        ...report.published.map((p) => p.liveUrl),
        ...report.comingSoonPublished.map((p) => p.liveUrl),
        ...report.updated.map((u) => u.liveUrl)
      ]
    });
  }

  await sendAlertWebhook(report);
  return { report, markdown: md };
}

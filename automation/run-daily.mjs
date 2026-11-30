import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT, readJson, writeJson, normalizeUrl, todayIso } from "./lib/utils.mjs";
import { discoverUpdates } from "./lib/discover.mjs";
import { loadExistingPostsData, isDuplicateCandidate, verifyCandidate } from "./lib/verify.mjs";
import { generateArticle } from "./lib/generate.mjs";
import { validateGeneratedArticle } from "./lib/validate.mjs";
import { publishPost } from "./lib/publish.mjs";
import { runSiteQa } from "./lib/qa.mjs";

const args = process.argv.slice(2);
const DRY_RUN = args.includes("--dry-run") || process.env.DRY_RUN === "true";
const maxArg = args.find((a) => a.startsWith("--max-posts="));

const configPath = path.join(REPO_ROOT, "automation", "sources.json");
const statePath = path.join(REPO_ROOT, "automation", "state", "processed.json");
const config = readJson(configPath);
const state = readJson(statePath, { lastRunAt: null, processedUrls: [], processedSlugs: [], processedAdvtNos: [], sourceStats: {} });
const MAX_POSTS = Number(maxArg ? maxArg.split("=")[1] : process.env.MAX_POSTS || config.defaultMaxPostsPerRun || 2);

const today = todayIso();
const report = {
  date: today,
  dryRun: DRY_RUN,
  maxPosts: MAX_POSTS,
  sourcesChecked: [],
  discoveredCount: 0,
  duplicatesSkipped: [],
  verifiedCount: 0,
  published: [],
  needsReview: [],
  errors: [],
  qa: null
};

console.log(`[BiharResult.Live Automation] Starting run | date=${today} | dryRun=${DRY_RUN} | maxPosts=${MAX_POSTS}`);

const existingPosts = loadExistingPostsData();
const { candidates, sourceReport } = await discoverUpdates(config, state);
report.sourcesChecked = sourceReport;
report.discoveredCount = candidates.length;

for (const candidate of candidates) {
  if (report.published.length >= MAX_POSTS) break;

  const dup = isDuplicateCandidate(candidate, state, existingPosts);
  if (dup.duplicate) {
    report.duplicatesSkipped.push({ title: candidate.title, reason: dup.reason });
    continue;
  }

  const verification = await verifyCandidate(candidate, config);
  if (verification.verified) report.verifiedCount++;

  if (!verification.verified) {
    const item = { candidate, verification, decision: "NEEDS_REVIEW", reasons: verification.reasons };
    report.needsReview.push({ title: candidate.title, reasons: verification.reasons });
    if (!DRY_RUN) {
      writeJson(path.join(REPO_ROOT, "automation", "review-queue", `${today}-${candidate.slug}.json`), item);
    }
    continue;
  }

  const gen = await generateArticle(candidate, verification);
  if (!gen.ok) {
    report.needsReview.push({ title: candidate.title, reasons: [gen.error] });
    report.errors.push(`${candidate.slug}: ${gen.error}`);
    continue;
  }

  const val = validateGeneratedArticle(gen.article, candidate, verification, config);
  if (val.decision !== "AUTO_PUBLISH") {
    report.needsReview.push({ title: candidate.title, reasons: val.reasons });
    if (!DRY_RUN) {
      writeJson(path.join(REPO_ROOT, "automation", "review-queue", `${today}-${candidate.slug}.json`), {
        candidate,
        verification,
        article: gen.article,
        decision: "NEEDS_REVIEW",
        reasons: val.reasons
      });
    }
    continue;
  }

  if (DRY_RUN) {
    report.published.push({
      title: gen.article.title,
      relUrl: `posts/${candidate.folder}/${candidate.slug}.html`,
      liveUrl: `https://biharresult.live/posts/${candidate.folder}/${candidate.slug}.html`,
      provider: gen.provider,
      dryRunSimulated: true
    });
  } else {
    try {
      const pub = publishPost(gen.article, candidate, verification, existingPosts);
      report.published.push({ title: gen.article.title, ...pub, provider: gen.provider });
      state.processedUrls.push(normalizeUrl(candidate.sourceUrl));
      state.processedSlugs.push(candidate.slug);
      if (candidate.advtNo) state.processedAdvtNos.push(candidate.advtNo);
    } catch (err) {
      report.errors.push(`Publish error (${candidate.slug}): ${err.message}`);
    }
  }
}

report.qa = runSiteQa();
if (!report.qa.ok) {
  report.errors.push(...report.qa.errors);
}

const md = `# Daily Automation Report — ${today}

- **Mode:** ${DRY_RUN ? "DRY-RUN (no files modified)" : "PRODUCTION"}
- **Max Auto-Publish Cap:** ${MAX_POSTS}
- **Sources Checked:** ${report.sourcesChecked.length}
- **New Candidates Discovered:** ${report.discoveredCount}
- **Duplicates Skipped:** ${report.duplicatesSkipped.length}
- **Official Authorities Verified:** ${report.verifiedCount}
- **Published (${DRY_RUN ? "Simulated" : "Live"}):** ${report.published.length}
- **Sent to NEEDS_REVIEW:** ${report.needsReview.length}
- **Sitewide QA:** ${report.qa.ok ? `PASS (${report.qa.htmlCount} HTML files, ${report.qa.sitemapUrlCount} sitemap URLs)` : `FAIL (${report.qa.errors.length} errors)`}

## Source Health
${report.sourcesChecked.map((s) => `- **${s.name}** (${s.id}): \`${s.status}\` — ${s.discovered} items${s.error ? ` (${s.error})` : ""}`).join("\n")}

## Published Posts
${report.published.length ? report.published.map((p) => `- ${p.title} → \`${p.relUrl}\` (${p.provider})`).join("\n") : "- None in this run."}

## Needs Review Queue
${report.needsReview.length ? report.needsReview.map((r) => `- ${r.title} — ${r.reasons.join("; ")}`).join("\n") : "- None."}

## Errors & Warnings
${report.errors.length ? report.errors.map((e) => `- ${e}`).join("\n") : "- None."}
`;

if (!DRY_RUN) {
  state.lastRunAt = new Date().toISOString();
  writeJson(statePath, state);
  const reportPath = path.join(REPO_ROOT, "automation", "reports", `${today}.md`);
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, md, "utf8");
  writeJson(path.join(REPO_ROOT, "automation", "state", "last-published-urls.json"), {
    date: today,
    urls: report.published.map((p) => p.liveUrl)
  });
}

console.log(md);
if (!report.qa.ok) process.exit(1);

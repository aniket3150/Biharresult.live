import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {
  getRepoRoot,
  readJson,
  writeJson,
  nowIso,
  generateId,
  exponentialBackoffMs,
  normalizeUrl
} from "./utils.mjs";

const TABLE_DEFAULTS = {
  sources: { version: 2, updatedAt: null, items: {} },
  examinations: { version: 2, updatedAt: null, items: {} },
  posts: { version: 2, updatedAt: null, items: {} },
  "update-events": { version: 2, updatedAt: null, items: [] },
  "official-documents": { version: 2, updatedAt: null, items: {} },
  verifications: { version: 2, updatedAt: null, items: [] },
  "monitoring-logs": { version: 2, updatedAt: null, items: [] },
  "failed-jobs": { version: 2, updatedAt: null, items: [] },
  "dedupe-records": { version: 2, updatedAt: null, items: [] },
  "publication-history": { version: 2, updatedAt: null, items: [] },
  "discovered-sources": { version: 2, updatedAt: null, items: {} }
};

const MAX_LOG_ITEMS = {
  "update-events": 2000,
  verifications: 1500,
  "monitoring-logs": 500,
  "failed-jobs": 500,
  "dedupe-records": 1500,
  "publication-history": 1000
};

export class AutomationDB {
  constructor(repoRootOverride) {
    this.repoRoot = getRepoRoot(repoRootOverride);
    this.dbDir = path.join(this.repoRoot, "automation", "db");
    this.backupDir = path.join(this.dbDir, "backups");
    fs.mkdirSync(this.dbDir, { recursive: true });
    this._cache = {};
  }

  tablePath(name) {
    return path.join(this.dbDir, `${name}.json`);
  }

  loadTable(name) {
    if (!this._cache[name]) {
      const def = structuredClone(TABLE_DEFAULTS[name] || { version: 2, updatedAt: null, items: [] });
      const data = readJson(this.tablePath(name), def);
      if (!data || typeof data !== "object" || !("items" in data)) {
        this._cache[name] = def;
      } else {
        this._cache[name] = data;
      }
    }
    return this._cache[name];
  }

  saveTable(name) {
    const tbl = this.loadTable(name);
    tbl.updatedAt = nowIso();
    const limit = MAX_LOG_ITEMS[name];
    if (limit && Array.isArray(tbl.items) && tbl.items.length > limit) {
      tbl.items = tbl.items.slice(tbl.items.length - limit);
    }
    writeJson(this.tablePath(name), tbl);
  }

  saveAll() {
    for (const name of Object.keys(this._cache)) {
      this.saveTable(name);
    }
  }

  /** Sync source registry config into DB without overwriting runtime telemetry. */
  syncSourcesFromConfig(config) {
    const tbl = this.loadTable("sources");
    const ts = nowIso();
    for (const src of config.sources || []) {
      const prev = tbl.items[src.id] || {};
      tbl.items[src.id] = {
        id: src.id,
        name: src.name,
        url: src.url,
        type: src.type || "official-html",
        authority: src.authority || null,
        category: src.category || "Latest Jobs",
        reliability: src.reliability || "primary-official",
        sourcePriority: src.sourcePriority || (src.reliability === "secondary-discovery" ? 4 : 1),
        priorityTier: src.priorityTier || "medium",
        pollIntervalMinutes: Number(src.pollIntervalMinutes || (src.priorityTier === "high" ? 30 : src.priorityTier === "low" ? 360 : 120)),
        rateLimitMs: Number(src.rateLimitMs || 1500),
        enabled: prev.enabledOverride !== undefined ? prev.enabledOverride : src.enabled !== false,
        enabledOverride: prev.enabledOverride,
        pollIntervalOverride: prev.pollIntervalOverride,
        respectRobotsTxt: Boolean(src.respectRobotsTxt),
        lastCheckedAt: prev.lastCheckedAt || null,
        lastSuccessAt: prev.lastSuccessAt || null,
        nextCheckAfter: prev.nextCheckAfter || null,
        consecutiveFailures: prev.consecutiveFailures || 0,
        backoffUntil: prev.backoffUntil || null,
        etag: prev.etag || null,
        lastModified: prev.lastModified || null,
        contentHash: prev.contentHash || null,
        lastError: prev.lastError || null,
        status: prev.status || "NEVER_CHECKED",
        totalRuns: prev.totalRuns || 0,
        totalSuccesses: prev.totalSuccesses || 0,
        totalDiscovered: prev.totalDiscovered || 0,
        updatedAt: ts
      };
    }
    this.saveTable("sources");
    return tbl.items;
  }

  recordSourceCheck(sourceId, result) {
    const tbl = this.loadTable("sources");
    const prev = tbl.items[sourceId] || { id: sourceId, consecutiveFailures: 0, totalRuns: 0, totalSuccesses: 0, totalDiscovered: 0 };
    const ts = nowIso();
    const pollMinutes = Number(prev.pollIntervalOverride || prev.pollIntervalMinutes || 120);
    prev.lastCheckedAt = ts;
    prev.totalRuns = (prev.totalRuns || 0) + 1;

    if (result.ok) {
      prev.status = result.notModified ? "UNCHANGED" : "OK";
      prev.lastSuccessAt = ts;
      prev.consecutiveFailures = 0;
      prev.backoffUntil = null;
      prev.lastError = null;
      prev.totalSuccesses = (prev.totalSuccesses || 0) + 1;
      prev.totalDiscovered = (prev.totalDiscovered || 0) + (result.discovered || 0);
      if (result.etag !== undefined && result.etag) prev.etag = result.etag;
      if (result.lastModified !== undefined && result.lastModified) prev.lastModified = result.lastModified;
      if (result.contentHash) prev.contentHash = result.contentHash;
      prev.nextCheckAfter = new Date(Date.now() + pollMinutes * 60_000).toISOString();
    } else {
      prev.status = result.restricted ? "RESTRICTED" : "FAILED";
      prev.consecutiveFailures = (prev.consecutiveFailures || 0) + 1;
      prev.lastError = result.error || "Unknown error";
      const backoffMs = exponentialBackoffMs(prev.consecutiveFailures, 15 * 60_000, 12 * 3600_000);
      prev.backoffUntil = new Date(Date.now() + backoffMs).toISOString();
      prev.nextCheckAfter = prev.backoffUntil;
    }

    prev.updatedAt = ts;
    tbl.items[sourceId] = prev;
    this.saveTable("sources");
    return prev;
  }

  /** Sync published posts from js/posts-data.js into posts table and examinations table. */
  syncPostsFromSite() {
    const file = path.join(this.repoRoot, "js", "posts-data.js");
    if (!fs.existsSync(file)) return [];
    const code = fs.readFileSync(file, "utf8");
    const sb = { window: {} };
    vm.createContext(sb);
    vm.runInContext(code, sb);
    const sitePosts = Array.isArray(sb.window.postsData) ? sb.window.postsData : [];

    const postsTbl = this.loadTable("posts");
    const ts = nowIso();
    for (const p of sitePosts) {
      const relUrl = String(p.url || "").replace(/^\/+/, "");
      if (!relUrl) continue;
      const prev = postsTbl.items[relUrl] || {};
      const statusLower = String(p.status || "").toLowerCase();
      const isComingSoon =
        prev.isComingSoon ?? (statusLower.includes("coming soon") || statusLower.includes("expected") || statusLower.includes("awaited"));
      postsTbl.items[relUrl] = {
        id: p.id,
        url: relUrl,
        slug: path.basename(relUrl, ".html"),
        title: p.title,
        category: p.category,
        status: p.status,
        badge: p.badge || p.status,
        date: p.date,
        lastUpdated: p.lastUpdated || p.date,
        organization: p.organization,
        shortName: p.shortName,
        state: p.state || "All India",
        officialWebsite: p.officialWebsite || null,
        keywords: p.keywords || [],
        description: p.description || "",
        examId: prev.examId || null,
        lifecycleStage: prev.lifecycleStage || (isComingSoon ? "COMING_SOON" : null),
        isComingSoon,
        updateCount: prev.updateCount || 0,
        createdByAutomation: Boolean(prev.createdByAutomation),
        syncedAt: ts
      };
    }
    this.saveTable("posts");
    return sitePosts;
  }

  upsertExamination(exam) {
    const tbl = this.loadTable("examinations");
    const ts = nowIso();
    const id = exam.examId || generateId("exam");
    const prev = tbl.items[id] || {};
    const officialUrls = [...new Set([...(prev.officialUrls || []), ...(exam.officialUrls || [])].filter(Boolean))];
    const stageHistory = Array.isArray(prev.stageHistory) ? [...prev.stageHistory] : [];
    if (exam.lifecycleStage && exam.lifecycleStage !== prev.lifecycleStage) {
      stageHistory.push({
        fromStage: prev.lifecycleStage || null,
        toStage: exam.lifecycleStage,
        statusLabel: exam.status || exam.lifecycleStage,
        timestamp: ts,
        sourceUrl: exam.lastSourceUrl || null,
        note: exam.stageNote || null
      });
    }
    tbl.items[id] = {
      ...prev,
      ...exam,
      examId: id,
      officialUrls,
      stageHistory,
      firstDetectedAt: prev.firstDetectedAt || exam.firstDetectedAt || ts,
      lastCheckedAt: ts,
      lastUpdatedAt: ts
    };
    this.saveTable("examinations");
    return tbl.items[id];
  }

  findExaminationByPostUrl(relUrl) {
    const clean = String(relUrl || "").replace(/^\/+/, "");
    const tbl = this.loadTable("examinations");
    return Object.values(tbl.items).find((e) => e.postUrl === clean) || null;
  }

  recordUpdateEvent(event) {
    const tbl = this.loadTable("update-events");
    const ts = nowIso();
    const entry = {
      eventId: generateId("evt"),
      firstDetectedAt: event.firstDetectedAt || ts,
      lastCheckedAt: event.lastCheckedAt || ts,
      officialReleaseAt: event.officialReleaseAt || null,
      examId: event.examId || null,
      postUrl: event.postUrl || null,
      title: event.title || "",
      sourceId: event.sourceId || null,
      sourceUrl: event.sourceUrl || null,
      officialUrl: event.officialUrl || null,
      previousStatus: event.previousStatus || null,
      newStatus: event.newStatus || null,
      previousStage: event.previousStage || null,
      newStage: event.newStage || null,
      verificationStatus: event.verificationStatus || "UNVERIFIED",
      action: event.action || "DETECTED",
      changes: event.changes || [],
      evidence: event.evidence || null
    };
    tbl.items.push(entry);
    this.saveTable("update-events");
    return entry;
  }

  trackOfficialDocument(docInfo) {
    const tbl = this.loadTable("official-documents");
    const key = normalizeUrl(docInfo.url);
    const ts = nowIso();
    const prev = tbl.items[key];

    if (!prev) {
      const created = {
        docId: generateId("doc"),
        url: docInfo.url,
        normalizedUrl: key,
        examId: docInfo.examId || null,
        sourceId: docInfo.sourceId || null,
        title: docInfo.title || "",
        contentType: docInfo.contentType || "application/pdf",
        etag: docInfo.etag || null,
        lastModified: docInfo.lastModified || null,
        contentLength: docInfo.contentLength || null,
        sha256: docInfo.sha256 || null,
        firstSeenAt: ts,
        lastCheckedAt: ts,
        lastChangedAt: ts,
        versionCount: 1,
        versions: [
          {
            version: 1,
            seenAt: ts,
            etag: docInfo.etag || null,
            lastModified: docInfo.lastModified || null,
            contentLength: docInfo.contentLength || null,
            sha256: docInfo.sha256 || null
          }
        ]
      };
      tbl.items[key] = created;
      this.saveTable("official-documents");
      return { changeType: "NEW_DOCUMENT", document: created };
    }

    const hashChanged = Boolean(docInfo.sha256 && prev.sha256 && docInfo.sha256 !== prev.sha256);
    const etagChanged = Boolean(!docInfo.sha256 && docInfo.etag && prev.etag && docInfo.etag !== prev.etag);
    const lenChanged = Boolean(
      !docInfo.sha256 &&
        docInfo.contentLength &&
        prev.contentLength &&
        Number(docInfo.contentLength) !== Number(prev.contentLength)
    );
    const modChanged = Boolean(
      !docInfo.sha256 && docInfo.lastModified && prev.lastModified && docInfo.lastModified !== prev.lastModified
    );

    prev.lastCheckedAt = ts;
    if (docInfo.examId && !prev.examId) prev.examId = docInfo.examId;
    if (docInfo.title && !prev.title) prev.title = docInfo.title;

    if (hashChanged || etagChanged || lenChanged || modChanged) {
      prev.versionCount = (prev.versionCount || 1) + 1;
      prev.lastChangedAt = ts;
      prev.etag = docInfo.etag || prev.etag;
      prev.lastModified = docInfo.lastModified || prev.lastModified;
      prev.contentLength = docInfo.contentLength || prev.contentLength;
      prev.sha256 = docInfo.sha256 || prev.sha256;
      prev.versions = prev.versions || [];
      prev.versions.push({
        version: prev.versionCount,
        seenAt: ts,
        etag: docInfo.etag || null,
        lastModified: docInfo.lastModified || null,
        contentLength: docInfo.contentLength || null,
        sha256: docInfo.sha256 || null
      });
      tbl.items[key] = prev;
      this.saveTable("official-documents");
      return { changeType: "REPLACED_DOCUMENT", document: prev };
    }

    tbl.items[key] = prev;
    this.saveTable("official-documents");
    return { changeType: "UNCHANGED", document: prev };
  }

  recordVerification(record) {
    const tbl = this.loadTable("verifications");
    const entry = {
      verificationId: generateId("ver"),
      verifiedAt: record.verifiedAt || nowIso(),
      ...record
    };
    tbl.items.push(entry);
    this.saveTable("verifications");
    return entry;
  }

  recordDedupe(record) {
    const tbl = this.loadTable("dedupe-records");
    const entry = {
      recordId: generateId("dup"),
      detectedAt: nowIso(),
      ...record
    };
    tbl.items.push(entry);
    this.saveTable("dedupe-records");
    return entry;
  }

  recordPublication(record) {
    const tbl = this.loadTable("publication-history");
    const entry = {
      pubId: generateId("pub"),
      timestamp: nowIso(),
      ...record
    };
    tbl.items.push(entry);
    this.saveTable("publication-history");
    return entry;
  }

  recordMonitoringLog(log) {
    const tbl = this.loadTable("monitoring-logs");
    const entry = {
      runId: generateId("run"),
      loggedAt: nowIso(),
      ...log
    };
    tbl.items.push(entry);
    this.saveTable("monitoring-logs");
    return entry;
  }

  enqueueFailedJob(type, payload, error, maxAttempts = 5) {
    const tbl = this.loadTable("failed-jobs");
    const ts = nowIso();
    const key = payload?.key || `${type}:${payload?.sourceId || payload?.slug || payload?.url || generateId("job")}`;
    const existing = tbl.items.find((j) => j.key === key && (j.status === "PENDING" || j.status === "RETRYING"));
    if (existing) {
      existing.attempts += 1;
      existing.lastAttemptAt = ts;
      existing.error = String(error || existing.error);
      if (existing.attempts >= existing.maxAttempts) {
        existing.status = "EXHAUSTED";
        existing.nextRetryAt = null;
      } else {
        existing.status = "PENDING";
        existing.nextRetryAt = new Date(Date.now() + exponentialBackoffMs(existing.attempts, 5 * 60_000, 6 * 3600_000)).toISOString();
      }
      this.saveTable("failed-jobs");
      return existing;
    }

    const job = {
      jobId: generateId("job"),
      key,
      type,
      payload,
      error: String(error || "Unknown failure"),
      attempts: 1,
      maxAttempts,
      status: "PENDING",
      createdAt: ts,
      lastAttemptAt: ts,
      nextRetryAt: new Date(Date.now() + exponentialBackoffMs(1, 5 * 60_000, 6 * 3600_000)).toISOString()
    };
    tbl.items.push(job);
    this.saveTable("failed-jobs");
    return job;
  }

  resolveFailedJob(jobId, note = null) {
    const tbl = this.loadTable("failed-jobs");
    const job = tbl.items.find((j) => j.jobId === jobId);
    if (!job) return null;
    job.status = "RESOLVED";
    job.resolvedAt = nowIso();
    job.note = note;
    this.saveTable("failed-jobs");
    return job;
  }

  recordDiscoveredOfficialDomain(domain, sampleUrl, discoveredFrom) {
    const tbl = this.loadTable("discovered-sources");
    const key = String(domain || "").toLowerCase();
    if (!key) return null;
    const ts = nowIso();
    const prev = tbl.items[key];
    if (prev) {
      prev.occurrences = (prev.occurrences || 1) + 1;
      prev.lastSeenAt = ts;
      if (sampleUrl && !prev.sampleUrls.includes(sampleUrl) && prev.sampleUrls.length < 5) {
        prev.sampleUrls.push(sampleUrl);
      }
      tbl.items[key] = prev;
    } else {
      tbl.items[key] = {
        domain: key,
        sampleUrls: sampleUrl ? [sampleUrl] : [],
        discoveredFrom,
        firstSeenAt: ts,
        lastSeenAt: ts,
        occurrences: 1,
        status: "CANDIDATE"
      };
    }
    this.saveTable("discovered-sources");
    return tbl.items[key];
  }

  createBackup(label = "auto") {
    fs.mkdirSync(this.backupDir, { recursive: true });
    const stamp = nowIso().replace(/[:.]/g, "-");
    const snapshot = {
      createdAt: nowIso(),
      label,
      tables: {}
    };
    for (const name of Object.keys(TABLE_DEFAULTS)) {
      snapshot.tables[name] = this.loadTable(name);
    }
    const backupFile = path.join(this.backupDir, `${stamp}-${label}.json`);
    writeJson(backupFile, snapshot);

    // Keep last 15 backups to avoid unbounded repo growth
    const files = fs
      .readdirSync(this.backupDir)
      .filter((f) => f.endsWith(".json"))
      .sort();
    while (files.length > 15) {
      const oldest = files.shift();
      try {
        fs.unlinkSync(path.join(this.backupDir, oldest));
      } catch {
        // Ignore cleanup errors
      }
    }
    return backupFile;
  }

  restoreBackup(backupFilePath) {
    const snap = readJson(backupFilePath, null);
    if (!snap || !snap.tables) throw new Error(`Invalid backup snapshot: ${backupFilePath}`);
    for (const [name, data] of Object.entries(snap.tables)) {
      this._cache[name] = data;
      this.saveTable(name);
    }
    return true;
  }

  getDashboardSummary() {
    const sources = Object.values(this.loadTable("sources").items);
    const exams = Object.values(this.loadTable("examinations").items);
    const posts = Object.values(this.loadTable("posts").items);
    const events = this.loadTable("update-events").items;
    const logs = this.loadTable("monitoring-logs").items;
    const failedJobs = this.loadTable("failed-jobs").items;
    const dedupe = this.loadTable("dedupe-records").items;
    const docs = Object.values(this.loadTable("official-documents").items);
    const discoveredSources = Object.values(this.loadTable("discovered-sources").items);

    const reviewDir = path.join(this.repoRoot, "automation", "review-queue");
    let pendingReviewFiles = [];
    if (fs.existsSync(reviewDir)) {
      pendingReviewFiles = fs
        .readdirSync(reviewDir)
        .filter((f) => f.endsWith(".json"))
        .sort()
        .reverse();
    }

    const lastSuccessRun = [...logs].reverse().find((l) => l.qaOk !== false) || null;
    const workingSources = sources.filter((s) => s.enabled && (s.status === "OK" || s.status === "UNCHANGED")).length;
    const failedSources = sources.filter((s) => s.enabled && (s.status === "FAILED" || s.status === "RESTRICTED")).length;
    const comingSoonPosts = posts.filter((p) => p.isComingSoon || /coming soon|expected|awaited/i.test(String(p.status || ""))).length;
    const officialReleased = events.filter((e) => e.action === "CREATED" || e.action === "COMING_SOON_UPGRADED").length;
    const existingUpdated = events.filter((e) => e.action === "UPDATED" || e.action === "COMING_SOON_UPGRADED" || e.action === "CORRECTED").length;

    return {
      generatedAt: nowIso(),
      metrics: {
        totalSourcesMonitored: sources.length,
        enabledSources: sources.filter((s) => s.enabled).length,
        sourcesWorking: workingSources,
        sourcesFailed: failedSources,
        totalPostsIndexed: posts.length,
        totalExaminationsTracked: exams.length,
        totalOfficialDocumentsTracked: docs.length,
        newUpdatesDetected: events.length,
        comingSoonPosts,
        officialNotificationsReleased: officialReleased,
        existingPostsAutomaticallyUpdated: existingUpdated,
        duplicatePostsPrevented: dedupe.length,
        pendingVerification: pendingReviewFiles.length,
        failedPublishingJobs: failedJobs.filter((j) => j.status === "PENDING" || j.status === "RETRYING" || j.status === "EXHAUSTED").length,
        discoveredOfficialDomains: discoveredSources.filter((d) => d.status === "CANDIDATE").length,
        lastSuccessfulMonitoringTime: lastSuccessRun ? lastSuccessRun.finishedAt || lastSuccessRun.loggedAt : null
      },
      sources,
      recentEvents: events.slice(-60).reverse(),
      recentLogs: logs.slice(-20).reverse(),
      failedJobs: failedJobs.slice(-50).reverse(),
      recentDedupe: dedupe.slice(-30).reverse(),
      trackedDocuments: docs.slice(-40).reverse(),
      discoveredSources,
      pendingReviewCount: pendingReviewFiles.length
    };
  }
}

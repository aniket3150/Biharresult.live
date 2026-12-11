import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { getRepoRoot, readJson, writeJson, isOfficialDomain, nowIso, slugify } from "../lib/utils.mjs";
import { AutomationDB } from "../lib/db.mjs";
import { loadExistingPostsData } from "../lib/verify.mjs";
import { generateArticle } from "../lib/generate.mjs";
import { publishPost, updateExistingPost } from "../lib/publish.mjs";
import { runMonitoringCycle } from "../lib/engine.mjs";

const REPO_ROOT = getRepoRoot();
const HOST = process.env.ADMIN_HOST || "127.0.0.1";
const PORT = Number(process.env.ADMIN_PORT || 4310);
const ADMIN_TOKEN = process.env.ADMIN_DASHBOARD_TOKEN || crypto.randomBytes(24).toString("hex");
const TOKEN_IS_EPHEMERAL = !process.env.ADMIN_DASHBOARD_TOKEN;

function safeTokenCompare(provided, expected) {
  const a = Buffer.from(String(provided || ""), "utf8");
  const b = Buffer.from(String(expected || ""), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function isAuthenticated(req, expectedToken = ADMIN_TOKEN) {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ") && safeTokenCompare(authHeader.slice(7).trim(), expectedToken)) {
    return true;
  }
  const tokenHeader = req.headers["x-admin-token"];
  if (tokenHeader && safeTokenCompare(tokenHeader, expectedToken)) {
    return true;
  }
  const cookies = parseCookies(req);
  if (cookies.br_admin_session && safeTokenCompare(cookies.br_admin_session, expectedToken)) {
    return true;
  }
  return false;
}

async function readBodyJson(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) throw new Error("Request body too large");
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function getReviewQueueItems() {
  const dir = path.join(REPO_ROOT, "automation", "review-queue");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .reverse()
    .map((filename) => {
      const data = readJson(path.join(dir, filename), null);
      return data ? { filename, ...data } : null;
    })
    .filter(Boolean);
}

function sanitizeFilename(name) {
  const base = path.basename(String(name || ""));
  if (!base.endsWith(".json") || base.includes("..")) return null;
  return base;
}

export function createDashboardServer(repoRootOverride = null, tokenOverride = null) {
  const root = repoRootOverride || REPO_ROOT;
  const serverToken = tokenOverride || process.env.ADMIN_DASHBOARD_TOKEN || ADMIN_TOKEN;
  const dashboardHtmlPath = path.join(root, "automation", "dashboard", "index.html");
  const sourcesJsonPath = path.join(root, "automation", "sources.json");

  return http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${HOST}:${PORT}`);
    const pathname = url.pathname;

    try {
      // Serve login / dashboard UI shell (all /api/* data endpoints require auth!)
      if (req.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
        const html = fs.readFileSync(dashboardHtmlPath, "utf8");
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Frame-Options": "DENY",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"
        });
        res.end(html);
        return;
      }

      if (req.method === "POST" && pathname === "/api/auth/login") {
        const body = await readBodyJson(req);
        if (!safeTokenCompare(body.token, serverToken)) {
          sendJson(res, 401, { ok: false, error: "Invalid admin token" });
          return;
        }
        sendJson(
          res,
          200,
          { ok: true },
          { "Set-Cookie": `br_admin_session=${encodeURIComponent(serverToken)}; HttpOnly; SameSite=Strict; Path=/` }
        );
        return;
      }

      if (req.method === "POST" && pathname === "/api/auth/logout") {
        sendJson(res, 200, { ok: true }, { "Set-Cookie": "br_admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
        return;
      }

      if (!pathname.startsWith("/api/")) {
        sendJson(res, 404, { ok: false, error: "Not found" });
        return;
      }

      if (!isAuthenticated(req, serverToken)) {
        sendJson(res, 401, { ok: false, error: "Unauthorized — valid ADMIN_DASHBOARD_TOKEN required" });
        return;
      }

      const db = new AutomationDB(root);
      const config = readJson(sourcesJsonPath);
      db.syncSourcesFromConfig(config);
      db.syncPostsFromSite();

      // GET /api/summary — full dashboard metrics & tables
      if (req.method === "GET" && pathname === "/api/summary") {
        const summary = db.getDashboardSummary();
        sendJson(res, 200, { ok: true, summary, reviewQueue: getReviewQueueItems() });
        return;
      }

      // POST /api/sources/toggle — enable or disable a source
      if (req.method === "POST" && pathname === "/api/sources/toggle") {
        const { sourceId, enabled } = await readBodyJson(req);
        const src = (config.sources || []).find((s) => s.id === sourceId);
        if (!src) return sendJson(res, 404, { ok: false, error: "Source not found" });
        src.enabled = Boolean(enabled);
        writeJson(sourcesJsonPath, config);

        const tbl = db.loadTable("sources");
        if (tbl.items[sourceId]) {
          tbl.items[sourceId].enabled = Boolean(enabled);
          tbl.items[sourceId].enabledOverride = Boolean(enabled);
          db.saveTable("sources");
        }
        sendJson(res, 200, { ok: true, sourceId, enabled: src.enabled });
        return;
      }

      // POST /api/sources/frequency — update polling interval & tier
      if (req.method === "POST" && pathname === "/api/sources/frequency") {
        const { sourceId, pollIntervalMinutes, priorityTier } = await readBodyJson(req);
        const minutes = Math.max(15, Math.min(1440, Number(pollIntervalMinutes || 60)));
        const src = (config.sources || []).find((s) => s.id === sourceId);
        if (!src) return sendJson(res, 404, { ok: false, error: "Source not found" });
        src.pollIntervalMinutes = minutes;
        if (priorityTier && ["high", "medium", "low"].includes(priorityTier)) {
          src.priorityTier = priorityTier;
        }
        writeJson(sourcesJsonPath, config);

        const tbl = db.loadTable("sources");
        if (tbl.items[sourceId]) {
          tbl.items[sourceId].pollIntervalMinutes = minutes;
          tbl.items[sourceId].pollIntervalOverride = minutes;
          if (priorityTier) tbl.items[sourceId].priorityTier = priorityTier;
          tbl.items[sourceId].nextCheckAfter = null;
          db.saveTable("sources");
        }
        sendJson(res, 200, { ok: true, sourceId, pollIntervalMinutes: minutes, priorityTier: src.priorityTier });
        return;
      }

      // POST /api/sources/add — add a verified official source
      if (req.method === "POST" && pathname === "/api/sources/add") {
        const body = await readBodyJson(req);
        const name = String(body.name || "").trim();
        const sourceUrl = String(body.url || "").trim();
        const authority = String(body.authority || "").trim().toUpperCase() || null;
        const type = ["official-html", "official-rss", "official-sitemap", "official-api"].includes(body.type)
          ? body.type
          : "official-html";
        const pollIntervalMinutes = Math.max(15, Math.min(1440, Number(body.pollIntervalMinutes || 60)));
        const priorityTier = ["high", "medium", "low"].includes(body.priorityTier) ? body.priorityTier : "medium";

        if (!name || !sourceUrl) return sendJson(res, 400, { ok: false, error: "Name and URL are required" });
        if (!isOfficialDomain(sourceUrl, config.officialDomainAllowlist)) {
          return sendJson(res, 400, {
            ok: false,
            error: "URL domain is not on the official government/academic allowlist. Verify official status first."
          });
        }
        const id = slugify(body.id || name);
        if ((config.sources || []).some((s) => s.id === id)) {
          return sendJson(res, 409, { ok: false, error: `Source ID already exists: ${id}` });
        }

        const newSource = {
          id,
          name,
          url: sourceUrl,
          type,
          authority,
          category: String(body.category || "Latest Jobs"),
          reliability: "primary-official",
          sourcePriority: 1,
          priorityTier,
          pollIntervalMinutes,
          enabled: true,
          rateLimitMs: 1500
        };
        config.sources.push(newSource);
        writeJson(sourcesJsonPath, config);
        db.syncSourcesFromConfig(config);
        sendJson(res, 201, { ok: true, source: newSource });
        return;
      }

      // POST /api/review-queue/approve — manually approve and publish/update queued item
      if (req.method === "POST" && pathname === "/api/review-queue/approve") {
        const { filename, officialUrlOverride } = await readBodyJson(req);
        const safeName = sanitizeFilename(filename);
        if (!safeName) return sendJson(res, 400, { ok: false, error: "Invalid filename" });
        const filePath = path.join(root, "automation", "review-queue", safeName);
        if (!fs.existsSync(filePath)) return sendJson(res, 404, { ok: false, error: "Review item not found" });

        const item = readJson(filePath);
        const candidate = item.candidate;
        const verification = {
          ...(item.verification || {}),
          verified: true,
          verificationStatus: "MANUALLY_VERIFIED",
          officialUrl: officialUrlOverride || item.verification?.officialUrl || candidate.officialUrlHint,
          authority: item.verification?.authority || { key: "OFFICIAL", name: "Official Authority", state: "All India", url: officialUrlOverride || candidate.officialUrlHint }
        };
        if (!verification.officialUrl) {
          return sendJson(res, 400, { ok: false, error: "An official URL is required before approving publication." });
        }

        const gen = item.article
          ? { ok: true, provider: "manual-review-approved", article: item.article }
          : await generateArticle(candidate, verification);
        if (!gen.ok) return sendJson(res, 500, { ok: false, error: gen.error });

        const existingPosts = loadExistingPostsData(root);
        let result;
        if (item.existingPostUrl) {
          const existing = existingPosts.find((p) => p.url === item.existingPostUrl);
          if (existing) {
            result = updateExistingPost(existing, gen.article, candidate, verification, {
              repoRoot: root,
              db,
              provider: gen.provider
            });
          }
        }
        if (!result) {
          result = publishPost(gen.article, candidate, verification, existingPosts, {
            repoRoot: root,
            db,
            provider: gen.provider
          });
        }

        fs.unlinkSync(filePath);
        sendJson(res, 200, { ok: true, result });
        return;
      }

      // POST /api/review-queue/reject — reject and archive queued item
      if (req.method === "POST" && pathname === "/api/review-queue/reject") {
        const { filename, reason } = await readBodyJson(req);
        const safeName = sanitizeFilename(filename);
        if (!safeName) return sendJson(res, 400, { ok: false, error: "Invalid filename" });
        const filePath = path.join(root, "automation", "review-queue", safeName);
        if (!fs.existsSync(filePath)) return sendJson(res, 404, { ok: false, error: "Review item not found" });

        const item = readJson(filePath);
        db.recordUpdateEvent({
          title: item.candidate?.title || safeName,
          sourceId: item.candidate?.sourceId || null,
          sourceUrl: item.candidate?.sourceUrl || null,
          verificationStatus: "REJECTED_BY_ADMIN",
          action: "REJECTED",
          changes: [reason || "Rejected by admin during review"]
        });
        fs.unlinkSync(filePath);
        sendJson(res, 200, { ok: true, rejected: safeName });
        return;
      }

      // POST /api/failed-jobs/retry — reset backoff/status on a failed job for immediate retry
      if (req.method === "POST" && pathname === "/api/failed-jobs/retry") {
        const { jobId } = await readBodyJson(req);
        const tbl = db.loadTable("failed-jobs");
        const job = tbl.items.find((j) => j.jobId === jobId);
        if (!job) return sendJson(res, 404, { ok: false, error: "Failed job not found" });
        job.status = "PENDING";
        job.nextRetryAt = nowIso();
        if (job.attempts >= job.maxAttempts) job.maxAttempts = job.attempts + 2;
        db.saveTable("failed-jobs");

        if (job.type === "SOURCE_FETCH" && job.payload?.sourceId) {
          const sTbl = db.loadTable("sources");
          if (sTbl.items[job.payload.sourceId]) {
            sTbl.items[job.payload.sourceId].backoffUntil = null;
            sTbl.items[job.payload.sourceId].nextCheckAfter = null;
            db.saveTable("sources");
          }
        }
        sendJson(res, 200, { ok: true, job });
        return;
      }

      // POST /api/monitor/run — trigger an on-demand monitoring cycle
      if (req.method === "POST" && pathname === "/api/monitor/run") {
        const body = await readBodyJson(req);
        const out = await runMonitoringCycle({
          repoRoot: root,
          dryRun: body.dryRun !== false,
          tier: body.tier || "high",
          force: Boolean(body.force),
          maxPosts: Number(body.maxPosts || 3)
        });
        sendJson(res, 200, { ok: true, report: out.report });
        return;
      }

      sendJson(res, 404, { ok: false, error: "API endpoint not found" });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: String(err.message || err) });
    }
  });
}

if (process.argv[1]?.endsWith("server.mjs")) {
  const server = createDashboardServer();
  server.listen(PORT, HOST, () => {
    console.log(`[BiharResult.Live Admin Dashboard] Listening privately on http://${HOST}:${PORT}`);
    if (TOKEN_IS_EPHEMERAL) {
      console.log(`[BiharResult.Live Admin Dashboard] Ephemeral session token (set ADMIN_DASHBOARD_TOKEN env var for persistent token):`);
      console.log(`  ${ADMIN_TOKEN}`);
    } else {
      console.log(`[BiharResult.Live Admin Dashboard] Authenticated with ADMIN_DASHBOARD_TOKEN from environment.`);
    }
  });
}

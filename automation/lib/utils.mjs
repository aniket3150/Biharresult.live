import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const REPO_ROOT = path.resolve(
  new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")
);

export function getRepoRoot(overrideRoot) {
  return overrideRoot || process.env.BIHARRESULT_REPO_ROOT || REPO_ROOT;
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function sha256(input) {
  return crypto
    .createHash("sha256")
    .update(Buffer.isBuffer(input) ? input : String(input || ""), Buffer.isBuffer(input) ? undefined : "utf8")
    .digest("hex");
}

export function generateId(prefix = "id") {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;
}

export function exponentialBackoffMs(attempts, baseMs = 60_000, maxMs = 6 * 3600_000) {
  const n = Math.max(1, Number(attempts) || 1);
  return Math.min(maxMs, baseMs * Math.pow(2, n - 1));
}

export async function safeFetch(url, options = {}, retries = 2, timeoutMs = 15000) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          "User-Agent": "BiharResultLive-AutomationBot/2.0 (+https://biharresult.live/editorial-policy.html)",
          Accept: "application/json, text/html, application/xml, application/pdf;q=0.9, */*;q=0.8",
          ...(options.headers || {})
        }
      });
      clearTimeout(timer);
      if ((res.status >= 500 || res.status === 429) && attempt < retries) {
        const retryAfter = Number(res.headers.get("retry-after") || 0);
        const delayMs = retryAfter > 0 ? Math.min(retryAfter * 1000, 10000) : 1200 * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) await sleep(1200 * Math.pow(2, attempt));
    }
  }
  throw lastErr;
}

export function decodeHtml(str) {
  return String(str || "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&hellip;/g, "...")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function normalizeUrl(url) {
  try {
    const u = new URL(url);
    return `${u.origin}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return String(url || "").trim().toLowerCase().replace(/\/+$/, "");
  }
}

export function extractAdvtNo(text) {
  const s = String(text || "");
  const patterns = [
    /\b(?:advt\.?|advertisement|cen|rcn|notice|notification)\s*(?:no\.?|number)?\s*[:#-]?\s*([0-9]{1,3}\/[0-9]{2,4}(?:\([a-z0-9]+\))?)/i,
    /\b(?:cen|rcn)\s*(?:no\.?)?\s*[:#-]?\s*([0-9]{1,2}\/[0-9]{4})/i,
    /\b(?:advt\.?|advertisement)\s*(?:no\.?)?\s*[:#-]?\s*([a-z]{1,6}[-/][0-9]{1,4}[-/][0-9]{2,4})/i
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1].toUpperCase();
  }
  return null;
}

export function extractExamYear(text) {
  const matches = String(text || "").match(/\b(202[4-9]|203[0-5])\b/g);
  if (!matches || !matches.length) return null;
  // Prefer the most recent/highest year in the title (e.g., 2026-27 -> 2026 or 2027)
  return matches[0];
}

export function isOfficialDomain(url, allowlist) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    // Allow explicit test override when running local mock acceptance tests
    if (process.env.ALLOW_LOCALHOST_OFFICIAL === "true" && (host === "127.0.0.1" || host === "localhost")) {
      return true;
    }
    return (allowlist || []).some((d) => {
      const clean = String(d || "").toLowerCase();
      if (!clean) return false;
      if (clean.startsWith(".")) return host.endsWith(clean);
      return host === clean || host.endsWith(`.${clean}`);
    });
  } catch {
    return false;
  }
}

export function titleTokenSimilarity(a, b) {
  const tokA = new Set(
    String(a || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
  const tokB = new Set(
    String(b || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
  if (!tokA.size || !tokB.size) return 0;
  let inter = 0;
  for (const t of tokA) if (tokB.has(t)) inter++;
  return inter / Math.min(tokA.size, tokB.size);
}

export function readJson(filePath, fallback = {}) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmpPath, filePath);
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function nowIso() {
  return new Date().toISOString();
}

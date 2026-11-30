import fs from "node:fs";
import path from "node:path";

export const REPO_ROOT = path.resolve(new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
          "User-Agent": "BiharResultLive-AutomationBot/1.0 (+https://biharresult.live/editorial-policy.html)",
          Accept: "application/json, text/html, application/xml;q=0.9, */*;q=0.8",
          ...(options.headers || {})
        }
      });
      clearTimeout(timer);
      if (res.status >= 500 && attempt < retries) {
        await sleep(1200 * (attempt + 1));
        continue;
      }
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) await sleep(1200 * (attempt + 1));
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
  const m = String(text || "").match(/\b(?:advt\.?|advertisement|cen|notice)\s*(?:no\.?)?\s*[:#-]?\s*([0-9]{1,3}\/[0-9]{2,4}(?:\([a-z]\))?)/i);
  return m ? m[1].toUpperCase() : null;
}

export function isOfficialDomain(url, allowlist) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return allowlist.some((d) => host === d.replace(/^\./, "") || host.endsWith(d));
  } catch {
    return false;
  }
}

export function titleTokenSimilarity(a, b) {
  const tokA = new Set(String(a || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2));
  const tokB = new Set(String(b || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2));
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
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

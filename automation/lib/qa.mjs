import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { getRepoRoot } from "./utils.mjs";

const IGNORED_DIRS = new Set([
  ".git",
  ".github",
  "automation",
  "scripts",
  "docs",
  "node_modules",
  "reels-engine",
  "generated-reels"
]);

function walkHtml(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(full, list);
    else if (entry.name.endsWith(".html") && !entry.name.startsWith("google")) list.push(full);
  }
  return list;
}

export function runSiteQa(repoRootOverride) {
  const repoRoot = getRepoRoot(repoRootOverride);
  const errors = [];
  const warnings = [];
  const htmlFiles = walkHtml(repoRoot);

  // 1. Validate js/posts-data.js syntax + duplicate URL check + live URL set
  let postsCount = 0;
  const livePostUrls = new Set();
  try {
    const pd = fs.readFileSync(path.join(repoRoot, "js", "posts-data.js"), "utf8");
    const sb = { window: {} };
    vm.createContext(sb);
    vm.runInContext(pd, sb);
    if (!Array.isArray(sb.window.postsData) || sb.window.postsData.length === 0) {
      errors.push("js/posts-data.js did not export a non-empty postsData array");
    } else {
      postsCount = sb.window.postsData.length;
      for (const p of sb.window.postsData) {
        const u = String(p.url || "").replace(/^\/+/, "");
        if (livePostUrls.has(u)) {
          errors.push(`Duplicate post URL in js/posts-data.js: ${u}`);
        }
        livePostUrls.add(u);
        if (!fs.existsSync(path.join(repoRoot, u))) {
          errors.push(`Missing file referenced in js/posts-data.js: ${u}`);
        }
      }
    }
  } catch (err) {
    errors.push(`js/posts-data.js syntax error: ${err.message}`);
  }

  // 2. Validate sitemaps & RSS structure + duplicate <loc>
  let sitemapUrlCount = 0;
  for (const smFile of ["sitemap.xml", "sitemap-pages.xml", "sitemap-posts.xml", "sitemap-index.xml", "news-sitemap.xml", "rss.xml"]) {
    const full = path.join(repoRoot, smFile);
    if (!fs.existsSync(full)) {
      errors.push(`Missing required XML feed/sitemap: ${smFile}`);
      continue;
    }
    const content = fs.readFileSync(full, "utf8");
    if (smFile === "sitemap-index.xml") {
      if (!content.includes("<sitemapindex") || !content.includes("</sitemapindex>")) {
        errors.push(`${smFile} missing <sitemapindex> root`);
      }
    } else if (smFile === "rss.xml") {
      if (!content.includes("<rss") || !content.includes("</rss>")) {
        errors.push(`${smFile} missing <rss> root`);
      }
    } else {
      if (!content.includes("<urlset") || !content.includes("</urlset>")) {
        errors.push(`${smFile} missing <urlset> root`);
      }
      const locs = [...content.matchAll(/<loc>(https:\/\/biharresult\.live\/[^<]*)<\/loc>/g)].map((m) => m[1]);
      if (smFile === "sitemap.xml") sitemapUrlCount = locs.length;
      const seen = new Set();
      for (const loc of locs) {
        if (seen.has(loc)) errors.push(`Duplicate <loc> in ${smFile}: ${loc}`);
        seen.add(loc);
      }
    }
  }

  // 3. Validate .htaccess has ZERO 301 redirects colliding with LIVE post files
  const htPath = path.join(repoRoot, ".htaccess");
  if (fs.existsSync(htPath)) {
    const ht = fs.readFileSync(htPath, "utf8");
    for (const m of ht.matchAll(/RewriteRule\s+\^([^\s]+)\s+([^\s]+)\s+\[[^\]]*R=301/g)) {
      const src = m[1].replace(/\\\./g, ".").replace(/\$$/, "");
      if (src === "index.html") continue; // canonical /index.html -> / redirect is intentional
      if (livePostUrls.has(src) || (src.startsWith("posts/") && fs.existsSync(path.join(repoRoot, src)))) {
        errors.push(`.htaccess 301 redirect collides with live post: ${src} -> ${m[2]}`);
      }
    }
  }

  // 4. Validate all public HTML files (JSON-LD, internal hrefs, mojibake, duplicate heroes, secret exposure)
  const secretRegex = /(AIza[0-9A-Za-z\-_]{35}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{36}|AKIA[0-9A-Z]{16})/;
  const mojibakeRegex = /\uFFFD|Ãƒ|Ã‚|â€œ|â€™|à¤/;

  for (const file of htmlFiles) {
    const rel = path.relative(repoRoot, file).replace(/\\/g, "/");
    const raw = fs.readFileSync(file, "utf8");

    if (mojibakeRegex.test(raw)) {
      errors.push(`Mojibake / encoding corruption detected in ${rel}`);
    }
    if (secretRegex.test(raw)) {
      errors.push(`Potential secret/API key exposed in public HTML file: ${rel}`);
    }
    if (/<(?:meta|link|title|head|body)\b[^>]*>>/i.test(raw)) {
      errors.push(`Malformed double-angle-bracket HTML tag (>>) detected in ${rel}`);
    }

    for (const m of raw.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
      let parsed;
      try {
        parsed = JSON.parse(m[1]);
      } catch (err) {
        errors.push(`Invalid JSON-LD in ${rel}: ${err.message}`);
        continue;
      }
      const nodes = [];
      const collect = (o) => {
        if (!o || typeof o !== "object") return;
        if (Array.isArray(o)) { o.forEach(collect); return; }
        if (o["@graph"]) collect(o["@graph"]);
        if (o["@type"]) nodes.push(o);
      };
      collect(parsed);
      const todayIso = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
      for (const n of nodes) {
        const types = Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]];
        if (types.includes("JobPosting")) {
          if (n.baseSalary && n.baseSalary.value && typeof n.baseSalary.value === "object") {
            const v = n.baseSalary.value;
            const hasMin = v.minValue !== undefined && v.minValue !== null;
            const hasMax = v.maxValue !== undefined && v.maxValue !== null;
            if (hasMin && !hasMax) {
              errors.push(`JobPosting baseSalary.value has minValue without maxValue in ${rel}`);
            }
            if (hasMax && !hasMin) {
              errors.push(`JobPosting baseSalary.value has maxValue without minValue in ${rel}`);
            }
          }
          if (n.validThrough && /^\d{4}-\d{2}-\d{2}/.test(String(n.validThrough)) && String(n.validThrough).slice(0, 10) < todayIso) {
            warnings.push(`Expired JobPosting schema (validThrough=${n.validThrough}) in ${rel}`);
          }
        }
        if (types.includes("Article") || types.includes("NewsArticle")) {
          if (!n.image) {
            errors.push(`Article/NewsArticle schema missing image in ${rel}`);
          }
          if (typeof n.headline === "string" && n.headline.length > 110) {
            errors.push(`Article/NewsArticle headline > 110 chars (${n.headline.length}) in ${rel}`);
          }
        }
      }
    }

    for (const m of raw.matchAll(/<a\b[^>]*href="([^"]*search\.html\?[^"]*)"[^>]*>/gi)) {
      if (!/\brel="[^"]*\bnofollow\b/i.test(m[0])) {
        errors.push(`Crawl-trap search query link missing rel="nofollow" in ${rel} -> ${m[1]}`);
      }
    }

    for (const m of raw.matchAll(/href="([^"]+)"/gi)) {
      const h = m[1];
      if (/^(https?:|mailto:|tel:|#|javascript:)/i.test(h)) continue;
      const clean = h.split("?")[0].split("#")[0];
      if (!clean) continue;
      const target = clean.startsWith("/") ? path.join(repoRoot, clean.slice(1)) : path.resolve(path.dirname(file), clean);
      if (!fs.existsSync(target)) {
        errors.push(`Broken internal link in ${rel} -> ${h}`);
      }
    }

    if (rel.startsWith("posts/")) {
      const figs = [...raw.matchAll(/<figure\b[\s\S]*?<\/figure>/gi)];
      if (figs.length > 1) {
        warnings.push(`Multiple <figure> elements in ${rel} (${figs.length})`);
      }
    }
  }

  // 5. Check public JS files for accidental secret leaks
  for (const jsFile of ["analytics.js", "js/main.js", "js/posts-data.js", "js/latest-updates-manual.js"]) {
    const p = path.join(repoRoot, jsFile);
    if (fs.existsSync(p) && secretRegex.test(fs.readFileSync(p, "utf8"))) {
      errors.push(`Potential secret/API key exposed in public JS file: ${jsFile}`);
    }
  }

  return {
    ok: errors.length === 0,
    htmlCount: htmlFiles.length,
    postsCount,
    sitemapUrlCount,
    warningsCount: warnings.length,
    warnings,
    errors
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("qa.mjs")) {
  const res = runSiteQa();
  console.log(JSON.stringify(res, null, 2));
  if (!res.ok) process.exit(1);
}

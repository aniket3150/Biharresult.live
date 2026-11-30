import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { REPO_ROOT } from "./utils.mjs";

function walkHtml(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "automation" || entry.name === "scripts" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(full, list);
    else if (entry.name.endsWith(".html") && !entry.name.startsWith("google")) list.push(full);
  }
  return list;
}

export function runSiteQa() {
  const errors = [];
  const htmlFiles = walkHtml(REPO_ROOT);

  // 1. Validate js/posts-data.js syntax
  try {
    const pd = fs.readFileSync(path.join(REPO_ROOT, "js", "posts-data.js"), "utf8");
    const sb = { window: {} };
    vm.createContext(sb);
    vm.runInContext(pd, sb);
    if (!Array.isArray(sb.window.postsData) || sb.window.postsData.length === 0) {
      errors.push("js/posts-data.js did not export a non-empty postsData array");
    }
  } catch (err) {
    errors.push(`js/posts-data.js syntax error: ${err.message}`);
  }

  // 2. Validate sitemap.xml structure
  const sm = fs.readFileSync(path.join(REPO_ROOT, "sitemap.xml"), "utf8");
  if (!sm.includes("<urlset") || !sm.includes("</urlset>")) {
    errors.push("sitemap.xml missing <urlset> root");
  }
  const smUrls = [...sm.matchAll(/<loc>(https:\/\/biharresult\.live\/[^<]*)<\/loc>/g)].length;

  // 3. Validate all HTML files (JSON-LD + internal hrefs)
  for (const file of htmlFiles) {
    const rel = path.relative(REPO_ROOT, file);
    const raw = fs.readFileSync(file, "utf8");

    for (const m of raw.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
      try {
        JSON.parse(m[1]);
      } catch (err) {
        errors.push(`Invalid JSON-LD in ${rel}: ${err.message}`);
      }
    }

    for (const m of raw.matchAll(/href="([^"]+)"/gi)) {
      const h = m[1];
      if (/^(https?:|mailto:|tel:|#|javascript:)/i.test(h)) continue;
      const clean = h.split("?")[0].split("#")[0];
      if (!clean) continue;
      const target = clean.startsWith("/") ? path.join(REPO_ROOT, clean.slice(1)) : path.resolve(path.dirname(file), clean);
      if (!fs.existsSync(target)) {
        errors.push(`Broken internal link in ${rel} -> ${h}`);
      }
    }
  }

  return { ok: errors.length === 0, htmlCount: htmlFiles.length, sitemapUrlCount: smUrls, errors };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("qa.mjs")) {
  const res = runSiteQa();
  console.log(JSON.stringify(res, null, 2));
  if (!res.ok) process.exit(1);
}

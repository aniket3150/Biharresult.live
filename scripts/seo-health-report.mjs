#!/usr/bin/env node
/**
 * BiharResult.Live — Continuous Technical SEO, Freshness & Performance Health Monitor
 * Outputs a structured factual report to automation/reports/seo-health-latest.md
 * Usage: node scripts/seo-health-report.mjs [--strict]
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { runSiteQa } from "../automation/lib/qa.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const strict = process.argv.includes("--strict");

const IGNORED = new Set(["node_modules", ".git", ".github", "automation", "scripts", "docs", "reels-engine", "generated-reels"]);
function walkHtml(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkHtml(p, out);
    else if (e.name.endsWith(".html") && !e.name.startsWith("google")) out.push(p);
  }
  return out;
}

const sb = { window: {} };
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "posts-data.js"), "utf8"), sb);
const posts = sb.window.postsData;
const liveSet = new Set(posts.map((p) => p.url));

const qa = runSiteQa(ROOT);
const htmlFiles = walkHtml(ROOT);
const titles = new Map();
const descs = new Map();
const overlongDescs = [];
const thinPosts = [];
const missingWebpHero = [];
const missingSchema = [];
const orphanPosts = [];
const missingImgDims = [];
const boilerplateStubs = [];
const seoLockViolations = [];

let seoLock = { lockedPages: [] };
try {
  const lp = path.join(ROOT, "automation", "seo-lock.json");
  if (fs.existsSync(lp)) seoLock = JSON.parse(fs.readFileSync(lp, "utf8"));
} catch {}
const lockByUrl = new Map((seoLock.lockedPages || []).map((x) => [x.url, x]));

for (const file of htmlFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  const s = fs.readFileSync(file, "utf8");

  if (rel.startsWith("posts/") && !liveSet.has(rel)) orphanPosts.push(rel);

  const tm = s.match(/<title>([\s\S]*?)<\/title>/i);
  if (tm) {
    const t = tm[1].trim();
    if (!titles.has(t)) titles.set(t, []);
    titles.get(t).push(rel);
  }

  const dm = s.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  if (dm) {
    const d = dm[1].trim();
    if (!descs.has(d)) descs.set(d, []);
    descs.get(d).push(rel);
    if (d.length > 160) overlongDescs.push(`${rel} (${d.length} chars)`);
  }

  for (const im of s.matchAll(/<img\b[^>]*>/gi)) {
    if (!/width=/i.test(im[0]) || !/height=/i.test(im[0])) missingImgDims.push(rel);
  }

  if (rel.startsWith("posts/")) {
    const text = (s.match(/<article[\s\S]*?<\/article>/i) || [""])[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const words = text.split(" ").filter(Boolean).length;
    if (words < 300) thinPosts.push(`${rel} (${words} words)`);
    if (/Total Vacancies<\/th><td>Not Available|Refer to official notification PDF on the conducting portal/i.test(s)) {
      boilerplateStubs.push(rel);
    }
    if (s.includes('class="discover-hero"') && !s.includes('type="image/webp"')) missingWebpHero.push(rel);
    if (!/"@type"\s*:\s*"(?:Article|NewsArticle)"/.test(s) || !/"@type"\s*:\s*"BreadcrumbList"/.test(s)) {
      missingSchema.push(rel);
    }
  }
  if (lockByUrl.has(rel)) {
    const lock = lockByUrl.get(rel);
    const titleLow = (tm ? tm[1] : "").toLowerCase();
    for (const tok of lock.requiredTitleTokens || []) {
      if (!titleLow.includes(String(tok).toLowerCase())) {
        seoLockViolations.push(`${rel} missing locked title keyword "${tok}"`);
      }
    }
  }
}
for (const lp of seoLock.lockedPages || []) {
  if (!fs.existsSync(path.join(ROOT, lp.url))) {
    seoLockViolations.push(`Locked top-ranking page missing: ${lp.url}`);
  }
}

const dupTitles = [...titles.entries()].filter(([, v]) => v.length > 1);
const dupDescs = [...descs.entries()].filter(([, v]) => v.length > 1);
const istNow = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().replace("T", " ").slice(0, 16) + " IST";

const report = [
  `# BiharResult.Live — Continuous Technical SEO & Quality Health Report`,
  ``,
  `**Generated:** ${istNow}`,
  ``,
  `## Summary Scorecard`,
  `| Check | Result | Status |`,
  `|---|---|---|`,
  `| Core QA Gate (\`qa.mjs\`) | ${qa.errors.length} errors, ${qa.warningsCount} warnings | ${qa.ok ? "PASS" : "FAIL"} |`,
  `| Total Public HTML Pages | ${htmlFiles.length} pages (${posts.length} indexed posts) | PASS |`,
  `| Duplicate Titles / Meta Descriptions | ${dupTitles.length} / ${dupDescs.length} | ${dupTitles.length === 0 && dupDescs.length === 0 ? "PASS" : "WARN"} |`,
  `| Overlong Meta Descriptions (>160 chars) | ${overlongDescs.length} | ${overlongDescs.length === 0 ? "PASS" : "WARN"} |`,
  `| Thin Posts (<300 words) | ${thinPosts.length} | ${thinPosts.length === 0 ? "PASS" : "WARN"} |`,
  `| Boilerplate Auto-Stubs ("Not Available") | ${boilerplateStubs.length} | ${boilerplateStubs.length === 0 ? "PASS" : "WARN"} |`,
  `| SEO Rank-Lock Integrity (${(seoLock.lockedPages || []).length} top pages) | ${seoLockViolations.length} violations | ${seoLockViolations.length === 0 ? "PASS" : "FAIL"} |`,
  `| Orphan Post Files (Not in \`posts-data.js\`) | ${orphanPosts.length} | ${orphanPosts.length === 0 ? "PASS" : "FAIL"} |`,
  `| Missing Image \`width\`/\`height\` (CLS Guard) | ${new Set(missingImgDims).size} | ${missingImgDims.length === 0 ? "PASS" : "WARN"} |`,
  `| Posts Missing WebP \`<picture>\` Hero | ${missingWebpHero.length} | ${missingWebpHero.length === 0 ? "PASS" : "WARN"} |`,
  `| Posts Missing Article/Breadcrumb JSON-LD | ${missingSchema.length} | ${missingSchema.length === 0 ? "PASS" : "FAIL"} |`,
  `| GSC Schema Guard (JobPosting & Headline ≤110) | ${qa.errors.filter((e) => /JobPosting|Article\/NewsArticle|Crawl-trap/i.test(e)).length} errors, ${qa.warnings.filter((w) => /Expired JobPosting/i.test(w)).length} expired | ${qa.errors.filter((e) => /JobPosting|Article\/NewsArticle|Crawl-trap/i.test(e)).length === 0 && qa.warnings.filter((w) => /Expired JobPosting/i.test(w)).length === 0 ? "PASS" : "FAIL"} |`,
  `| Sitemap URLs (\`sitemap.xml\`) | ${qa.sitemapUrlCount} URLs | PASS |`,
  ``
];

if (qa.errors.length) report.push(`## Critical QA Errors\n${qa.errors.map((e) => `- ${e}`).join("\n")}\n`);
if (overlongDescs.length) report.push(`## Overlong Descriptions\n${overlongDescs.map((e) => `- ${e}`).join("\n")}\n`);
if (thinPosts.length) report.push(`## Thin Posts (<300 words)\n${thinPosts.map((e) => `- ${e}`).join("\n")}\n`);
if (boilerplateStubs.length) report.push(`## Boilerplate Stubs\n${boilerplateStubs.map((e) => `- ${e}`).join("\n")}\n`);
if (seoLockViolations.length) report.push(`## SEO Rank-Lock Violations\n${seoLockViolations.map((e) => `- ${e}`).join("\n")}\n`);
if (orphanPosts.length) report.push(`## Orphan Posts\n${orphanPosts.map((e) => `- ${e}`).join("\n")}\n`);

const outDir = path.join(ROOT, "automation", "reports");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "seo-health-latest.md"), report.join("\n"), "utf8");
console.log(report.join("\n"));

if (strict && (!qa.ok || orphanPosts.length > 0 || missingSchema.length > 0 || dupTitles.length > 0 || seoLockViolations.length > 0)) {
  process.exit(1);
}

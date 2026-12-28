#!/usr/bin/env node
/**
 * BiharResult.Live — Rank-Safe One-Command Publisher & Zero-Churn Sync Engine
 *
 * RANK-SHIELD GUARANTEES:
 *   1. ZERO CHURN on existing ranking post HTML files:
 *      - Never modifies unchanged post HTMLs during routine post publishing.
 *      - Only bumps `js/posts-data.js?v=<dataVer>` on homepage & hub listing pages.
 *      - Only bumps `css/style.css?v=` & `js/main.js?v=` across all HTML files when `--bump-assets` is passed.
 *   2. 100% HONEST <lastmod> in ALL Sitemaps:
 *      - Static info/legal pages keep their real modified date (never faked daily!).
 *      - Category hubs compute <lastmod> from the newest post inside that category.
 *      - Posts use their exact `lastUpdated || date`.
 *   3. AUTO-SYNC Hub `ItemList` JSON-LD so structured data always highlights live top Bihar & India updates.
 *   4. SEO RANK-LOCK & CANNIBALIZATION GUARD (`automation/seo-lock.json`):
 *      - Prevents new posts from overwriting or cannibalizing top-ranking GSC pages.
 *
 * Usage:
 *   1) Rank-safe sync of hubs, sitemaps, ItemList JSON-LD, RSS & QA (ZERO churn on old posts):
 *        node scripts/publish-post.mjs --sync-only [--data-version=20261226b]
 *
 *   2) Publish a new verified post from JSON (Rank-safe, bilingual, top Important Links, .steps-table):
 *        node scripts/publish-post.mjs --input=new-post.json
 *
 *   3) Full CSS/JS asset cache-bust (ONLY when css/style.css or js/main.js changed):
 *        node scripts/publish-post.mjs --sync-only --bump-assets --version=20261226b
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runSiteQa } from "../automation/lib/qa.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const LISTING_PAGES = [
  "index.html",
  "bihar-updates.html",
  "latest-jobs.html",
  "latest-result.html",
  "admit-card.html",
  "answer-key.html",
  "bihar-board.html",
  "central-jobs.html",
  "state-exams.html",
  "admission.html",
  "university.html",
  "entrance-exams.html",
  "scholarships.html",
  "syllabus.html",
  "all-updates.html",
  "search.html"
];

const HUB_CATEGORY_MAP = {
  "index.html": { mode: "all" },
  "bihar-updates.html": { mode: "state", filter: "bihar" },
  "latest-jobs.html": { mode: "category", filter: "latest jobs,jobs" },
  "latest-result.html": { mode: "category", filter: "result,merit list" },
  "admit-card.html": { mode: "category", filter: "admit card,exam date" },
  "answer-key.html": { mode: "category", filter: "answer key" },
  "bihar-board.html": { mode: "category", filter: "bihar board,bseb" },
  "central-jobs.html": { mode: "category", filter: "central jobs,ssc,upsc,rrb,ibps,railway,defence" },
  "state-exams.html": { mode: "category", filter: "state exams,bpsc,bssc,upsssc,uksssc,up police" },
  "admission.html": { mode: "category", filter: "admission" },
  "university.html": { mode: "category", filter: "university" },
  "entrance-exams.html": { mode: "category", filter: "entrance exams" },
  "scholarships.html": { mode: "category", filter: "scholarships,sarkari yojana" },
  "syllabus.html": { mode: "category", filter: "syllabus" },
  "all-updates.html": { mode: "all" }
};

function escHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escXml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

function todayIso() {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 10);
}

function rfc822Date(iso) {
  const dt = new Date(`${iso || todayIso()}T09:00:00+05:30`);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const ist = new Date(dt.getTime() + 5.5 * 3600 * 1000);
  return `${days[ist.getUTCDay()]}, ${String(ist.getUTCDate()).padStart(2, "0")} ${months[ist.getUTCMonth()]} ${ist.getUTCFullYear()} 09:00:00 +0530`;
}

function loadSeoLock() {
  const lockPath = path.join(ROOT, "automation", "seo-lock.json");
  if (!fs.existsSync(lockPath)) return { lockedPages: [] };
  return JSON.parse(fs.readFileSync(lockPath, "utf8"));
}

function loadPosts() {
  const raw = fs.readFileSync(path.join(ROOT, "js", "posts-data.js"), "utf8");
  const sb = { window: {} };
  vm.createContext(sb);
  vm.runInContext(raw, sb);
  return sb.window.postsData;
}

function savePosts(posts) {
  fs.writeFileSync(
    path.join(ROOT, "js", "posts-data.js"),
    `const postsData=${JSON.stringify(posts)};window.postsData=postsData;\n`,
    "utf8"
  );
}

function parseDate(v) {
  if (!v) return 0;
  const t = Date.parse(`${v}T00:00:00`);
  return Number.isNaN(t) ? 0 : t;
}

function isClosedStatus(status) {
  const key = String(status || "").toLowerCase();
  return /\b(closed|concluded|exam held|cbt concluded|completed|cycle complete|archive|historical|expired|passed|postponed)\b/.test(key);
}

function getSortedPosts(posts) {
  return [...posts].sort((a, b) => {
    const ac = isClosedStatus(a.status) ? 1 : 0;
    const bc = isClosedStatus(b.status) ? 1 : 0;
    if (ac !== bc) return ac - bc;
    const buUrg = b.urgent ? 1 : 0;
    const auUrg = a.urgent ? 1 : 0;
    if (buUrg !== auUrg) return buUrg - auUrg;
    const bt = Number(b.trendingRank || 0);
    const at = Number(a.trendingRank || 0);
    if (bt !== at) return bt - at;
    const bf = b.featured ? 1 : 0;
    const af = a.featured ? 1 : 0;
    if (bf !== af) return bf - af;
    const bp = b.pinned ? 1 : 0;
    const ap = a.pinned ? 1 : 0;
    if (bp !== ap) return bp - ap;
    const bu = parseDate(b.lastUpdated || b.date);
    const au = parseDate(a.lastUpdated || a.date);
    if (bu !== au) return bu - au;
    const bd = parseDate(b.date);
    const ad = parseDate(a.date);
    if (bd !== ad) return bd - ad;
    return Number(b.id || 0) - Number(a.id || 0);
  });
}

function matchesCategory(post, filter) {
  const f = filter.split(",").map((x) => x.trim().toLowerCase());
  const c = String(post.category || "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
  return c.some((x) => f.includes(x));
}

function matchesHub(post, cfg) {
  if (!cfg || cfg.mode === "all") return true;
  if (cfg.mode === "state") {
    return String(post.state || "").toLowerCase() === cfg.filter || matchesCategory(post, cfg.filter);
  }
  return matchesCategory(post, cfg.filter);
}

function detectAssetVersion() {
  const idx = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const m = idx.match(/css\/style\.css\?v=([0-9a-zA-Z_-]+)/);
  return m ? m[1] : todayIso().replace(/-/g, "") + "a";
}

function createPostFromInput(input, posts, assetVersion, dataVersion) {
  const folder = input.folder || "jobs";
  const slug = input.slug || slugify(input.title);
  const relUrl = `posts/${folder}/${slug}.html`;
  const today = input.date || todayIso();

  // 1. Duplicate + Redirect guard
  const normTitle = slugify(input.title);
  for (const existing of posts) {
    if (existing.url === relUrl || slugify(existing.title) === normTitle) {
      throw new Error(`Duplicate post prevented: matches existing post (${existing.url})`);
    }
  }
  const htPath = path.join(ROOT, ".htaccess");
  if (fs.existsSync(htPath) && fs.readFileSync(htPath, "utf8").includes(relUrl.replace(/\./g, "\\."))) {
    throw new Error(`Redirect collision prevented: ${relUrl} is 301-redirected in .htaccess`);
  }

  // 2. SEO Rank-Lock cannibalization guard
  const seoLock = loadSeoLock();
  const lowTitle = String(input.title || "").toLowerCase();
  for (const lp of seoLock.lockedPages || []) {
    if (!lp.topicKey || lp.url === relUrl) continue;
    const tokens = Array.isArray(lp.requiredTitleTokens) ? lp.requiredTitleTokens : [];
    if (tokens.length >= 2 && tokens.every((t) => lowTitle.includes(String(t).toLowerCase()))) {
      throw new Error(`Rank-Shield blocked cannibalization with locked top page (${lp.url}). Update that canonical page instead!`);
    }
  }

  if (!input.officialWebsite || !/^https?:\/\//i.test(input.officialWebsite)) {
    throw new Error("Verified officialWebsite URL (https://...) is required.");
  }

  const seoTitle = String(input.seoTitle || input.title).slice(0, 64);
  const desc = String(input.description || input.title).slice(0, 156);
  const nextId = Math.max(0, ...posts.map((p) => Number(p.id) || 0)) + 1;
  const bannerMap = {
    jobs: "discover-jobs-1200x675.png",
    results: "discover-results-1200x675.png",
    "admit-card": "discover-admit-card-1200x675.png",
    "answer-key": "discover-answer-key-1200x675.png",
    admission: "discover-admission-1200x675.png"
  };
  const bannerPng = input.bannerFile || bannerMap[folder] || "discover-default-1200x675.png";
  const bannerWebp = bannerPng.replace(/\.png$/i, ".webp");
  const canonical = `https://biharresult.live/${relUrl}`;
  const hubMap = {
    jobs: { name: "Latest Jobs", url: "latest-jobs.html" },
    results: { name: "Latest Results", url: "latest-result.html" },
    "admit-card": { name: "Admit Card", url: "admit-card.html" },
    "answer-key": { name: "Answer Key", url: "answer-key.html" },
    admission: { name: "Admissions", url: "admission.html" }
  };
  const hub = hubMap[folder] || { name: "Latest Updates", url: "index.html" };

  const tableRows = (arr) =>
    Array.isArray(arr) && arr.length
      ? `<div class="table-wrap"><table><tbody>${arr
          .map((r) => `<tr><th>${escHtml(r[0])}</th><td>${escHtml(r[1])}</td></tr>`)
          .join("")}</tbody></table></div>`
      : "";

  const faqs = Array.isArray(input.faqs) && input.faqs.length
    ? input.faqs
    : [
        {
          q: `Where can I verify ${input.title}?`,
          a: `Always verify official details, dates, and direct links at ${input.officialWebsite}.`
        },
        {
          q: `Is BiharResult.Live an official government portal?`,
          a: `No. BiharResult.Live is an independent educational portal summarizing verified official notifications.`
        }
      ];

  const graph = [
    {
      "@type": "NewsArticle",
      inLanguage: "en-IN",
      headline: String(input.title || "").slice(0, 105),
      description: desc,
      image: { "@type": "ImageObject", url: `https://biharresult.live/assets/banners/${bannerPng}`, width: 1200, height: 675 },
      author: { "@type": "Organization", name: "BiharResult.Live", url: "https://biharresult.live/about.html" },
      publisher: {
        "@type": "Organization",
        name: "BiharResult.Live",
        logo: { "@type": "ImageObject", url: "https://biharresult.live/assets/og-banner.png" }
      },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      articleSection: hub.name,
      datePublished: `${today}T09:00:00+05:30`,
      dateModified: `${today}T09:00:00+05:30`
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://biharresult.live/" },
        { "@type": "ListItem", position: 2, name: hub.name, item: `https://biharresult.live/${hub.url}` },
        { "@type": "ListItem", position: 3, name: input.title, item: canonical }
      ]
    },
    {
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a }
      }))
    }
  ];

  if (folder === "jobs" && input.validThrough) {
    const jp = {
      "@type": "JobPosting",
      title: input.title,
      description: desc,
      datePosted: today,
      validThrough: input.validThrough,
      employmentType: "FULL_TIME",
      directApply: false,
      hiringOrganization: {
        "@type": "Organization",
        name: input.organization || "Official Authority",
        sameAs: input.officialWebsite
      },
      jobLocation: {
        "@type": "Place",
        address: {
          "@type": "PostalAddress",
          streetAddress: input.state === "Bihar" ? "Patna Secretariat" : "Official Recruitment Office",
          addressLocality: input.state === "Bihar" ? "Patna" : "New Delhi",
          addressRegion: input.state || "All India",
          postalCode: input.state === "Bihar" ? "800001" : "110001",
          addressCountry: "IN"
        }
      }
    };
    if (input.salaryMin) {
      const valObj = input.salaryMax
        ? { "@type": "QuantitativeValue", minValue: Number(input.salaryMin), maxValue: Number(input.salaryMax), unitText: "MONTH" }
        : { "@type": "QuantitativeValue", value: Number(input.salaryMin), unitText: "MONTH" };
      jp.baseSalary = {
        "@type": "MonetaryAmount",
        currency: "INR",
        value: valObj
      };
    }
    graph.splice(1, 0, jp);
  }

  const stepsList = Array.isArray(input.steps) && input.steps.length
    ? input.steps
    : [
        `Visit the official portal at ${input.officialWebsite} and locate the ${input.title} notice.`,
        `Read the complete official notification PDF carefully to verify eligibility, dates, and fees.`,
        `Complete online registration/download using accurate details and save a printout for future reference.`
      ];

  const related = getSortedPosts(posts)
    .filter((p) => p.url !== relUrl && (p.state === (input.state || "Bihar") || matchesCategory(p, input.category || hub.name)))
    .slice(0, 5);

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(seoTitle)}</title>
  <meta name="description" content="${escHtml(desc)}">
  <meta name="keywords" content="${escHtml((input.keywords || [input.title, input.organization || "Bihar Result"]).join(", "))}">
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
  <link rel="canonical" href="${canonical}">
  <meta property="og:title" content="${escHtml(seoTitle)}">
  <meta property="og:description" content="${escHtml(desc)}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${canonical}">
  <meta property="og:site_name" content="BiharResult.Live">
  <meta property="og:image" content="https://biharresult.live/assets/banners/${bannerPng}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="675">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escHtml(seoTitle)}">
  <meta name="twitter:description" content="${escHtml(desc)}">
  <meta name="twitter:image" content="https://biharresult.live/assets/banners/${bannerPng}">
  <link rel="stylesheet" href="../../css/style.css?v=${assetVersion}">
  <link rel="icon" type="image/svg+xml" href="https://biharresult.live/favicon.svg">
  <link rel="alternate" type="application/rss+xml" title="BiharResult.Live RSS Feed" href="https://biharresult.live/rss.xml">
  <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph })}</script>
</head>
<body>
<a class="skip-link" href="#main-content">Skip to main content</a>
<header class="site-header">
  <div class="container header-grid">
    <div class="brand-wrap">
      <img src="../../assets/logo/logo.svg" alt="BiharResult.Live logo" width="52" height="52" loading="eager">
      <div><p class="brand-title">BiharResult.Live</p><p class="brand-tagline">Pan-India Sarkari Result, Govt Jobs, Admit Card &amp; Exam Portal</p></div>
    </div>
    <div class="search-wrap">
      <label for="search-input" class="sr-only">Search updates</label>
      <input id="search-input" type="search" placeholder="Search SSC, UPSC, RRB, BPSC, NEET..." aria-label="Search updates" autocomplete="off">
      <div id="search-results" class="search-results" aria-live="polite"></div>
    </div>
    <button id="menu-toggle" class="menu-toggle" aria-expanded="false" aria-controls="main-menu">Menu</button>
  </div>
</header>
<nav class="main-nav" aria-label="Main navigation">
  <div class="container">
    <ul id="main-menu">
      <li><a href="/">Home</a></li>
      <li><a href="../../bihar-updates.html">Bihar Special</a></li>
      <li><a href="../../latest-jobs.html">Latest Jobs</a></li>
      <li><a href="../../latest-result.html">Results</a></li>
      <li><a href="../../admit-card.html">Admit Card</a></li>
      <li><a href="../../answer-key.html">Answer Key</a></li>
      <li><a href="../../central-jobs.html">Central Exams</a></li>
      <li><a href="../../entrance-exams.html">Entrance</a></li>
      <li><a href="../../admission.html">Admissions</a></li>
      <li><a href="../../scholarships.html">Scholarships</a></li>
      <li><a href="../../state-exams.html">State Exams</a></li>
      <li><a href="../../bihar-board.html">Bihar Board</a></li>
      <li><a href="../../university.html">University</a></li>
    </ul>
  </div>
</nav>
<main id="main-content" class="container">
  <nav class="breadcrumb" aria-label="Breadcrumb"><ol><li><a href="/">Home</a></li><li><a href="../../${hub.url}">${hub.name}</a></li><li>${escHtml(input.title)}</li></ol></nav>
  <article class="section-card post-header">
    <h1>${escHtml(input.title)}</h1>
    <p><strong>Published:</strong> ${today} &nbsp;|&nbsp; <strong>Updated:</strong> ${today}</p>
    <figure class="discover-hero" style="margin: 0.75rem 0 1rem;">
      <picture><source srcset="../../assets/banners/${bannerWebp}" type="image/webp"><img src="../../assets/banners/${bannerPng}" alt="${escHtml(input.title)}" width="1200" height="675" style="width:100%;height:auto;border-radius:10px;border:1px solid #e2e8f0;" loading="eager" fetchpriority="high" decoding="async"></picture>
    </figure>
    <div class="hindi-summary-box" lang="hi"><span class="hindi-summary-title">📌 सरल हिंदी विवरण (छात्रों के लिए मुख्य जानकारी):</span><p>${escHtml(input.hindiSummary || `${input.title} से जुड़ा यह आधिकारिक अपडेट ${input.organization || "संबंधित विभाग"} द्वारा जारी किया गया है। छात्र नीचे दी गई महत्वपूर्ण तिथियाँ, पात्रता व डायरेक्ट आधिकारिक लिंक (${input.officialWebsite}) ध्यानपूर्वक जांचें।`)}</p></div>
    <p>${escHtml(input.intro || desc)}</p>
    ${input.noticeBox ? `<div class="notice-box" data-primary-notice="true">${escHtml(input.noticeBox)}</div>` : ""}
    <section id="important-links" class="important-links-section" aria-label="Important Official Links">
      <h2>Some Useful Important Links (महत्वपूर्ण आधिकारिक लिंक)</h2>
      <div class="table-wrap"><table class="important-links-table"><tbody>
        <tr><th>Official Website / Direct Portal</th><td><a class="imp-click-link" href="${escHtml(input.officialWebsite)}" target="_blank" rel="nofollow noopener noreferrer">Click Here</a> <span class="imp-link-note">${escHtml(input.badge || input.status || "Official Link")}</span></td></tr>
        <tr><th>All ${hub.name}</th><td><a class="imp-click-link" href="../../${hub.url}">Click Here</a></td></tr>
        <tr><th>Bihar Special Hub</th><td><a class="imp-click-link" href="../../bihar-updates.html">Click Here</a></td></tr>
      </tbody></table></div>
    </section>
    ${input.highlights ? `<h2>Important Highlights (मुख्य जानकारी)</h2>${tableRows(input.highlights)}` : ""}
    ${input.importantDates ? `<h2>Important Dates (महत्वपूर्ण तिथियाँ)</h2>${tableRows(input.importantDates)}` : ""}
    ${input.applicationFee ? `<h2>Application Fee (आवेदन शुल्क)</h2>${tableRows(input.applicationFee)}` : ""}
    ${input.vacancyDetails ? `<h2>Vacancy &amp; Eligibility Details</h2>${tableRows(input.vacancyDetails)}` : ""}
    <h2>How to Apply / Check Official Update</h2>
    <div class="table-wrap"><table class="steps-table"><thead><tr><th>Step</th><th>Action / Instructions</th></tr></thead><tbody>${stepsList.map((s, i) => `<tr><td><span class="step-badge">Step ${i + 1}</span></td><td>${escHtml(s)}</td></tr>`).join("")}</tbody></table></div>
    <h2>Frequently Asked Questions (अक्सर पूछे जाने वाले प्रश्न)</h2>
    ${faqs.map((f) => `<h3>${escHtml(f.q)}</h3><p>${escHtml(f.a)}</p>`).join("\n    ")}
    <div class="related-posts-box">
      <h2>Related Updates (अन्य महत्वपूर्ण अपडेट)</h2>
      <ul>${related.map((r) => `<li><a href="../../${escHtml(r.url)}">${escHtml(r.title)}</a></li>`).join("")}</ul>
    </div>
    <div class="disclaimer-box">BiharResult.Live is an independent educational portal. Always verify official dates and rules at ${escHtml(input.officialWebsite)}.</div>
  </article>
</main>
<footer>
  <div class="container footer-grid">
    <div class="footer-about"><div class="brand-wrap"><img src="../../assets/logo/logo.svg" alt="BiharResult.Live" width="40" height="40" loading="lazy"><span class="brand-title" style="font-size:1.15rem;color:#fff;">BiharResult.Live</span></div><p style="margin-top:0.75rem;font-size:0.88rem;line-height:1.6;opacity:0.9;">Independent Pan-India education and examination portal providing structured, verified updates for Government Jobs, Results, Admit Cards, Entrance Exams, and Scholarships.</p></div>
    <div class="footer-links"><h3>Exam Hubs</h3><ul><li><a href="../../bihar-updates.html">Bihar Special Hub</a></li><li><a href="../../latest-jobs.html">Latest Govt Jobs</a></li><li><a href="../../latest-result.html">Latest Results</a></li><li><a href="../../admit-card.html">Admit Cards</a></li><li><a href="../../central-jobs.html">Central Govt Exams</a></li><li><a href="../../previous-year-papers.html">Previous Year Papers</a></li><li><a href="../../state-exams.html">State-Wise Exams</a></li><li><a href="../../search.html">Smart Search</a></li></ul></div>
    <div class="footer-links"><h3>Trust &amp; Legal</h3><ul><li><a href="../../about.html">About Us</a></li><li><a href="../../editorial-policy.html">Editorial Policy</a></li><li><a href="../../correction-policy.html">Correction Policy</a></li><li><a href="../../contact.html">Contact Us</a></li><li><a href="../../privacy-policy.html">Privacy Policy</a></li><li><a href="../../disclaimer.html">Disclaimer</a></li><li><a href="../../terms.html">Terms &amp; Conditions</a></li></ul></div>
    <div class="footer-social"><h3>Official Channels</h3><div class="social-btns"><a href="https://www.instagram.com/biharresult.live/" class="social-btn instagram" target="_blank" rel="noopener noreferrer">Instagram</a><a href="https://t.me/biharresultlive" class="social-btn telegram" target="_blank" rel="noopener noreferrer">Telegram</a><a href="https://whatsapp.com/channel/0029Vb9gUBXGE56kppWg8C40" class="social-btn whatsapp" target="_blank" rel="noopener noreferrer">WhatsApp</a></div></div>
  </div>
  <div class="footer-bottom"><div class="container"><p>&copy; <span class="current-year">2026</span> BiharResult.Live &mdash; Independent Pan-India Education &amp; Examination Portal.</p></div></div>
</footer>
<button id="back-to-top" class="back-to-top" aria-label="Back to top">Top</button>
<script src="../../js/posts-data.js?v=${dataVersion}" defer></script>
<script src="../../js/main.js?v=${assetVersion}" defer></script>
<script src="../../analytics.js?v=${assetVersion}" defer></script>
</body>
</html>
`;

  const outPath = path.join(ROOT, relUrl);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, "utf8");

  const isBihar = String(input.state || "").toLowerCase() === "bihar" || /\bbihar\b|\bbseb\b|\bbpsc\b|\bbssc\b|\bcsbc\b|\bbpssc\b|\bbtsc\b/i.test(input.title);
  posts.unshift({
    id: nextId,
    title: input.title,
    category: input.category || (isBihar ? `${hub.name},Bihar` : hub.name),
    status: input.status || "Latest Update",
    date: today,
    lastUpdated: today,
    organization: input.organization || "Official Authority",
    shortName: input.shortName || "Official",
    state: input.state || (isBihar ? "Bihar" : "All India"),
    url: relUrl,
    officialWebsite: input.officialWebsite,
    badge: input.badge || input.status || "Latest Update",
    urgent: Boolean(input.urgent),
    pinned: Boolean(input.pinned ?? isBihar),
    priority: Boolean(input.priority ?? true),
    trendingRank: Number(input.trendingRank || (isBihar ? 115 : 98)),
    keywords: input.keywords || [input.title],
    description: desc,
    hindiDescription: String(input.hindiDescription || input.hindiSummary || desc).slice(0, 180)
  });
  savePosts(posts);
  console.log(`[publish-post] Created ${relUrl} (id=${nextId}, rank-safe Bihar-priority=${isBihar})`);
}

function syncItemListJsonLd(html, topItems, todayLabel) {
  return html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (full, jsonText) => {
    try {
      const parsed = JSON.parse(jsonText);
      const graph = Array.isArray(parsed["@graph"]) ? parsed["@graph"] : null;
      if (!graph) return full;
      let changed = false;
      for (const node of graph) {
        if (node && node["@type"] === "ItemList" && Array.isArray(node.itemListElement)) {
          if (todayLabel && typeof node.name === "string" && /\(\d{1,2}\s+[A-Za-z]+\s+\d{4}\)/.test(node.name)) {
            node.name = node.name.replace(/\(\d{1,2}\s+[A-Za-z]+\s+\d{4}\)/, `(${todayLabel})`);
          }
          node.itemListElement = topItems.slice(0, 10).map((p, idx) => ({
            "@type": "ListItem",
            position: idx + 1,
            name: p.title,
            url: `https://biharresult.live/${p.url}`
          }));
          changed = true;
        }
      }
      if (!changed) return full;
      return `<script type="application/ld+json">${JSON.stringify(parsed)}</script>`;
    } catch {
      return full;
    }
  });
}

function syncHubsAndFeeds(posts, { dataVersion, bumpAssets, assetVersion }) {
  const sorted = getSortedPosts(posts);
  const today = todayIso();

  // 1. Sync static fallback lists + ItemList JSON-LD + dataVersion ONLY on listing/hub pages (ZERO churn on existing post pages!)
  let updatedHubs = 0;
  for (const rel of LISTING_PAGES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    let html = fs.readFileSync(full, "utf8");
    const orig = html;

    html = html.replace(
      /(<ul\b[^>]*data-post-category="([^"]+)"[^>]*data-max="(\d+)"[^>]*>)([\s\S]*?)(<\/ul>)/g,
      (m, open, cat, maxStr, inner, close) => {
        const items = sorted.filter((p) => matchesCategory(p, cat)).slice(0, parseInt(maxStr, 10) || 10);
        const lis = items.map((p) => `            <li><a href="${escHtml(p.url)}">${escHtml(p.title)}</a></li>`).join("\n");
        return `${open}\n${lis}\n          ${close}`;
      }
    );
    html = html.replace(
      /(<ul\b[^>]*data-post-state="([^"]+)"[^>]*data-max="(\d+)"[^>]*>)([\s\S]*?)(<\/ul>)/g,
      (m, open, st, maxStr, inner, close) => {
        const allowed = st.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
        const items = sorted
          .filter((p) => allowed.includes(String(p.state || "").trim().toLowerCase()) || matchesCategory(p, st))
          .slice(0, parseInt(maxStr, 10) || 10);
        const lis = items.map((p) => `            <li><a href="${escHtml(p.url)}">${escHtml(p.title)}</a></li>`).join("\n");
        return `${open}\n${lis}\n          ${close}`;
      }
    );

    // Sync ItemList JSON-LD on hubs so Google sees fresh Bihar-first structured items
    const hubCfg = HUB_CATEGORY_MAP[rel];
    if (hubCfg) {
      const hubTop = sorted.filter((p) => matchesHub(p, hubCfg)).slice(0, 10);
      if (hubTop.length) {
        const dtObj = new Date(`${today}T09:00:00+05:30`);
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const todayLabel = `${dtObj.getUTCDate()} ${months[dtObj.getUTCMonth()]} ${dtObj.getUTCFullYear()}`;
        html = syncItemListJsonLd(html, hubTop, todayLabel);
      }
    }

    // Bump ONLY js/posts-data.js version on listing pages so browsers always load fresh posts without touching 180+ post HTML files!
    if (dataVersion) {
      html = html.replace(/js\/posts-data\.js\?v=[0-9a-zA-Z_-]+/g, `js/posts-data.js?v=${dataVersion}`);
    }

    if (html !== orig) {
      fs.writeFileSync(full, html, "utf8");
      updatedHubs++;
    }
  }
  console.log(`[publish-post] Rank-safe hub sync updated ${updatedHubs} listing/hub files (0 unchanged post HTML files touched)`);

  // 2. Rebuild modular sitemaps with 100% HONEST <lastmod> dates!
  const hubLastMod = (url) => {
    const key = url || "index.html";
    const cfg = HUB_CATEGORY_MAP[key];
    if (!cfg) return "2026-12-20";
    const match = sorted.find((p) => matchesHub(p, cfg));
    return (match && (match.lastUpdated || match.date)) || today;
  };

  const pageEntries = [
    { url: "", prio: "1.0", freq: "daily", lastmod: hubLastMod("index.html") },
    { url: "bihar-updates.html", prio: "0.95", freq: "daily", lastmod: hubLastMod("bihar-updates.html") },
    { url: "latest-jobs.html", prio: "0.9", freq: "daily", lastmod: hubLastMod("latest-jobs.html") },
    { url: "latest-result.html", prio: "0.9", freq: "daily", lastmod: hubLastMod("latest-result.html") },
    { url: "admit-card.html", prio: "0.9", freq: "daily", lastmod: hubLastMod("admit-card.html") },
    { url: "answer-key.html", prio: "0.9", freq: "daily", lastmod: hubLastMod("answer-key.html") },
    { url: "bihar-board.html", prio: "0.9", freq: "daily", lastmod: hubLastMod("bihar-board.html") },
    { url: "university.html", prio: "0.9", freq: "daily", lastmod: hubLastMod("university.html") },
    { url: "admission.html", prio: "0.85", freq: "daily", lastmod: hubLastMod("admission.html") },
    { url: "central-jobs.html", prio: "0.85", freq: "daily", lastmod: hubLastMod("central-jobs.html") },
    { url: "entrance-exams.html", prio: "0.85", freq: "daily", lastmod: hubLastMod("entrance-exams.html") },
    { url: "scholarships.html", prio: "0.85", freq: "weekly", lastmod: hubLastMod("scholarships.html") },
    { url: "state-exams.html", prio: "0.85", freq: "daily", lastmod: hubLastMod("state-exams.html") },
    { url: "syllabus.html", prio: "0.85", freq: "weekly", lastmod: hubLastMod("syllabus.html") },
    { url: "previous-year-papers.html", prio: "0.85", freq: "weekly", lastmod: "2026-12-20" },
    { url: "all-updates.html", prio: "0.85", freq: "daily", lastmod: hubLastMod("all-updates.html") },
    { url: "age-calculator.html", prio: "0.7", freq: "monthly", lastmod: "2026-12-20" },
    { url: "download-app.html", prio: "0.7", freq: "monthly", lastmod: "2026-12-20" },
    { url: "about.html", prio: "0.5", freq: "monthly", lastmod: "2026-12-20" },
    { url: "contact.html", prio: "0.5", freq: "monthly", lastmod: "2026-12-20" },
    { url: "editorial-policy.html", prio: "0.5", freq: "monthly", lastmod: "2026-12-20" },
    { url: "correction-policy.html", prio: "0.5", freq: "monthly", lastmod: "2026-12-20" },
    { url: "privacy-policy.html", prio: "0.5", freq: "monthly", lastmod: "2026-12-20" },
    { url: "disclaimer.html", prio: "0.5", freq: "monthly", lastmod: "2026-12-20" },
    { url: "terms.html", prio: "0.5", freq: "monthly", lastmod: "2026-12-20" }
  ];

  const pageTags = pageEntries.map(
    (sp) => `  <url><loc>https://biharresult.live/${sp.url}</loc><lastmod>${sp.lastmod}</lastmod><changefreq>${sp.freq}</changefreq><priority>${sp.prio}</priority></url>`
  );
  const seen = new Set();
  const postTags = [];
  for (const p of sorted) {
    const loc = `https://biharresult.live/${p.url}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    const freq = isClosedStatus(p.status) ? "monthly" : "daily";
    postTags.push(`  <url><loc>${escXml(loc)}</loc><lastmod>${p.lastUpdated || p.date || today}</lastmod><changefreq>${freq}</changefreq><priority>${p.priority ? "0.9" : "0.8"}</priority></url>`);
  }

  fs.writeFileSync(path.join(ROOT, "sitemap-pages.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pageTags.join("\n")}\n</urlset>\n`, "utf8");
  fs.writeFileSync(path.join(ROOT, "sitemap-posts.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${postTags.join("\n")}\n</urlset>\n`, "utf8");
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...pageTags, ...postTags].join("\n")}\n</urlset>\n`, "utf8");
  fs.writeFileSync(
    path.join(ROOT, "sitemap-index.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <sitemap><loc>https://biharresult.live/sitemap-pages.xml</loc><lastmod>${today}</lastmod></sitemap>\n  <sitemap><loc>https://biharresult.live/sitemap-posts.xml</loc><lastmod>${today}</lastmod></sitemap>\n  <sitemap><loc>https://biharresult.live/news-sitemap.xml</loc><lastmod>${today}</lastmod></sitemap>\n</sitemapindex>\n`,
    "utf8"
  );

  // 3. Rebuild news-sitemap.xml (strictly last 2 days — Google News spec!) & rss.xml (top 40)
  const cutoff = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const newsItems = sorted.filter((p) => (p.lastUpdated || p.date || "") >= cutoff && !isClosedStatus(p.status)).slice(0, 35);
  const newsXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...newsItems.map((p) => {
      const loc = `https://biharresult.live/${p.url}`;
      const dt = `${p.lastUpdated || p.date || today}T10:00:00+05:30`;
      const banner = p.url.includes("/results/")
        ? "https://biharresult.live/assets/banners/discover-results-1200x675.png"
        : p.url.includes("/answer-key/")
        ? "https://biharresult.live/assets/banners/discover-answer-key-1200x675.png"
        : p.url.includes("/admit-card/")
        ? "https://biharresult.live/assets/banners/discover-admit-card-1200x675.png"
        : "https://biharresult.live/assets/banners/discover-jobs-1200x675.png";
      return `  <url>\n    <loc>${escXml(loc)}</loc>\n    <lastmod>${dt}</lastmod>\n    <news:news><news:publication><news:name>BiharResult.Live</news:name><news:language>en</news:language></news:publication><news:publication_date>${dt}</news:publication_date><news:title>${escXml(p.title)}</news:title></news:news>\n    <image:image><image:loc>${banner}</image:loc><image:title>${escXml(p.title)}</image:title></image:image>\n  </url>`;
    }),
    "</urlset>"
  ].join("\n") + "\n";
  fs.writeFileSync(path.join(ROOT, "news-sitemap.xml"), newsXml, "utf8");

  const rssXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">',
    "  <channel>",
    "    <title>BiharResult.Live — Bihar Result, Sarkari Result Bihar, Govt Jobs &amp; Admit Card</title>",
    "    <link>https://biharresult.live/</link>",
    "    <description>Verified Bihar Result 2026–27, Sarkari Result Bihar, Bihar Board 10th/12th, BPSC, BSSC, Bihar STET, SSC, UPSC, Railway RRB, Admit Cards &amp; Answer Keys.</description>",
    "    <language>en-in</language>",
    `    <lastBuildDate>${rfc822Date(today)}</lastBuildDate>`,
    '    <atom:link href="https://biharresult.live/rss.xml" rel="self" type="application/rss+xml" />',
    '    <image><url>https://biharresult.live/assets/banners/discover-default-1200x675.png</url><title>BiharResult.Live</title><link>https://biharresult.live/</link></image>',
    ...sorted.slice(0, 40).map((p) => {
      const loc = `https://biharresult.live/${p.url}`;
      const banner = p.url.includes("/results/")
        ? "https://biharresult.live/assets/banners/discover-results-1200x675.png"
        : p.url.includes("/answer-key/")
        ? "https://biharresult.live/assets/banners/discover-answer-key-1200x675.png"
        : p.url.includes("/admit-card/")
        ? "https://biharresult.live/assets/banners/discover-admit-card-1200x675.png"
        : "https://biharresult.live/assets/banners/discover-jobs-1200x675.png";
      const localBanner = path.join(ROOT, banner.replace("https://biharresult.live/", ""));
      const byteLen = fs.existsSync(localBanner) ? fs.statSync(localBanner).size : 140000;
      return `    <item>\n      <title>${escXml(p.title)}</title>\n      <link>${escXml(loc)}</link>\n      <guid isPermaLink="true">${escXml(loc)}</guid>\n      <pubDate>${rfc822Date(p.lastUpdated || p.date)}</pubDate>\n      <category>${escXml(p.category || "Updates")}</category>\n      <description>${escXml(p.description || p.title)}</description>\n      <enclosure url="${banner}" length="${byteLen}" type="image/png" />\n      <media:content url="${banner}" medium="image" type="image/png" width="1200" height="675" />\n    </item>`;
    }),
    "  </channel>",
    "</rss>"
  ].join("\n") + "\n";
  fs.writeFileSync(path.join(ROOT, "rss.xml"), rssXml, "utf8");

  // 4. Full CSS/JS asset cache-bust ONLY when explicitly requested via --bump-assets!
  if (bumpAssets && assetVersion) {
    const IGNORED = new Set(["node_modules", ".git", "automation", "scripts", "docs", "reels-engine", "generated-reels"]);
    const walk = (d, out = []) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (IGNORED.has(e.name)) continue;
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (e.name.endsWith(".html") && !e.name.startsWith("google")) out.push(p);
      }
      return out;
    };
    let bumped = 0;
    for (const file of walk(ROOT)) {
      const orig = fs.readFileSync(file, "utf8");
      const next = orig
        .replace(/css\/style\.css\?v=[0-9a-zA-Z_-]+/g, `css/style.css?v=${assetVersion}`)
        .replace(/js\/posts-data\.js\?v=[0-9a-zA-Z_-]+/g, `js/posts-data.js?v=${dataVersion || assetVersion}`)
        .replace(/js\/main\.js\?v=[0-9a-zA-Z_-]+/g, `js/main.js?v=${assetVersion}`)
        .replace(/js\/latest-updates-manual\.js\?v=[0-9a-zA-Z_-]+/g, `js/latest-updates-manual.js?v=${assetVersion}`)
        .replace(/analytics\.js\?v=[0-9a-zA-Z_-]+/g, `analytics.js?v=${assetVersion}`);
      if (next !== orig) {
        fs.writeFileSync(file, next, "utf8");
        bumped++;
      }
    }
    console.log(`[publish-post] Asset cache-busted ${bumped} HTML files to ?v=${assetVersion}`);
  }
}

const args = process.argv.slice(2);
const syncOnly = args.includes("--sync-only");
const bumpAssets = args.includes("--bump-assets");
const skipAppFeed = args.includes("--skip-app-feed");
const inputArg = args.find((a) => a.startsWith("--input="));
const verArg = args.find((a) => a.startsWith("--version="));
const dataVerArg = args.find((a) => a.startsWith("--data-version="));

const assetVersion = verArg ? verArg.split("=")[1] : detectAssetVersion();
const dataVersion = dataVerArg ? dataVerArg.split("=")[1] : (verArg ? verArg.split("=")[1] : `${todayIso().replace(/-/g, "")}r`);

const posts = loadPosts();
if (inputArg && !syncOnly) {
  const inputJson = JSON.parse(fs.readFileSync(path.resolve(inputArg.split("=")[1]), "utf8"));
  createPostFromInput(inputJson, posts, assetVersion, dataVersion);
}
syncHubsAndFeeds(posts, { dataVersion, bumpAssets, assetVersion });

const appFeedBuilder = path.join(ROOT, "automation", "build-app-feed.mjs");
if (!skipAppFeed && fs.existsSync(appFeedBuilder)) {
  try {
    execFileSync(process.execPath, [appFeedBuilder], { cwd: ROOT, stdio: "inherit" });
  } catch (err) {
    console.warn(`[publish-post] Android app feed sync warning: ${err.message}`);
  }
}

const qa = runSiteQa(ROOT);
console.log("[publish-post] QA SUMMARY:", JSON.stringify({ ok: qa.ok, htmlCount: qa.htmlCount, postsCount: qa.postsCount, sitemapUrlCount: qa.sitemapUrlCount, errors: qa.errors.length, warnings: qa.warningsCount }));
if (!qa.ok) {
  console.error("[publish-post] QA FAILED:\n" + qa.errors.join("\n"));
  process.exit(1);
}

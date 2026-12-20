#!/usr/bin/env node
/**
 * BiharResult.Live — Autonomous One-Command Publisher & Full Site Sync Engine
 *
 * Usage:
 *   1) Sync all hubs, modular sitemaps (sitemap-index/pages/posts/sitemap/news), RSS & run QA:
 *        node scripts/publish-post.mjs --sync-only [--version=20261214d]
 *
 *   2) Publish a new verified post from JSON + auto-dedupe + sync hubs/sitemaps/RSS + run QA:
 *        node scripts/publish-post.mjs --input=new-post.json [--version=20261214d]
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { runSiteQa } from "../automation/lib/qa.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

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
    const bt = Number(b.trendingRank || 0);
    const at = Number(a.trendingRank || 0);
    if (bt !== at) return bt - at;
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

function detectCurrentVersion() {
  const idx = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const m = idx.match(/css\/style\.css\?v=([0-9a-zA-Z_-]+)/);
  return m ? m[1] : todayIso().replace(/-/g, "") + "a";
}

function createPostFromInput(input, posts, version) {
  const folder = input.folder || "jobs";
  const slug = input.slug || slugify(input.title);
  const relUrl = `posts/${folder}/${slug}.html`;
  const today = input.date || todayIso();

  // Duplicate guard (URL + title token fingerprint)
  const normTitle = slugify(input.title);
  for (const existing of posts) {
    if (existing.url === relUrl || slugify(existing.title) === normTitle) {
      throw new Error(`Duplicate post prevented: matches existing post (${existing.url})`);
    }
  }
  if (!input.officialWebsite || !/^https?:\/\//i.test(input.officialWebsite)) {
    throw new Error("Verified officialWebsite URL (https://...) is required.");
  }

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
  const desc = String(input.description || input.title).slice(0, 158);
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
          a: `Always verify official details and apply/check updates directly at ${input.officialWebsite}.`
        }
      ];

  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsArticle",
        inLanguage: "en-IN",
        headline: input.title,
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
    ]
  };

  const html = `<!doctype html><html lang="en"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escHtml(input.title)} | BiharResult.Live</title>
  <meta name="description" content="${escHtml(desc)}">
  <meta name="keywords" content="${escHtml((input.keywords || [input.title, input.organization || "Sarkari Result"]).join(", "))}">
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
  <link rel="canonical" href="${canonical}">
  <meta property="og:title" content="${escHtml(input.title)}">
  <meta property="og:description" content="${escHtml(desc)}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${canonical}">
  <meta property="og:site_name" content="BiharResult.Live">
  <meta property="og:image" content="https://biharresult.live/assets/banners/${bannerPng}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="675">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escHtml(input.title)}">
  <meta name="twitter:description" content="${escHtml(desc)}">
  <meta name="twitter:image" content="https://biharresult.live/assets/banners/${bannerPng}">
  <link rel="stylesheet" href="../../css/style.css?v=${version}">
  <link rel="icon" type="image/svg+xml" href="https://biharresult.live/favicon.svg">
  <link rel="alternate" type="application/rss+xml" title="BiharResult.Live RSS Feed" href="https://biharresult.live/rss.xml">
  <script type="application/ld+json">${JSON.stringify(schema)}</script>
</head><body>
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
    <p>${escHtml(input.intro || desc)}</p>
    <div class="hindi-summary-box" lang="hi"><span class="hindi-summary-title">📌 सरल हिंदी विवरण (छात्रों के लिए मुख्य जानकारी):</span><p>${escHtml(input.hindiSummary || `${input.title} से जुड़ा यह आधिकारिक अपडेट ${input.organization || "संबंधित विभाग"} द्वारा जारी किया गया है। छात्र नीचे दी गई महत्वपूर्ण तिथियाँ, पात्रता व आवेदन/डाउनलोड प्रक्रिया ध्यान से पढ़ें और आधिकारिक पोर्टल (${input.officialWebsite}) से पुष्टि करें।`)}</p></div>
    ${input.noticeBox ? `<div class="notice-box">${escHtml(input.noticeBox)}</div>` : ""}
    ${input.importantDates ? `<h2>Important Dates</h2>${tableRows(input.importantDates)}` : ""}
    ${input.applicationFee ? `<h2>Application Fee</h2>${tableRows(input.applicationFee)}` : ""}
    ${input.vacancyDetails ? `<h2>Vacancy &amp; Eligibility Details</h2>${tableRows(input.vacancyDetails)}` : ""}
    <h2>Frequently Asked Questions</h2>
    ${faqs.map((f) => `<h3>${escHtml(f.q)}</h3><p>${escHtml(f.a)}</p>`).join("\n    ")}
    <section class="important-links-section" aria-label="Important Official Links">
      <h2>Some Useful Important Links</h2>
      <div class="table-wrap"><table class="important-links-table"><tbody>
        <tr><th>Official Website / Notification Portal</th><td><a class="imp-click-link" href="${escHtml(input.officialWebsite)}" target="_blank" rel="nofollow noopener noreferrer">Click Here</a></td></tr>
        <tr><th>All ${hub.name}</th><td><a class="imp-click-link" href="../../${hub.url}">Click Here</a></td></tr>
      </tbody></table></div>
    </section>
    <div class="disclaimer-box">BiharResult.Live is an independent educational portal. Always verify official dates and rules at the issuing authority website.</div>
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
<script src="../../js/posts-data.js?v=${version}" defer></script>
<script src="../../js/main.js?v=${version}" defer></script>
<script src="../../analytics.js?v=${version}" defer></script>
</body></html>
`;

  const outPath = path.join(ROOT, relUrl);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, "utf8");

  posts.unshift({
    id: nextId,
    title: input.title,
    category: input.category || hub.name,
    status: input.status || "Latest Update",
    date: today,
    lastUpdated: today,
    organization: input.organization || "Official Authority",
    shortName: input.shortName || "Official",
    state: input.state || "All India",
    url: relUrl,
    officialWebsite: input.officialWebsite,
    badge: input.badge || input.status || "Latest Update",
    priority: Boolean(input.priority ?? true),
    trendingRank: Number(input.trendingRank || (folder === "admit-card" ? 90 : 80)),
    keywords: input.keywords || [input.title],
    description: desc,
    hindiDescription: String(input.hindiDescription || input.hindiSummary || desc).slice(0, 180)
  });
  savePosts(posts);
  console.log(`[publish-post] Created ${relUrl} (id=${nextId})`);
}

function syncHubsAndFeeds(posts, version) {
  const sorted = getSortedPosts(posts);
  const today = todayIso();

  // 1. Sync static fallback lists on homepage and hubs
  const hubFiles = [
    "index.html",
    "latest-result.html",
    "answer-key.html",
    "admit-card.html",
    "bihar-board.html",
    "central-jobs.html",
    "latest-jobs.html",
    "state-exams.html",
    "admission.html",
    "university.html",
    "entrance-exams.html",
    "scholarships.html",
    "syllabus.html"
  ];
  for (const rel of hubFiles) {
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
        const items = sorted.filter((p) => allowed.includes(String(p.state || "").trim().toLowerCase())).slice(0, parseInt(maxStr, 10) || 10);
        const lis = items.map((p) => `            <li><a href="${escHtml(p.url)}">${escHtml(p.title)}</a></li>`).join("\n");
        return `${open}\n${lis}\n          ${close}`;
      }
    );
    if (html !== orig) fs.writeFileSync(full, html, "utf8");
  }

  // 2. Rebuild modular sitemaps (pages, posts, combined, index, news) & RSS
  const pageEntries = [
    { url: "", prio: "1.0" },
    { url: "bihar-updates.html", prio: "0.95" },
    { url: "latest-jobs.html", prio: "0.9" },
    { url: "latest-result.html", prio: "0.9" },
    { url: "admit-card.html", prio: "0.9" },
    { url: "answer-key.html", prio: "0.9" },
    { url: "bihar-board.html", prio: "0.9" },
    { url: "university.html", prio: "0.9" },
    { url: "admission.html", prio: "0.85" },
    { url: "central-jobs.html", prio: "0.85" },
    { url: "entrance-exams.html", prio: "0.85" },
    { url: "scholarships.html", prio: "0.85" },
    { url: "state-exams.html", prio: "0.85" },
    { url: "syllabus.html", prio: "0.85" },
    { url: "previous-year-papers.html", prio: "0.85" },
    { url: "all-updates.html", prio: "0.85" },
    { url: "age-calculator.html", prio: "0.7" },
    { url: "download-app.html", prio: "0.7" },
    { url: "about.html", prio: "0.5" },
    { url: "contact.html", prio: "0.5" },
    { url: "editorial-policy.html", prio: "0.5" },
    { url: "correction-policy.html", prio: "0.5" },
    { url: "privacy-policy.html", prio: "0.5" },
    { url: "disclaimer.html", prio: "0.5" },
    { url: "terms.html", prio: "0.5" }
  ];

  const pageTags = pageEntries.map(
    (sp) => `  <url><loc>https://biharresult.live/${sp.url}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>${sp.prio}</priority></url>`
  );
  const seen = new Set();
  const postTags = [];
  for (const p of sorted) {
    const loc = `https://biharresult.live/${p.url}`;
    if (seen.has(loc)) continue;
    seen.add(loc);
    postTags.push(`  <url><loc>${escXml(loc)}</loc><lastmod>${p.lastUpdated || p.date || today}</lastmod><changefreq>daily</changefreq><priority>${p.priority ? "0.9" : "0.8"}</priority></url>`);
  }

  fs.writeFileSync(path.join(ROOT, "sitemap-pages.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pageTags.join("\n")}\n</urlset>\n`, "utf8");
  fs.writeFileSync(path.join(ROOT, "sitemap-posts.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${postTags.join("\n")}\n</urlset>\n`, "utf8");
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...pageTags, ...postTags].join("\n")}\n</urlset>\n`, "utf8");
  fs.writeFileSync(
    path.join(ROOT, "sitemap-index.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <sitemap><loc>https://biharresult.live/sitemap-pages.xml</loc><lastmod>${today}</lastmod></sitemap>\n  <sitemap><loc>https://biharresult.live/sitemap-posts.xml</loc><lastmod>${today}</lastmod></sitemap>\n  <sitemap><loc>https://biharresult.live/news-sitemap.xml</loc><lastmod>${today}</lastmod></sitemap>\n</sitemapindex>\n`,
    "utf8"
  );

  // 3. Rebuild news-sitemap.xml (last 3 days) & rss.xml (top 40)
  const cutoff = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const newsItems = sorted.filter((p) => (p.lastUpdated || p.date || "") >= cutoff).slice(0, 35);
  const newsXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...newsItems.map((p) => {
      const loc = `https://biharresult.live/${p.url}`;
      const dt = `${p.lastUpdated || p.date || today}T16:00:00+05:30`;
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
    "    <title>BiharResult.Live — Latest Sarkari Result, Govt Jobs, Admit Card &amp; Exam Updates</title>",
    "    <link>https://biharresult.live/</link>",
    "    <description>Verified Pan-India Sarkari Result, Bihar Board, BPSC, BSSC, CTET, Bihar STET, SSC, UPSC, Railway RRB, Admit Cards &amp; Answer Keys.</description>",
    "    <language>en-in</language>",
    `    <lastBuildDate>${rfc822Date(today)}</lastBuildDate>`,
    '    <atom:link href="https://biharresult.live/rss.xml" rel="self" type="application/rss+xml" />',
    ...sorted.slice(0, 40).map((p) => {
      const loc = `https://biharresult.live/${p.url}`;
      const banner = p.url.includes("/results/")
        ? "https://biharresult.live/assets/banners/discover-results-1200x675.png"
        : p.url.includes("/admit-card/")
        ? "https://biharresult.live/assets/banners/discover-admit-card-1200x675.png"
        : "https://biharresult.live/assets/banners/discover-jobs-1200x675.png";
      return `    <item>\n      <title>${escXml(p.title)}</title>\n      <link>${escXml(loc)}</link>\n      <guid isPermaLink="true">${escXml(loc)}</guid>\n      <pubDate>${rfc822Date(p.lastUpdated || p.date)}</pubDate>\n      <category>${escXml(p.category || "Updates")}</category>\n      <description>${escXml(p.description || p.title)}</description>\n      <media:content url="${banner}" medium="image" type="image/png" width="1200" height="675" />\n    </item>`;
    }),
    "  </channel>",
    "</rss>"
  ].join("\n") + "\n";
  fs.writeFileSync(path.join(ROOT, "rss.xml"), rssXml, "utf8");

  // 4. Optional cache-bust version sync across all public HTML files
  if (version) {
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
        .replace(/css\/style\.css\?v=[0-9a-zA-Z_-]+/g, `css/style.css?v=${version}`)
        .replace(/js\/posts-data\.js\?v=[0-9a-zA-Z_-]+/g, `js/posts-data.js?v=${version}`)
        .replace(/js\/main\.js\?v=[0-9a-zA-Z_-]+/g, `js/main.js?v=${version}`)
        .replace(/js\/latest-updates-manual\.js\?v=[0-9a-zA-Z_-]+/g, `js/latest-updates-manual.js?v=${version}`)
        .replace(/analytics\.js\?v=[0-9a-zA-Z_-]+/g, `analytics.js?v=${version}`);
      if (next !== orig) {
        fs.writeFileSync(file, next, "utf8");
        bumped++;
      }
    }
    console.log(`[publish-post] Cache-busted ${bumped} HTML files to ?v=${version}`);
  }
}

const args = process.argv.slice(2);
const syncOnly = args.includes("--sync-only");
const inputArg = args.find((a) => a.startsWith("--input="));
const verArg = args.find((a) => a.startsWith("--version="));
const version = verArg ? verArg.split("=")[1] : detectCurrentVersion();

const posts = loadPosts();
if (inputArg && !syncOnly) {
  const inputJson = JSON.parse(fs.readFileSync(path.resolve(inputArg.split("=")[1]), "utf8"));
  createPostFromInput(inputJson, posts, version);
}
syncHubsAndFeeds(posts, verArg ? version : null);

const qa = runSiteQa(ROOT);
console.log("[publish-post] QA SUMMARY:", JSON.stringify({ ok: qa.ok, htmlCount: qa.htmlCount, postsCount: qa.postsCount, sitemapUrlCount: qa.sitemapUrlCount, errors: qa.errors.length, warnings: qa.warningsCount }));
if (!qa.ok) {
  console.error("[publish-post] QA FAILED:\n" + qa.errors.join("\n"));
  process.exit(1);
}

import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT, escapeHtml, todayIso } from "./utils.mjs";

const VERSION = "20261201a";

function renderTable(rows) {
  if (!Array.isArray(rows) || !rows.length) return "";
  return `<div class="table-wrap"><table><tbody>${rows
    .map((r) => `<tr><th>${escapeHtml(r[0])}</th><td>${escapeHtml(r[1])}</td></tr>`)
    .join("")}</tbody></table></div>`;
}

export function renderPostHtml(article, candidate, verification) {
  const relUrl = `posts/${candidate.folder}/${candidate.slug}.html`;
  const canonical = `https://biharresult.live/${relUrl}`;
  const today = todayIso();
  const org = verification.authority.name;
  const kw = Array.isArray(article.keywords) ? article.keywords.join(", ") : candidate.category;

  const schemaGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsArticle",
        inLanguage: "en-IN",
        headline: article.title,
        description: article.metaDescription,
        author: { "@type": "Organization", name: "BiharResult.Live" },
        publisher: {
          "@type": "Organization",
          name: "BiharResult.Live",
          logo: { "@type": "ImageObject", url: "https://biharresult.live/assets/og-banner.png" }
        },
        mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
        articleSection: candidate.category,
        datePublished: candidate.publishedDate,
        dateModified: today
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://biharresult.live/" },
          { "@type": "ListItem", position: 2, name: candidate.breadcrumbName, item: `https://biharresult.live/${candidate.breadcrumbUrl}` },
          { "@type": "ListItem", position: 3, name: article.title, item: canonical }
        ]
      },
      {
        "@type": "FAQPage",
        mainEntity: (article.faqs || []).map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a }
        }))
      }
    ]
  };

  const eligibilityHtml = Array.isArray(article.eligibility) && article.eligibility.length
    ? `<h2>Eligibility &amp; Key Requirements</h2><ul>${article.eligibility.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>`
    : "";

  const stepsHtml = Array.isArray(article.steps) && article.steps.length
    ? `<h2>How to Apply / Check Official Update</h2><ol>${article.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>`
    : "";

  const faqsHtml = (article.faqs || [])
    .map((f) => `<h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p>`)
    .join("");

  return `<!doctype html><html lang="en"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(article.title)} | BiharResult.Live</title>
  <meta name="description" content="${escapeHtml(article.metaDescription)}">
  <meta name="keywords" content="${escapeHtml(kw)}">
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
  <link rel="canonical" href="${canonical}">
  <meta property="og:title" content="${escapeHtml(article.title)}">
  <meta property="og:description" content="${escapeHtml(article.metaDescription)}">
  <meta property="og:type" content="article">
  <meta property="og:url" content="${canonical}">
  <meta property="og:site_name" content="BiharResult.Live">
  <meta property="og:image" content="https://biharresult.live/assets/og-banner.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(article.title)}">
  <meta name="twitter:description" content="${escapeHtml(article.metaDescription)}">
  <meta name="twitter:image" content="https://biharresult.live/assets/og-banner.png">
  <link rel="stylesheet" href="../../css/style.css?v=${VERSION}">
  <link rel="icon" type="image/svg+xml" href="https://biharresult.live/favicon.svg">
  <script type="application/ld+json">${JSON.stringify(schemaGraph)}</script>
</head><body>
<a class="skip-link" href="#main-content">Skip to main content</a>
<header class="site-header">
  <div class="container header-grid">
    <div class="brand-wrap">
      <img src="../../assets/logo/logo.svg" alt="BiharResult.Live logo" width="52" height="52" loading="eager">
      <div>
        <p class="brand-title">BiharResult.Live</p>
        <p class="brand-tagline">Pan-India Sarkari Result, Govt Jobs, Admit Card &amp; Exam Portal</p>
      </div>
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
      <li><a href="../../index.html">Home</a></li>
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
  <nav class="breadcrumb" aria-label="Breadcrumb">
    <ol>
      <li><a href="../../index.html">Home</a></li>
      <li><a href="../../${escapeHtml(candidate.breadcrumbUrl)}">${escapeHtml(candidate.breadcrumbName)}</a></li>
      <li>${escapeHtml(article.title)}</li>
    </ol>
  </nav>
  <article class="section-card post-header">
    <h1>${escapeHtml(article.title)}</h1>
    <p><strong>Published:</strong> ${escapeHtml(candidate.publishedDate)} &nbsp;|&nbsp; <strong>Updated:</strong> ${escapeHtml(today)}</p>
    <p>${escapeHtml(article.intro)}</p>
    <div class="notice-box"><strong>${escapeHtml(article.noticeBox || "Verify all final dates and official instructions directly on the issuing authority portal.")}</strong></div>
    <h2>Important Highlights</h2>
    ${renderTable(article.highlights)}
    ${Array.isArray(article.importantDates) && article.importantDates.length ? `<h2>Important Dates</h2>${renderTable(article.importantDates)}` : ""}
    ${eligibilityHtml}
    ${stepsHtml}
    <h2>Frequently Asked Questions</h2>
    ${faqsHtml}
    <section class="important-links-section" aria-label="Important Official Links">
      <h2>Some Useful Important Links</h2>
      <div class="table-wrap">
        <table class="important-links-table">
          <tbody>
            <tr>
              <th>${candidate.folder === "admit-card" ? "Download Admit Card" : candidate.folder === "results" ? "Check Result / Merit List" : candidate.folder === "answer-key" ? "Download Answer Key" : "Apply Online / Official Form"}</th>
              <td>
                <a class="imp-click-link" href="${escapeHtml(verification.officialUrl)}" target="_blank" rel="nofollow noopener noreferrer">Click Here</a>
                <span class="imp-link-note">${escapeHtml(article.badge || article.status || "Official Update")}</span>
              </td>
            </tr>
            <tr>
              <th>Download Official Notification</th>
              <td><a class="imp-click-link" href="${escapeHtml(verification.officialUrl)}" target="_blank" rel="nofollow noopener noreferrer">Click Here</a></td>
            </tr>
            <tr>
              <th>Check Latest Sarkari Result</th>
              <td><a class="imp-click-link" href="../../latest-result.html">Click Here</a></td>
            </tr>
            <tr>
              <th>${escapeHtml(verification.authority.key)} Official Website</th>
              <td><a class="imp-click-link" href="${escapeHtml(verification.officialUrl)}" target="_blank" rel="nofollow noopener noreferrer">Click Here</a></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <div class="disclaimer-box">BiharResult.Live is an independent educational portal. Always confirm final dates, eligibility, and fees on the official issuing authority website.</div>
  </article>
</main>
<footer>
  <div class="container footer-grid">
    <div class="footer-about">
      <div class="brand-wrap">
        <img src="../../assets/logo/logo.svg" alt="BiharResult.Live" width="40" height="40" loading="lazy">
        <span class="brand-title" style="font-size: 1.15rem; color: #fff;">BiharResult.Live</span>
      </div>
      <p style="margin-top: 0.75rem; font-size: 0.88rem; line-height: 1.6; opacity: 0.9;">Independent Pan-India education and examination portal providing structured, verified updates for Government Jobs, Results, Admit Cards, Entrance Exams, and Scholarships.</p>
    </div>
    <div class="footer-links">
      <h3>Exam Hubs</h3>
      <ul>
        <li><a href="../../latest-jobs.html">Latest Govt Jobs</a></li>
        <li><a href="../../latest-result.html">Latest Results</a></li>
        <li><a href="../../admit-card.html">Admit Cards</a></li>
        <li><a href="../../central-jobs.html">Central Govt Exams</a></li>
        <li><a href="../../entrance-exams.html">Entrance Exams</a></li>
        <li><a href="../../scholarships.html">Scholarships</a></li>
        <li><a href="../../state-exams.html">State-Wise Exams</a></li>
        <li><a href="../../search.html">Smart Search</a></li>
      </ul>
    </div>
    <div class="footer-links">
      <h3>Trust &amp; Legal</h3>
      <ul>
        <li><a href="../../about.html">About Us</a></li>
        <li><a href="../../editorial-policy.html">Editorial Policy</a></li>
        <li><a href="../../correction-policy.html">Correction Policy</a></li>
        <li><a href="../../contact.html">Contact Us</a></li>
        <li><a href="../../privacy-policy.html">Privacy Policy</a></li>
        <li><a href="../../disclaimer.html">Disclaimer</a></li>
        <li><a href="../../terms.html">Terms &amp; Conditions</a></li>
      </ul>
    </div>
    <div class="footer-social">
      <h3>Official Channels</h3>
      <p style="font-size: 0.85rem; margin-bottom: 0.75rem; opacity: 0.9;">Follow for daily verified exam and job alerts:</p>
      <div class="social-btns">
        <a href="https://t.me/biharresultlive" class="social-btn telegram" target="_blank" rel="noopener noreferrer">Telegram</a>
        <a href="https://whatsapp.com/channel/biharresultlive" class="social-btn whatsapp" target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </div>
    </div>
  </div>
  <div class="footer-bottom">
    <div class="container"><p>&copy; <span class="current-year">2026</span> BiharResult.Live &mdash; Independent Pan-India Education &amp; Examination Portal. Always verify from official sources.</p></div>
  </div>
</footer>
<button id="back-to-top" class="back-to-top" aria-label="Back to top">Top</button>
<script src="../../js/posts-data.js?v=${VERSION}" defer></script>
<script src="../../js/main.js?v=${VERSION}" defer></script>
<script src="../../analytics.js?v=${VERSION}" defer></script>
</body></html>
`;
}

export function publishPost(article, candidate, verification, existingPosts) {
  const relUrl = `posts/${candidate.folder}/${candidate.slug}.html`;
  const absPath = path.join(REPO_ROOT, relUrl);
  if (fs.existsSync(absPath)) {
    throw new Error(`Refusing to overwrite existing post: ${relUrl}`);
  }

  // 1. Write HTML file
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, renderPostHtml(article, candidate, verification), "utf8");

  // 2. Prepend to js/posts-data.js
  const nextId = existingPosts.reduce((max, p) => Math.max(max, Number(p.id) || 0), 100) + 1;
  const today = todayIso();
  const entry = {
    id: nextId,
    title: article.title,
    category: `${candidate.category},${verification.authority.key}`,
    status: article.status || "Active Update",
    date: candidate.publishedDate,
    lastUpdated: today,
    organization: verification.authority.name,
    shortName: verification.authority.key,
    state: verification.authority.state || "All India",
    url: relUrl,
    officialWebsite: verification.officialUrl,
    badge: article.badge || article.status || "Official Update",
    priority: true,
    keywords: Array.isArray(article.keywords) ? article.keywords : [article.title]
  };

  const postsDataPath = path.join(REPO_ROOT, "js", "posts-data.js");
  const rawPostsData = fs.readFileSync(postsDataPath, "utf8");
  const entryStr = JSON.stringify(entry, null, 2).replace(/^/gm, "  ");
  const updatedPostsData = rawPostsData.replace("const postsData = [", `const postsData = [\n${entryStr},`);
  fs.writeFileSync(postsDataPath, updatedPostsData, "utf8");

  // 3. Append to sitemap.xml
  const sitemapPath = path.join(REPO_ROOT, "sitemap.xml");
  const rawSitemap = fs.readFileSync(sitemapPath, "utf8");
  const newUrlTag = `  <url><loc>https://biharresult.live/${relUrl}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>\n</urlset>`;
  fs.writeFileSync(sitemapPath, rawSitemap.replace("</urlset>", newUrlTag), "utf8");

  existingPosts.unshift(entry);
  return { id: nextId, relUrl, liveUrl: `https://biharresult.live/${relUrl}` };
}

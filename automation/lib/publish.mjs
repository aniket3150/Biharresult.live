import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT, escapeHtml, todayIso } from "./utils.mjs";

const VERSION = "20261208g";

function renderTable(rows) {
  if (!Array.isArray(rows) || !rows.length) return "";
  return `<div class="table-wrap"><table><tbody>${rows
    .map((r) => `<tr><th>${escapeHtml(r[0])}</th><td>${escapeHtml(r.slice(1).join(" — "))}</td></tr>`)
    .join("")}</tbody></table></div>`;
}

function buildImportantLinksRows(article, candidate, verification) {
  const vl = verification.verifiedLinks || {};
  const fallback = verification.officialUrl;
  const rows = [];

  const usedUrls = new Set();
  const pushRow = (label, href, note, internal = false) => {
    if (!href) return;
    const norm = href.trim().replace(/\/+$/, "");
    if (!internal && usedUrls.has(norm)) return;
    if (!internal) usedUrls.add(norm);
    rows.push([label, href, note, internal]);
  };

  if (candidate.folder === "admit-card" && (vl.admitCardUrl || fallback)) {
    pushRow("Download Admit Card", vl.admitCardUrl || fallback, article.badge || article.status || "Official Link");
  } else if (candidate.folder === "results" && (vl.resultUrl || fallback)) {
    pushRow("Check Result / Merit List", vl.resultUrl || fallback, article.badge || article.status || "Official Link");
  } else if (candidate.folder === "answer-key" && (vl.answerKeyUrl || fallback)) {
    pushRow("Download Answer Key", vl.answerKeyUrl || fallback, article.badge || article.status || "Official Link");
  } else if (vl.applyUrl || fallback) {
    pushRow("Apply Online / Official Form", vl.applyUrl || fallback, article.badge || article.status || "Official Link");
  }

  if (vl.notificationPdfUrl) {
    pushRow("Download Official Notification PDF", vl.notificationPdfUrl, "Official PDF");
  }

  pushRow(`${verification.authority.key} Official Website`, vl.officialWebsiteUrl || fallback, null);
  pushRow("Check Latest Sarkari Result", "../../latest-result.html", null, true);

  return rows
    .map(([label, href, note, internal]) => {
      const targetAttr = internal ? "" : ` target="_blank" rel="nofollow noopener noreferrer"`;
      const noteHtml = note ? ` <span class="imp-link-note">${escapeHtml(note)}</span>` : "";
      return `            <tr>
              <th>${escapeHtml(label)}</th>
              <td><a class="imp-click-link" href="${escapeHtml(href)}"${targetAttr}>Click Here</a>${noteHtml}</td>
            </tr>`;
    })
    .join("\n");
}

export function renderPostHtml(article, candidate, verification) {
  const relUrl = `posts/${candidate.folder}/${candidate.slug}.html`;
  const canonical = `https://biharresult.live/${relUrl}`;
  const today = todayIso();
  const kw = Array.isArray(article.keywords) ? article.keywords.join(", ") : candidate.category;

  const folderBreadcrumbMap = {
    jobs: { name: "Latest Jobs", url: "latest-jobs.html" },
    results: { name: "Latest Result", url: "latest-result.html" },
    "admit-card": { name: "Admit Card", url: "admit-card.html" },
    "answer-key": { name: "Answer Key", url: "answer-key.html" },
    admission: { name: "Admissions", url: "admission.html" },
    "sarkari-yojana": { name: "Scholarships", url: "scholarships.html" }
  };
  const fb = folderBreadcrumbMap[candidate.folder] || { name: "Latest Updates", url: "index.html" };
  const breadcrumbName = candidate.breadcrumbName || fb.name;
  const breadcrumbUrl = candidate.breadcrumbUrl || fb.url;

  const isJobPost = candidate.folder === "jobs" && !/calendar|syllabus|notice|corrigendum/i.test(article.title);
  const jobPostingNode = isJobPost
    ? [
        {
          "@type": "JobPosting",
          title: article.title,
          description: article.metaDescription,
          datePosted: candidate.publishedDate,
          validThrough: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
          employmentType: "FULL_TIME",
          hiringOrganization: {
            "@type": "Organization",
            name: verification.authority.name,
            sameAs: verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl
          },
          jobLocation: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressRegion: verification.authority.state || "India",
              addressCountry: "IN"
            }
          }
        }
      ]
    : [];

  const folderBannerMap = {
    jobs: "discover-jobs-1200x675.png",
    results: "discover-results-1200x675.png",
    "admit-card": "discover-admit-card-1200x675.png",
    "answer-key": "discover-answer-key-1200x675.png",
    admission: "discover-admission-1200x675.png",
    "sarkari-yojana": "discover-admission-1200x675.png"
  };
  const bannerFile = candidate.bannerFile || folderBannerMap[candidate.folder] || "discover-default-1200x675.png";
  const bannerUrl = `https://biharresult.live/assets/banners/${bannerFile}`;
  const publishedIso = /^\d{4}-\d{2}-\d{2}$/.test(String(candidate.publishedDate || ""))
    ? `${candidate.publishedDate}T09:00:00+05:30`
    : candidate.publishedDate;
  const modifiedIso = /^\d{4}-\d{2}-\d{2}$/.test(String(today || ""))
    ? `${today}T09:00:00+05:30`
    : today;

  const schemaGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "NewsArticle",
        inLanguage: "en-IN",
        headline: article.title,
        description: article.metaDescription,
        image: { "@type": "ImageObject", url: bannerUrl, width: 1200, height: 675 },
        author: { "@type": "Organization", name: "BiharResult.Live", url: "https://biharresult.live/about.html" },
        publisher: {
          "@type": "Organization",
          name: "BiharResult.Live",
          logo: { "@type": "ImageObject", url: "https://biharresult.live/assets/og-banner.png" }
        },
        mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
        articleSection: candidate.category,
        datePublished: publishedIso,
        dateModified: modifiedIso
      },
      ...jobPostingNode,
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://biharresult.live/" },
          { "@type": "ListItem", position: 2, name: breadcrumbName, item: `https://biharresult.live/${breadcrumbUrl}` },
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

  const feeHtml =
    Array.isArray(article.applicationFee) && article.applicationFee.length
      ? `<h2>Application Fee (आवेदन शुल्क)</h2>${renderTable(article.applicationFee)}`
      : "";

  const ageHeading = article.ageAsOn ? `Age Limit — आयु सीमा (As on ${escapeHtml(article.ageAsOn)})` : "Age Limit (आयु सीमा)";
  const ageHtml =
    Array.isArray(article.ageLimit) && article.ageLimit.length
      ? `<h2>${ageHeading}</h2>${renderTable(article.ageLimit)}`
      : "";

  const vacancyHtml =
    Array.isArray(article.vacancyDetails) && article.vacancyDetails.length
      ? `<h2>Vacancy Details (रिक्तियों का विवरण)</h2>${renderTable(article.vacancyDetails)}`
      : "";

  const eligibilityHtml =
    Array.isArray(article.eligibility) && article.eligibility.length
      ? `<h2>Eligibility &amp; Key Requirements (पात्रता मानदंड)</h2><ul>${article.eligibility.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>`
      : "";

  const selectionHtml =
    Array.isArray(article.selectionProcess) && article.selectionProcess.length
      ? `<h2>Selection Process (चयन प्रक्रिया)</h2><ul>${article.selectionProcess.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>`
      : "";

  const stepsHtml =
    Array.isArray(article.steps) && article.steps.length
      ? `<h2>How to Apply / Check Official Update (आवेदन / डाउनलोड कैसे करें)</h2><ol>${article.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>`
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
  <meta property="og:image" content="${bannerUrl}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="675">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(article.title)}">
  <meta name="twitter:description" content="${escapeHtml(article.metaDescription)}">
  <meta name="twitter:image" content="${bannerUrl}">
  <link rel="alternate" type="application/rss+xml" title="BiharResult.Live RSS Feed" href="https://biharresult.live/rss.xml">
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
      <li><a href="../../${escapeHtml(breadcrumbUrl)}">${escapeHtml(breadcrumbName)}</a></li>
      <li>${escapeHtml(article.title)}</li>
    </ol>
  </nav>
  <article class="section-card post-header">
    <h1>${escapeHtml(article.title)}</h1>
    <p><strong>Published:</strong> ${escapeHtml(candidate.publishedDate)} &nbsp;|&nbsp; <strong>Updated:</strong> ${escapeHtml(today)}</p>
    <figure class="discover-hero" style="margin: 0.75rem 0 1rem;">
      <img src="../../assets/banners/${escapeHtml(bannerFile)}" alt="${escapeHtml(article.title)}" width="1200" height="675" style="width:100%;height:auto;border-radius:10px;border:1px solid #e2e8f0;" loading="eager" fetchpriority="high">
    </figure>
    <p>${escapeHtml(article.intro)}</p>
    <div class="notice-box"><strong>${escapeHtml(article.noticeBox || "Verify all final dates and official instructions directly on the issuing authority portal.")}</strong></div>
    <h2>Important Highlights (मुख्य जानकारी)</h2>
    ${renderTable(article.highlights)}
    ${Array.isArray(article.importantDates) && article.importantDates.length ? `<h2>Important Dates (महत्वपूर्ण तिथियाँ)</h2>${renderTable(article.importantDates)}` : ""}
    ${feeHtml}
    ${ageHtml}
    ${vacancyHtml}
    ${eligibilityHtml}
    ${selectionHtml}
    ${stepsHtml}
    <h2>Frequently Asked Questions</h2>
    ${faqsHtml}
    <section class="important-links-section" aria-label="Important Official Links">
      <h2>Some Useful Important Links</h2>
      <div class="table-wrap">
        <table class="important-links-table">
          <tbody>
${buildImportantLinksRows(article, candidate, verification)}
          </tbody>
        </table>
      </div>
    </section>
    <div class="disclaimer-box">BiharResult.Live is an independent informational platform. It is not affiliated with any government authority. Users should verify information through official government sources.</div>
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
        <a href="https://www.instagram.com/biharresult.live/" class="social-btn instagram" target="_blank" rel="noopener noreferrer">Instagram</a>
        <a href="https://t.me/biharresultlive" class="social-btn telegram" target="_blank" rel="noopener noreferrer">Telegram</a>
        <a href="https://whatsapp.com/channel/0029Vb9gUBXGE56kppWg8C40" class="social-btn whatsapp" target="_blank" rel="noopener noreferrer">WhatsApp</a>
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
    officialWebsite: verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl,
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

/**
 * Update an existing BiharResult.Live article in place without creating a duplicate
 * or changing its URL, canonical link, layout, CSS, or numeric ID.
 */
export function updateExistingPost(existingPost, article, candidate, verification) {
  const relUrl = String(existingPost.url || "").replace(/^\/+/, "");
  const absPath = path.join(REPO_ROOT, relUrl);
  if (!relUrl || !fs.existsSync(absPath)) {
    throw new Error(`Cannot update missing post file: ${relUrl}`);
  }

  const today = todayIso();
  let html = fs.readFileSync(absPath, "utf8");

  // 1. Update JSON-LD dateModified
  html = html.replace(/"dateModified"\s*:\s*"[^"]+"/g, `"dateModified":"${today}"`);

  // 2. Update visible "Updated:" line if present
  html = html.replace(
    /(<strong>Updated(?:\s+On)?:<\/strong>\s*)([^<]+)/i,
    `$1${today}`
  );

  // 3. Insert or refresh a verified update callout right under <h1> without disturbing existing layout
  const updateBanner = `<div class="notice-box" data-auto-update="${today}"><strong>Latest Verified Update (${escapeHtml(today)}):</strong> ${escapeHtml(article.noticeBox || `Verified fresh details on ${verification.officialUrl}.`)}</div>`;
  if (/data-auto-update="[^"]*"/i.test(html)) {
    html = html.replace(/<div class="notice-box" data-auto-update="[^"]*">[\s\S]*?<\/div>/i, updateBanner);
  } else {
    html = html.replace(/(<\/h1>)/i, `$1\n    ${updateBanner}`);
  }

  fs.writeFileSync(absPath, html, "utf8");

  // 4. Update lastUpdated in js/posts-data.js strictly for this post's entry block
  const postsDataPath = path.join(REPO_ROOT, "js", "posts-data.js");
  let rawPostsData = fs.readFileSync(postsDataPath, "utf8");
  const escapedUrl = relUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const entryRegex = new RegExp(`(\\{[^{}]*"?url"?\\s*:\\s*"${escapedUrl}"[^{}]*\\})`, "s");
  rawPostsData = rawPostsData.replace(entryRegex, (block) => {
    let next = block.replace(/("?lastUpdated"?\s*:\s*)"[^"]*"/, `$1"${today}"`);
    if (article.status) {
      next = next.replace(/("?status"?\s*:\s*)"[^"]*"/, `$1${JSON.stringify(article.status)}`);
    }
    return next;
  });
  fs.writeFileSync(postsDataPath, rawPostsData, "utf8");

  // 5. Update <lastmod> in sitemap.xml for this exact existing URL
  const sitemapPath = path.join(REPO_ROOT, "sitemap.xml");
  let rawSitemap = fs.readFileSync(sitemapPath, "utf8");
  const smRegex = new RegExp(
    `(<url>\\s*<loc>https:\\/\\/biharresult\\.live\\/${escapedUrl}<\\/loc>\\s*<lastmod>)[^<]+(<\\/lastmod>)`,
    "i"
  );
  if (smRegex.test(rawSitemap)) {
    rawSitemap = rawSitemap.replace(smRegex, `$1${today}$2`);
    fs.writeFileSync(sitemapPath, rawSitemap, "utf8");
  }

  existingPost.lastUpdated = today;
  return { id: existingPost.id, relUrl, liveUrl: `https://biharresult.live/${relUrl}`, updatedExisting: true };
}

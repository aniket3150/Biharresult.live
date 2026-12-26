import fs from "node:fs";
import path from "node:path";
import { getRepoRoot, escapeHtml, todayIso, nowIso } from "./utils.mjs";
import { LIFECYCLE_STAGES, inferSectionAndCategories } from "./lifecycle.mjs";
import { buildCanonicalExamKey } from "./dedupe.mjs";

function getLiveAssetVersion() {
  try {
    const idx = fs.readFileSync(path.join(getRepoRoot(), "index.html"), "utf8");
    const m = idx.match(/css\/style\.css\?v=([A-Za-z0-9._-]+)/);
    if (m) return m[1];
  } catch {}
  return "20261221a";
}
const VERSION = getLiveAssetVersion();

function buildAutoHindiSummary(article, candidate, verification) {
  if (article.hindiSummary) return article.hindiSummary;
  const org = verification.authority?.name || verification.authority?.key || "संबंधित विभाग";
  const site = verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl || "";
  const domain = site ? site.replace(/^https?:\/\//i, "").replace(/\/.*$/, "") : "";
  const cat = String(candidate.folder || "").toLowerCase();
  const status = article.status || "नवीनतम आधिकारिक अपडेट";
  if (cat === "admit-card") {
    return `${org} द्वारा ${article.title} से जुड़ा एडमिट कार्ड / परीक्षा अपडेट (${status}) जारी किया गया है। छात्र अपना रजिस्ट्रेशन नंबर व जन्म तिथि तैयार रखें और नीचे दिए गए डायरेक्ट ऑफिशियल लिंक${domain ? ` (${domain})` : ""} से एडमिट कार्ड व परीक्षा केंद्र की जानकारी डाउनलोड करें।`;
  }
  if (cat === "results") {
    return `${org} ने ${article.title} का परिणाम / स्कोरकार्ड अपडेट (${status}) जारी किया है। अभ्यर्थी अपना रोल नंबर व जन्म तिथि डालकर नीचे दिए आधिकारिक पोर्टल${domain ? ` (${domain})` : ""} पर रिजल्ट व कट-ऑफ चेक कर सकते हैं।`;
  }
  if (cat === "answer-key") {
    return `${org} द्वारा ${article.title} की आधिकारिक उत्तर कुंजी (Answer Key — ${status}) जारी की गई है। छात्र अपनी रिस्पॉन्स शीट मिलान करें और निर्धारित अंतिम तिथि से पहले ऑनलाइन आपत्ति (Objection) दर्ज कर सकते हैं${domain ? ` (${domain})` : ""}।`;
  }
  if (cat === "admission") {
    return `${org} ने ${article.title} से संबंधित प्रवेश / काउंसलिंग अपडेट (${status}) जारी किया है। विद्यार्थी पात्रता, महत्वपूर्ण तिथियाँ व आवश्यक दस्तावेज़ नीचे पढ़कर आधिकारिक वेबसाइट${domain ? ` (${domain})` : ""} से आवेदन/काउंसलिंग पूरा करें।`;
  }
  return `${org} द्वारा ${article.title} (${status}) के लिए आधिकारिक सूचना जारी की गई है। इच्छुक छात्र नीचे दी गई महत्वपूर्ण तिथियाँ, आवेदन शुल्क, आयु सीमा, शैक्षणिक योग्यता और ऑनलाइन आवेदन लिंक${domain ? ` (${domain})` : ""} ध्यानपूर्वक जांच लें।`;
}

function renderTable(rows) {
  if (!Array.isArray(rows) || !rows.length) return "";
  return `<div class="table-wrap"><table><tbody>${rows
    .map((r) => `<tr><th>${escapeHtml(r[0])}</th><td>${escapeHtml(r.slice(1).join(" — "))}</td></tr>`)
    .join("")}</tbody></table></div>`;
}

function buildImportantLinksList(article, candidate, verification) {
  const vl = verification.verifiedLinks || {};
  const fallback = verification.officialUrl;
  const rows = [];
  const usedUrls = new Set();

  const pushRow = (label, href, note, internal = false) => {
    if (!href) return;
    let safeHref = href.trim();
    if (!internal && /(AWSAccessKeyId|X-Amz-Credential|X-Amz-Signature|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z\-_]{35}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{36})/.test(safeHref)) {
      try {
        safeHref = `${new URL(safeHref).origin}/`;
      } catch {
        return;
      }
    }
    const norm = safeHref.replace(/\/+$/, "");
    if (!internal && usedUrls.has(norm)) return;
    if (!internal) usedUrls.add(norm);
    rows.push({ label, href: safeHref, note, internal });
  };

  const stage = article.lifecycleStage || candidate.lifecycleStage;

  if (article.isComingSoon) {
    pushRow(
      "Official Notification & Apply Link",
      vl.officialWebsiteUrl || fallback,
      article.badge || "COMING SOON — Official Notification Awaited"
    );
  } else {
    if (stage === "RESULT_DECLARED" || stage === "FINAL_MERIT_LIST" || candidate.folder === "results") {
      if (vl.resultUrl || fallback) {
        pushRow(
          stage === "FINAL_MERIT_LIST" ? "Download Final Merit List" : "Check Official Result / Scorecard",
          vl.resultUrl || fallback,
          article.badge || article.status || "Official Link"
        );
      }
    }
    if (stage === "ANSWER_KEY_RELEASED" || candidate.folder === "answer-key") {
      if (vl.answerKeyUrl || fallback) {
        pushRow("Download Official Answer Key", vl.answerKeyUrl || fallback, article.badge || "Answer Key Out");
      }
    }
    if (stage === "ADMIT_CARD_RELEASED" || stage === "EXAM_CITY_INTIMATION" || candidate.folder === "admit-card") {
      if (vl.admitCardUrl || fallback) {
        pushRow(
          stage === "EXAM_CITY_INTIMATION" ? "Check Exam City / Application Status" : "Download Official Admit Card",
          vl.admitCardUrl || fallback,
          article.badge || "Admit Card Out"
        );
      }
    }
    if (vl.applyUrl) {
      pushRow("Apply Online / Official Portal", vl.applyUrl, article.badge || "Apply Online");
    } else if (!rows.length && fallback) {
      pushRow("Official Update / Apply Online", fallback, article.badge || article.status || "Official Link");
    }
    if (vl.notificationPdfUrl) {
      pushRow("Download Official Notification PDF", vl.notificationPdfUrl, "Official PDF");
    }
  }

  pushRow(`${verification.authority.key} Official Website`, vl.officialWebsiteUrl || fallback, null);
  pushRow("Check Latest Sarkari Result", "../../latest-result.html", null, true);

  return rows;
}

function renderImportantLinksRowsHtml(rows) {
  return rows
    .map(({ label, href, note, internal }) => {
      const targetAttr = internal ? "" : ` target="_blank" rel="nofollow noopener noreferrer"`;
      const noteHtml = note ? ` <span class="imp-link-note">${escapeHtml(note)}</span>` : "";
      return `            <tr>
              <th>${escapeHtml(label)}</th>
              <td><a class="imp-click-link" href="${escapeHtml(href)}"${targetAttr}>Click Here</a>${noteHtml}</td>
            </tr>`;
    })
    .join("\n");
}

function renderBodySections(article) {
  const sections = [];

  sections.push(`<!-- AUTO:HIGHLIGHTS:START -->
    <h2>Important Highlights</h2>
    ${renderTable(article.highlights)}
    <!-- AUTO:HIGHLIGHTS:END -->`);

  if (Array.isArray(article.importantDates) && article.importantDates.length) {
    sections.push(`<!-- AUTO:DATES:START -->
    <h2>Important Dates</h2>
    ${renderTable(article.importantDates)}
    <!-- AUTO:DATES:END -->`);
  }

  if (Array.isArray(article.applicationFee) && article.applicationFee.length) {
    sections.push(`<!-- AUTO:FEE:START -->
    <h2>Application Fee</h2>
    ${renderTable(article.applicationFee)}
    <!-- AUTO:FEE:END -->`);
  }

  if (Array.isArray(article.ageLimit) && article.ageLimit.length) {
    const ageHeading = article.ageAsOn ? `Age Limit (As on ${escapeHtml(article.ageAsOn)})` : "Age Limit";
    sections.push(`<!-- AUTO:AGE:START -->
    <h2>${ageHeading}</h2>
    ${renderTable(article.ageLimit)}
    <!-- AUTO:AGE:END -->`);
  }

  if (Array.isArray(article.vacancyDetails) && article.vacancyDetails.length) {
    sections.push(`<!-- AUTO:VACANCY:START -->
    <h2>Vacancy Details</h2>
    ${renderTable(article.vacancyDetails)}
    <!-- AUTO:VACANCY:END -->`);
  }

  if (Array.isArray(article.categoryWiseVacancy) && article.categoryWiseVacancy.length) {
    sections.push(`<!-- AUTO:CATVACANCY:START -->
    <h2>Category-Wise Vacancy</h2>
    ${renderTable(article.categoryWiseVacancy)}
    <!-- AUTO:CATVACANCY:END -->`);
  }

  if (Array.isArray(article.eligibility) && article.eligibility.length) {
    sections.push(`<!-- AUTO:ELIGIBILITY:START -->
    <h2>Educational Qualification &amp; Eligibility</h2>
    <ul>${article.eligibility.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul>
    <!-- AUTO:ELIGIBILITY:END -->`);
  }

  if (Array.isArray(article.selectionProcess) && article.selectionProcess.length) {
    sections.push(`<!-- AUTO:SELECTION:START -->
    <h2>Selection Process</h2>
    <ol>${article.selectionProcess.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>
    <!-- AUTO:SELECTION:END -->`);
  }

  if (Array.isArray(article.examPattern) && article.examPattern.length) {
    sections.push(`<!-- AUTO:PATTERN:START -->
    <h2>Exam Pattern</h2>
    ${renderTable(article.examPattern)}
    <!-- AUTO:PATTERN:END -->`);
  }

  if (article.salary) {
    sections.push(`<!-- AUTO:SALARY:START -->
    <h2>Salary &amp; Pay Scale</h2>
    <p>${escapeHtml(article.salary)}</p>
    <!-- AUTO:SALARY:END -->`);
  }

  if (Array.isArray(article.requiredDocuments) && article.requiredDocuments.length) {
    sections.push(`<!-- AUTO:DOCS:START -->
    <h2>Required Documents</h2>
    <ul>${article.requiredDocuments.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>
    <!-- AUTO:DOCS:END -->`);
  }

  if (Array.isArray(article.steps) && article.steps.length) {
    const stepRows = article.steps
      .map((s, idx) => `<tr><td><span class="step-badge">Step ${idx + 1}</span></td><td>${escapeHtml(s)}</td></tr>`)
      .join("");
    sections.push(`<!-- AUTO:STEPS:START -->
    <h2>How to Apply / Check Official Update</h2>
    <div class="table-wrap"><table class="steps-table"><thead><tr><th>Step</th><th>Action / Instructions</th></tr></thead><tbody>${stepRows}</tbody></table></div>
    <!-- AUTO:STEPS:END -->`);
  }

  if (Array.isArray(article.importantInstructions) && article.importantInstructions.length) {
    sections.push(`<!-- AUTO:INSTRUCTIONS:START -->
    <h2>Important Instructions</h2>
    <ul>${article.importantInstructions.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>
    <!-- AUTO:INSTRUCTIONS:END -->`);
  }

  return sections.join("\n    ");
}

function renderUpdateHistoryItem(dateStr, stageLabel, summary, sourceUrl) {
  const linkPart = sourceUrl
    ? ` (<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="nofollow noopener noreferrer">Official Source</a>)`
    : "";
  return `        <li><strong>${escapeHtml(dateStr)} — ${escapeHtml(stageLabel)}:</strong> ${escapeHtml(summary)}${linkPart}</li>`;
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
    syllabus: { name: "Syllabus", url: "syllabus.html" },
    university: { name: "University", url: "university.html" },
    scholarships: { name: "Scholarships", url: "scholarships.html" },
    "sarkari-yojana": { name: "Scholarships", url: "scholarships.html" }
  };
  const fb = folderBreadcrumbMap[candidate.folder] || { name: "Latest Updates", url: "index.html" };
  const breadcrumbName = candidate.breadcrumbName || fb.name;
  const breadcrumbUrl = candidate.breadcrumbUrl || fb.url;

  const isConfirmedJobPost =
    candidate.folder === "jobs" &&
    !article.isComingSoon &&
    !/calendar|syllabus|notice|corrigendum/i.test(article.title);
  const jobPostingNode = isConfirmedJobPost
    ? [
        {
          "@type": "JobPosting",
          title: article.title,
          description: article.metaDescription,
          datePosted: candidate.publishedDate,
          validThrough: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
          employmentType: "FULL_TIME",
          directApply: false,
          hiringOrganization: {
            "@type": "Organization",
            name: verification.authority.name,
            sameAs: verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl
          },
          jobLocation: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              streetAddress: verification.authority.state === "Bihar" ? "Patna Secretariat Area" : "Central Government Recruitment Office",
              addressLocality: verification.authority.state === "Bihar" ? "Patna" : "New Delhi",
              addressRegion: verification.authority.state || "Delhi",
              postalCode: verification.authority.state === "Bihar" ? "800001" : "110001",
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
    syllabus: "discover-default-1200x675.png",
    university: "discover-default-1200x675.png",
    scholarships: "discover-admission-1200x675.png",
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

  const stageMeta = LIFECYCLE_STAGES[article.lifecycleStage] || LIFECYCLE_STAGES.NOTIFICATION_RELEASED;
  const initialHistoryItem = renderUpdateHistoryItem(
    today,
    article.isComingSoon ? article.badge || "COMING SOON" : stageMeta.label,
    article.isComingSoon
      ? "Initial Coming Soon tracker published based on verified authority announcement (official notification awaited)."
      : `Initial verified update published (${article.status || stageMeta.defaultStatus}).`,
    verification.officialUrl
  );

  const comingSoonBanner = article.isComingSoon
    ? `<div class="notice-box" data-coming-soon-banner="true"><strong>${escapeHtml(article.badge || "COMING SOON")} — Expected Update Disclaimer:</strong> This page tracks an expected recruitment/examination update linked to ${escapeHtml(verification.authority.name)}. Official notification PDF, exact vacancies, and confirmed dates are awaited and will automatically replace this notice on the same URL once officially released.</div>`
    : "";

  const faqsHtml = (article.faqs || [])
    .map((f) => `<h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p>`)
    .join("");

  const importantLinksRows = buildImportantLinksList(article, candidate, verification);
  const rawTitleClean = String(article.title || "").replace(/\s*\|\s*BiharResult\.Live\s*$/i, "").trim();
  const seoTitle =
    rawTitleClean.length <= 45
      ? `${rawTitleClean} | BiharResult.Live`
      : rawTitleClean.length <= 64
        ? rawTitleClean
        : rawTitleClean.slice(0, 62).replace(/\s+\S*$/, "").replace(/[\s,(\-—–:;]+$/, "").trim();

  return `<!doctype html><html lang="en"><head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(seoTitle)}</title>
  <meta name="description" content="${escapeHtml(article.metaDescription)}">
  <meta name="keywords" content="${escapeHtml(kw)}">
  <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">
  <link rel="canonical" href="${canonical}">
  <meta property="og:title" content="${escapeHtml(seoTitle)}">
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
  <nav class="breadcrumb" aria-label="Breadcrumb">
    <ol>
      <li><a href="/">Home</a></li>
      <li><a href="../../${escapeHtml(breadcrumbUrl)}">${escapeHtml(breadcrumbName)}</a></li>
      <li>${escapeHtml(article.title)}</li>
    </ol>
  </nav>
  <article class="section-card post-header">
    <h1>${escapeHtml(article.title)}</h1>
    ${comingSoonBanner}
    <p><strong>Published:</strong> ${escapeHtml(candidate.publishedDate)} &nbsp;|&nbsp; <strong>Updated:</strong> ${escapeHtml(today)}</p>
    <figure class="discover-hero" style="margin: 0.75rem 0 1rem;">
      <picture><source srcset="../../assets/banners/${escapeHtml(bannerFile.replace(/\.png$/i, ".webp"))}" type="image/webp"><img src="../../assets/banners/${escapeHtml(bannerFile)}" alt="${escapeHtml(article.title)}" width="1200" height="675" style="width:100%;height:auto;border-radius:10px;border:1px solid #e2e8f0;" loading="eager" fetchpriority="high" decoding="async"></picture>
    </figure>
    <!-- AUTO:INTRO:START -->
    <p>${escapeHtml(article.intro)}</p>
    <!-- AUTO:INTRO:END -->
    <div class="hindi-summary-box" lang="hi"><span class="hindi-summary-title">📌 सरल हिंदी विवरण (छात्रों के लिए मुख्य जानकारी):</span><p>${escapeHtml(buildAutoHindiSummary(article, candidate, verification))}</p></div>
    <div class="notice-box" data-primary-notice="true"><strong>${escapeHtml(article.noticeBox || "Verify all final dates and official instructions directly on the issuing authority portal.")}</strong></div>
    <section class="important-links-section" id="important-links" aria-label="Important Official Links">
      <h2>Some Useful Important Links</h2>
      <div class="table-wrap">
        <table class="important-links-table">
          <tbody>
${renderImportantLinksRowsHtml(importantLinksRows)}
          </tbody>
        </table>
      </div>
    </section>
    <!-- AUTO:SECTIONS:START -->
    ${renderBodySections(article)}
    <!-- AUTO:SECTIONS:END -->
    <section class="update-history-section" data-update-history="true" aria-label="Update History">
      <h2>Update History &amp; Lifecycle Timeline</h2>
      <ul class="update-history-list">
${initialHistoryItem}
      </ul>
    </section>
    <h2>Frequently Asked Questions</h2>
    ${faqsHtml}
    <div class="disclaimer-box">BiharResult.Live is an independent informational platform. It is not affiliated with any government authority. Users should verify information through official government sources.</div>
  </article>
  <section class="section-card related-updates" data-related-updates="true" aria-label="Related Verified Updates">
    <h2>Explore More Verified Exam &amp; Job Updates</h2>
    <ul class="updates-list">
      <li><a href="../../${escapeHtml(breadcrumbUrl)}">All ${escapeHtml(breadcrumbName)} Updates 2026–27</a></li>
      <li><a href="../../latest-jobs.html">Latest Government Jobs &amp; New Vacancies 2026–27</a></li>
      <li><a href="../../admit-card.html">Latest Admit Cards &amp; Exam Date Notices</a></li>
      <li><a href="../../latest-result.html">Latest Sarkari Results &amp; Merit Lists</a></li>
      <li><a href="../../answer-key.html">Official Answer Keys &amp; Objection Windows</a></li>
      <li><a href="../../bihar-updates.html">Bihar Special Hub (BPSC, BSSC, BTSC, BSEB &amp; Universities)</a></li>
    </ul>
  </section>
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
        <li><a href="../../bihar-updates.html">Bihar Special Hub</a></li>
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

export function publishPost(article, candidate, verification, existingPosts, options = {}) {
  const repoRoot = getRepoRoot(options.repoRoot);
  const db = options.db || null;
  const relUrl = `posts/${candidate.folder}/${candidate.slug}.html`;
  const absPath = path.join(repoRoot, relUrl);
  if (fs.existsSync(absPath)) {
    throw new Error(`Refusing to overwrite existing post: ${relUrl}`);
  }

  // 1. Write HTML file
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, renderPostHtml(article, candidate, verification), "utf8");

  // 2. Build category tags (supports Bihar + All-India Pan-India categories)
  const secInfo = inferSectionAndCategories(
    article.title,
    candidate.wpCategories || [],
    article.lifecycleStage,
    verification.authority
  );

  // 3. Prepend to js/posts-data.js
  const nextId = existingPosts.reduce((max, p) => Math.max(max, Number(p.id) || 0), 100) + 1;
  const today = todayIso();
  const entry = {
    id: nextId,
    title: article.title,
    category: secInfo.categoryString || `${candidate.category},${verification.authority.key}`,
    status: article.status || (article.isComingSoon ? "Coming Soon — Official Notification Awaited" : "Active Update"),
    date: candidate.publishedDate,
    lastUpdated: today,
    organization: verification.authority.name,
    shortName: verification.authority.key,
    state: verification.authority.state || "All India",
    url: relUrl,
    officialWebsite: verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl,
    badge: article.badge || article.status || "Official Update",
    priority: true,
    trendingRank: candidate.folder === "admit-card" ? 92 : 82,
    keywords: Array.isArray(article.keywords) ? article.keywords : [article.title],
    description: article.metaDescription,
    hindiDescription: buildAutoHindiSummary(article, candidate, verification).slice(0, 175)
  };

  const postsDataPath = path.join(repoRoot, "js", "posts-data.js");
  const rawPostsData = fs.readFileSync(postsDataPath, "utf8");
  const entryStr = JSON.stringify(entry);
  const updatedPostsData = rawPostsData.replace(/const postsData\s*=\s*\[/, `const postsData=[${entryStr},`);
  fs.writeFileSync(postsDataPath, updatedPostsData, "utf8");

  // 4. Append to sitemap.xml (avoid duplicates)
  const sitemapPath = path.join(repoRoot, "sitemap.xml");
  const rawSitemap = fs.readFileSync(sitemapPath, "utf8");
  const fullLoc = `https://biharresult.live/${relUrl}`;
  if (!rawSitemap.includes(`<loc>${fullLoc}</loc>`)) {
    const newUrlTag = `  <url><loc>${fullLoc}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>\n</urlset>`;
    fs.writeFileSync(sitemapPath, rawSitemap.replace("</urlset>", newUrlTag), "utf8");
  }

  existingPosts.unshift(entry);

  // 5. Persist into structured database
  let examRecord = null;
  if (db) {
    const examKey = buildCanonicalExamKey(
      article.title,
      verification.authority.key,
      candidate.advtNo,
      candidate.examYear
    );
    examRecord = db.upsertExamination({
      authorityKey: verification.authority.key,
      department: verification.authority.name,
      examName: article.title.replace(/\s*[—-]\s*Coming Soon$/i, ""),
      normalizedKey: examKey,
      year: candidate.examYear || null,
      advtNo: candidate.advtNo || null,
      category: entry.category,
      state: entry.state,
      lifecycleStage: article.lifecycleStage || (article.isComingSoon ? "COMING_SOON" : "NOTIFICATION_RELEASED"),
      status: entry.status,
      isComingSoon: Boolean(article.isComingSoon),
      postUrl: relUrl,
      postId: nextId,
      slug: candidate.slug,
      officialUrls: [verification.officialUrl, ...Object.values(verification.verifiedLinks || {})].filter(Boolean),
      firstDetectedAt: candidate.detectedAt || nowIso(),
      officialReleaseAt: article.isComingSoon ? null : candidate.publishedDate,
      lastSourceUrl: candidate.sourceUrl,
      stageNote: article.isComingSoon ? "Published Coming Soon tracker" : "Published verified official post"
    });

    const postsTbl = db.loadTable("posts");
    postsTbl.items[relUrl] = {
      ...entry,
      slug: candidate.slug,
      examId: examRecord.examId,
      lifecycleStage: examRecord.lifecycleStage,
      isComingSoon: Boolean(article.isComingSoon),
      updateCount: 0,
      createdByAutomation: true,
      syncedAt: nowIso()
    };
    db.saveTable("posts");

    db.recordUpdateEvent({
      firstDetectedAt: candidate.detectedAt || nowIso(),
      lastCheckedAt: nowIso(),
      officialReleaseAt: article.isComingSoon ? null : candidate.publishedDate,
      examId: examRecord.examId,
      postUrl: relUrl,
      title: article.title,
      sourceId: candidate.sourceId,
      sourceUrl: candidate.sourceUrl,
      officialUrl: verification.officialUrl,
      previousStatus: null,
      newStatus: entry.status,
      previousStage: null,
      newStage: examRecord.lifecycleStage,
      verificationStatus: verification.verificationStatus,
      action: article.isComingSoon ? "COMING_SOON_CREATED" : "CREATED",
      changes: ["Created new post"],
      evidence: { verifiedLinks: verification.verifiedLinks, sourcePriority: verification.sourcePriority }
    });

    db.recordPublication({
      action: article.isComingSoon ? "COMING_SOON_CREATED" : "CREATED",
      postUrl: relUrl,
      postId: nextId,
      examId: examRecord.examId,
      previousStage: null,
      newStage: examRecord.lifecycleStage,
      provider: options.provider || "deterministic-template"
    });
  }

  return {
    id: nextId,
    examId: examRecord?.examId || null,
    relUrl,
    liveUrl: fullLoc,
    isComingSoon: Boolean(article.isComingSoon),
    lifecycleStage: article.lifecycleStage || "NOTIFICATION_RELEASED"
  };
}

/**
 * Safely update an existing BiharResult.Live article in place across its full
 * examination lifecycle (COMING_SOON -> NOTIFICATION_RELEASED -> APPLICATION_STARTED
 * -> ADMIT_CARD_RELEASED -> ANSWER_KEY_RELEASED -> RESULT_DECLARED -> FINAL_MERIT_LIST,
 * plus official Corrigendum/Correction updates) WITHOUT duplicating the post or
 * changing its URL, canonical link, slug, layout, CSS, or deleting historical data.
 */
export function updateExistingPost(existingPost, article, candidate, verification, options = {}) {
  const repoRoot = getRepoRoot(options.repoRoot);
  const db = options.db || null;
  const relUrl = String(existingPost.url || "").replace(/^\/+/, "");
  const absPath = path.join(repoRoot, relUrl);
  if (!relUrl || !fs.existsSync(absPath)) {
    throw new Error(`Cannot update missing post file: ${relUrl}`);
  }

  const today = todayIso();
  const modifiedIso = `${today}T09:00:00+05:30`;
  const previousStage = options.currentStage || (String(existingPost.status || "").toLowerCase().includes("coming soon") ? "COMING_SOON" : "NOTIFICATION_RELEASED");
  const newStage = article.lifecycleStage || candidate.lifecycleStage || "NOTIFICATION_RELEASED";
  const stageMeta = LIFECYCLE_STAGES[newStage] || LIFECYCLE_STAGES.NOTIFICATION_RELEASED;
  const isUpgradingFromComingSoon = previousStage === "COMING_SOON" && newStage !== "COMING_SOON";
  const isCorrection = Boolean(candidate.isCorrection || candidate.isReplacementPdf || options.transitionType === "CORRECTED");

  let html = fs.readFileSync(absPath, "utf8");
  const changes = [];

  // 1. Update JSON-LD dateModified cleanly (preserving canonical @id and datePublished!)
  html = html.replace(/"dateModified"\s*:\s*"[^"]+"/g, `"dateModified":"${modifiedIso}"`);

  // 2. Update visible "Updated:" line
  html = html.replace(/(<strong>Updated(?:\s+On)?:<\/strong>\s*)([^<]+)/i, `$1${today}`);

  // 3. If upgrading a COMING SOON post to Official Notification Released:
  //    refresh title/H1/meta/intro/sections with full official details while keeping exact canonical URL!
  //    Rank-Shield Guard: if this page is in automation/seo-lock.json, NEVER overwrite its locked title/H1!
  let isSeoLocked = false;
  try {
    const lockPath = path.join(repoRoot, "automation", "seo-lock.json");
    if (fs.existsSync(lockPath)) {
      const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
      isSeoLocked = (lock.lockedPages || []).some((lp) => lp.url === relUrl);
    }
  } catch {}

  let updatedTitle = existingPost.title;
  if (isUpgradingFromComingSoon && !isSeoLocked) {
    updatedTitle = article.title.replace(/\s*[—-]\s*Coming Soon$/i, "").trim();
    html = html.replace(/<div class="notice-box" data-coming-soon-banner="true">[\s\S]*?<\/div>\s*/i, "");
    html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(updatedTitle)} | BiharResult.Live</title>`);
    html = html.replace(/<h1>[\s\S]*?<\/h1>/i, `<h1>${escapeHtml(updatedTitle)}</h1>`);
    html = html.replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${escapeHtml(article.metaDescription)}">`);
    html = html.replace(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${escapeHtml(updatedTitle)}">`);
    html = html.replace(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${escapeHtml(article.metaDescription)}">`);
    html = html.replace(/<meta name="twitter:title" content="[^"]*">/i, `<meta name="twitter:title" content="${escapeHtml(updatedTitle)}">`);
    html = html.replace(/<meta name="twitter:description" content="[^"]*">/i, `<meta name="twitter:description" content="${escapeHtml(article.metaDescription)}">`);
    html = html.replace(/"headline"\s*:\s*"[^"]*"/g, `"headline":${JSON.stringify(updatedTitle)}`);

    if (/<!-- AUTO:INTRO:START -->[\s\S]*?<!-- AUTO:INTRO:END -->/i.test(html)) {
      html = html.replace(
        /<!-- AUTO:INTRO:START -->[\s\S]*?<!-- AUTO:INTRO:END -->/i,
        `<!-- AUTO:INTRO:START -->\n    <p>${escapeHtml(article.intro)}</p>\n    <!-- AUTO:INTRO:END -->`
      );
    }
    if (/<!-- AUTO:SECTIONS:START -->[\s\S]*?<!-- AUTO:SECTIONS:END -->/i.test(html)) {
      html = html.replace(
        /<!-- AUTO:SECTIONS:START -->[\s\S]*?<!-- AUTO:SECTIONS:END -->/i,
        `<!-- AUTO:SECTIONS:START -->\n    ${renderBodySections(article)}\n    <!-- AUTO:SECTIONS:END -->`
      );
    }
    changes.push(`Upgraded from COMING_SOON to ${newStage}`);
  } else if (isCorrection && /<!-- AUTO:SECTIONS:START -->[\s\S]*?<!-- AUTO:SECTIONS:END -->/i.test(html)) {
    // Refresh structured sections on official corrigendum while preserving update history below!
    html = html.replace(
      /<!-- AUTO:SECTIONS:START -->[\s\S]*?<!-- AUTO:SECTIONS:END -->/i,
      `<!-- AUTO:SECTIONS:START -->\n    ${renderBodySections(article)}\n    <!-- AUTO:SECTIONS:END -->`
    );
    changes.push("Applied official corrigendum/correction to structured details");
  }

  // 4. Insert or refresh top Latest Verified Update banner right under <h1>
  const bannerPrefix = isUpgradingFromComingSoon
    ? `Official Notification Released (${today})`
    : isCorrection
      ? `Official Corrigendum / Revised Update (${today})`
      : `${stageMeta.label} (${today})`;
  const updateBanner = `<div class="notice-box" data-auto-update="${today}" data-lifecycle-stage="${escapeHtml(newStage)}"><strong>${escapeHtml(bannerPrefix)}:</strong> ${escapeHtml(article.noticeBox || `Verified fresh update on ${verification.officialUrl}.`)}</div>`;
  if (/data-auto-update="[^"]*"/i.test(html)) {
    html = html.replace(/<div class="notice-box" data-auto-update="[^"]*"[^>]*>[\s\S]*?<\/div>/i, updateBanner);
  } else {
    html = html.replace(/(<\/h1>)/i, `$1\n    ${updateBanner}`);
  }
  changes.push(`Updated status banner to ${bannerPrefix}`);

  // 5. Append verified new links (Admit Card / Answer Key / Result / Official PDF / Apply Online)
  //    to the EXISTING Important Links table WITHOUT deleting earlier links!
  const newLinkCandidates = [];
  const vl = verification.verifiedLinks || {};
  if ((newStage === "RESULT_DECLARED" || newStage === "FINAL_MERIT_LIST") && (vl.resultUrl || verification.officialUrl)) {
    newLinkCandidates.push({
      label: newStage === "FINAL_MERIT_LIST" ? `Download Final Merit List (${today})` : `Check Official Result (${today})`,
      href: vl.resultUrl || verification.officialUrl,
      note: stageMeta.defaultBadge
    });
  }
  if (newStage === "ANSWER_KEY_RELEASED" && (vl.answerKeyUrl || verification.officialUrl)) {
    newLinkCandidates.push({
      label: `Download Official Answer Key (${today})`,
      href: vl.answerKeyUrl || verification.officialUrl,
      note: "Answer Key Out"
    });
  }
  if ((newStage === "ADMIT_CARD_RELEASED" || newStage === "EXAM_CITY_INTIMATION") && (vl.admitCardUrl || verification.officialUrl)) {
    newLinkCandidates.push({
      label: newStage === "EXAM_CITY_INTIMATION" ? `Check Exam City Slip (${today})` : `Download Admit Card (${today})`,
      href: vl.admitCardUrl || verification.officialUrl,
      note: stageMeta.defaultBadge
    });
  }
  if (vl.applyUrl) {
    newLinkCandidates.push({ label: "Apply Online / Official Form", href: vl.applyUrl, note: "Active Link" });
  }
  if (vl.notificationPdfUrl) {
    newLinkCandidates.push({
      label: isCorrection ? `Download Revised / Corrigendum PDF (${today})` : "Download Official Notification PDF",
      href: vl.notificationPdfUrl,
      note: isCorrection ? "Revised PDF" : "Official PDF"
    });
  }

  const rowsToInject = newLinkCandidates.filter((item) => item.href && !html.includes(`href="${escapeHtml(item.href)}"`));
  if (rowsToInject.length && /<table class="important-links-table">\s*<tbody>/i.test(html)) {
    const injectedHtml = renderImportantLinksRowsHtml(rowsToInject);
    html = html.replace(
      /(<table class="important-links-table">\s*<tbody>)/i,
      `$1\n${injectedHtml}`
    );
    changes.push(`Added ${rowsToInject.length} verified official link(s) to Important Links table`);
  }

  // 6. Append preserved chronological entry to Update History & Lifecycle Timeline (NEVER delete older stages!)
  const historySummary = isUpgradingFromComingSoon
    ? `Official notification released (${article.status || stageMeta.defaultStatus}). Official dates, eligibility, and verified links added.`
    : isCorrection
      ? `Official corrigendum / revised information verified (${candidate.title}). Earlier history preserved.`
      : `${stageMeta.label} verified (${candidate.title}).`;
  const historyLi = renderUpdateHistoryItem(today, stageMeta.label, historySummary, verification.officialUrl);

  if (/<ul class="update-history-list">/i.test(html)) {
    html = html.replace(/(<ul class="update-history-list">)/i, `$1\n${historyLi}`);
  } else if (/<section class="important-links-section"/i.test(html)) {
    const historyBlock = `<section class="update-history-section" data-update-history="true" aria-label="Update History">
      <h2>Update History &amp; Lifecycle Timeline</h2>
      <ul class="update-history-list">
${historyLi}
        <li><strong>${escapeHtml(existingPost.date || today)} — Initial Post:</strong> Original article published (${escapeHtml(existingPost.status || "Published")}).</li>
      </ul>
    </section>\n    `;
    html = html.replace(/(<section class="important-links-section")/i, `${historyBlock}$1`);
  }
  changes.push(`Recorded lifecycle history event (${previousStage} -> ${newStage})`);

  fs.writeFileSync(absPath, html, "utf8");

  // 7. Update js/posts-data.js strictly for this post's entry block (preserving ID and URL!)
  const postsDataPath = path.join(repoRoot, "js", "posts-data.js");
  let rawPostsData = fs.readFileSync(postsDataPath, "utf8");
  const escapedUrl = relUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const entryRegex = new RegExp(`(\\{[^{}]*"?url"?\\s*:\\s*"${escapedUrl}"[^{}]*\\})`, "s");

  const nextStatus = isCorrection
    ? `Revised / ${stageMeta.defaultStatus}`
    : article.status || stageMeta.defaultStatus;
  const nextBadge = isCorrection ? "Revised Notice" : article.badge || stageMeta.defaultBadge;

  // Add stage category tag so a Job post that now has Admit Card / Result also surfaces on those hubs!
  const existingCats = String(existingPost.category || "")
    .split(",")
    .map((c) => c.trim())
    .filter((c) => c && c.toLowerCase() !== "upcoming");
  if (newStage === "ADMIT_CARD_RELEASED" || newStage === "EXAM_CITY_INTIMATION") {
    if (!existingCats.includes("Admit Card")) existingCats.push("Admit Card");
  } else if (newStage === "ANSWER_KEY_RELEASED") {
    if (!existingCats.includes("Answer Key")) existingCats.push("Answer Key");
  } else if (newStage === "RESULT_DECLARED" || newStage === "FINAL_MERIT_LIST") {
    if (!existingCats.includes("Result")) existingCats.push("Result");
  }
  const mergedCategoryStr = [...new Set(existingCats)].join(",");

  rawPostsData = rawPostsData.replace(entryRegex, (block) => {
    let next = block.replace(/("?lastUpdated"?\s*:\s*)"[^"]*"/, `$1"${today}"`);
    next = next.replace(/("?status"?\s*:\s*)"[^"]*"/, `$1${JSON.stringify(nextStatus)}`);
    if (/("?badge"?\s*:\s*)"[^"]*"/.test(next)) {
      next = next.replace(/("?badge"?\s*:\s*)"[^"]*"/, `$1${JSON.stringify(nextBadge)}`);
    }
    if (isUpgradingFromComingSoon && /("?title"?\s*:\s*)"[^"]*"/.test(next)) {
      next = next.replace(/("?title"?\s*:\s*)"[^"]*"/, `$1${JSON.stringify(updatedTitle)}`);
    }
    if (mergedCategoryStr && /("?category"?\s*:\s*)"[^"]*"/.test(next)) {
      next = next.replace(/("?category"?\s*:\s*)"[^"]*"/, `$1${JSON.stringify(mergedCategoryStr)}`);
    }
    return next;
  });
  fs.writeFileSync(postsDataPath, rawPostsData, "utf8");

  // 8. Update <lastmod> in sitemap.xml for this exact existing URL
  const sitemapPath = path.join(repoRoot, "sitemap.xml");
  let rawSitemap = fs.readFileSync(sitemapPath, "utf8");
  const smRegex = new RegExp(
    `(<url>\\s*<loc>https:\\/\\/biharresult\\.live\\/${escapedUrl}<\\/loc>\\s*<lastmod>)[^<]+(<\\/lastmod>)`,
    "i"
  );
  if (smRegex.test(rawSitemap)) {
    rawSitemap = rawSitemap.replace(smRegex, `$1${today}$2`);
    fs.writeFileSync(sitemapPath, rawSitemap, "utf8");
  }

  const previousStatus = existingPost.status;
  existingPost.lastUpdated = today;
  existingPost.status = nextStatus;
  existingPost.badge = nextBadge;
  existingPost.title = updatedTitle;
  existingPost.category = mergedCategoryStr;

  // 9. Update structured database
  const actionType = isUpgradingFromComingSoon
    ? "COMING_SOON_UPGRADED"
    : isCorrection
      ? "CORRECTED"
      : "UPDATED";

  if (db) {
    const existingExam = options.existingExam || db.findExaminationByPostUrl(relUrl);
    const examRecord = db.upsertExamination({
      ...(existingExam || {}),
      authorityKey: verification.authority.key,
      department: verification.authority.name,
      examName: updatedTitle,
      advtNo: candidate.advtNo || existingExam?.advtNo || null,
      year: candidate.examYear || existingExam?.year || null,
      category: mergedCategoryStr,
      state: existingPost.state || verification.authority.state || "All India",
      lifecycleStage: newStage,
      status: nextStatus,
      isComingSoon: false,
      postUrl: relUrl,
      postId: existingPost.id,
      slug: path.basename(relUrl, ".html"),
      officialUrls: [verification.officialUrl, ...Object.values(verification.verifiedLinks || {})].filter(Boolean),
      officialReleaseAt: isUpgradingFromComingSoon ? today : existingExam?.officialReleaseAt || existingPost.date,
      lastSourceUrl: candidate.sourceUrl,
      stageNote: historySummary
    });

    const postsTbl = db.loadTable("posts");
    const prevPostRow = postsTbl.items[relUrl] || {};
    postsTbl.items[relUrl] = {
      ...prevPostRow,
      ...existingPost,
      examId: examRecord.examId,
      lifecycleStage: newStage,
      isComingSoon: false,
      updateCount: (prevPostRow.updateCount || 0) + 1,
      syncedAt: nowIso()
    };
    db.saveTable("posts");

    db.recordUpdateEvent({
      firstDetectedAt: candidate.detectedAt || nowIso(),
      lastCheckedAt: nowIso(),
      officialReleaseAt: candidate.publishedDate || today,
      examId: examRecord.examId,
      postUrl: relUrl,
      title: updatedTitle,
      sourceId: candidate.sourceId,
      sourceUrl: candidate.sourceUrl,
      officialUrl: verification.officialUrl,
      previousStatus,
      newStatus: nextStatus,
      previousStage,
      newStage,
      verificationStatus: verification.verificationStatus,
      action: actionType,
      changes,
      evidence: { verifiedLinks: verification.verifiedLinks, sourcePriority: verification.sourcePriority }
    });

    db.recordPublication({
      action: actionType,
      postUrl: relUrl,
      postId: existingPost.id,
      examId: examRecord.examId,
      previousStage,
      newStage,
      provider: options.provider || "deterministic-template"
    });
  }

  return {
    id: existingPost.id,
    relUrl,
    liveUrl: `https://biharresult.live/${relUrl}`,
    updatedExisting: true,
    action: actionType,
    previousStage,
    newStage,
    changes
  };
}

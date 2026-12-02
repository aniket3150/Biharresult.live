import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { REPO_ROOT, readJson, writeJson } from "./lib/utils.mjs";
import { blocksTextLength, extractPost, findJsonLdValue } from "./lib/app-feed-parse.mjs";

const SITE_ORIGIN = "https://biharresult.live";
const FEED_DIR = path.join(REPO_ROOT, "api", "app", "v1");
const POSTS_OUT_DIR = path.join(FEED_DIR, "posts");
const NOTIFIED_STATE_PATH = path.join(REPO_ROOT, "automation", "state", "app-notified.json");

export const APP_CATEGORIES = [
  { id: "latest-jobs", name: "Latest Jobs", topic: "latest_jobs", folder: "jobs" },
  { id: "latest-results", name: "Latest Results", topic: "latest_results", folder: "results" },
  { id: "admit-cards", name: "Admit Cards", topic: "admit_cards", folder: "admit-card" },
  { id: "bihar-board", name: "Bihar Board", topic: "bihar_board", folder: null },
  { id: "admissions", name: "Admissions", topic: "admissions", folder: "admission" },
  { id: "university", name: "University", topic: "university", folder: "university" },
  { id: "answer-keys", name: "Answer Keys", topic: "answer_keys", folder: "answer-key" },
  { id: "syllabus", name: "Syllabus", topic: "syllabus", folder: "syllabus" },
  { id: "scholarships", name: "Scholarships", topic: "scholarships", folder: "scholarships" },
  { id: "sarkari-yojana", name: "Sarkari Yojana", topic: "sarkari_yojana", folder: "sarkari-yojana" }
];

const FOLDER_TO_CATEGORY = new Map(
  APP_CATEGORIES.filter((c) => c.folder).map((c) => [c.folder, c.id])
);
const CATEGORY_BY_ID = new Map(APP_CATEGORIES.map((c) => [c.id, c]));

const MONTHS = {
  jan: "01", january: "01", feb: "02", february: "02", mar: "03", march: "03",
  apr: "04", april: "04", may: "05", jun: "06", june: "06", jul: "07", july: "07",
  aug: "08", august: "08", sep: "09", sept: "09", september: "09",
  oct: "10", october: "10", nov: "11", november: "11", dec: "12", december: "12"
};

function sha256(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

function loadPostsRegistry() {
  const file = path.join(REPO_ROOT, "js", "posts-data.js");
  const code = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  const data = sandbox.window.postsData;
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("js/posts-data.js did not export a non-empty postsData array");
  }
  return data;
}

function normalizeDate(raw, fallback = null) {
  const s = String(raw || "").trim();
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];
  const dmy = s.match(/\b(\d{1,2})\s+([a-zA-Z]+)\s+(\d{4})\b/);
  if (dmy) {
    const mm = MONTHS[dmy[2].toLowerCase()];
    if (mm) return `${dmy[3]}-${mm}-${dmy[1].padStart(2, "0")}`;
  }
  const slash = s.match(/\b(\d{2})[-/](\d{2})[-/](\d{4})\b/);
  if (slash) return `${slash[3]}-${slash[2]}-${slash[1]}`;
  return fallback;
}

function resolveCategories(post) {
  const categories = [];
  const add = (id) => {
    if (id && CATEGORY_BY_ID.has(id) && !categories.includes(id)) categories.push(id);
  };

  const relUrl = String(post.url || "").replace(/^\/+/, "");
  const folderMatch = relUrl.match(/^posts\/([^/]+)\//i);
  if (folderMatch) {
    add(FOLDER_TO_CATEGORY.get(folderMatch[1].toLowerCase()));
  }

  const rawTags = String(post.category || "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  for (const tag of rawTags) {
    if (tag === "latest jobs" || tag === "bihar jobs" || tag === "all india jobs" || tag === "bpsc" || tag === "bssc" || tag === "bihar police") {
      if (!categories.length) add("latest-jobs");
    } else if (tag === "result" || tag === "results" || tag === "latest results" || tag === "merit list") {
      add("latest-results");
    } else if (tag === "admit card" || tag === "admit cards" || tag === "hall ticket") {
      add("admit-cards");
    } else if (tag === "bihar board" || tag === "bseb" || tag === "ofss") {
      add("bihar-board");
    } else if (tag === "admission" || tag === "admissions" || tag === "entrance") {
      add("admissions");
    } else if (tag === "university") {
      add("university");
    } else if (tag === "answer key" || tag === "answer keys") {
      add("answer-keys");
    } else if (tag === "syllabus") {
      add("syllabus");
    } else if (tag === "scholarship" || tag === "scholarships") {
      add("scholarships");
    } else if (tag === "sarkari yojana" || tag === "sarkari yojna" || tag === "yojana" || tag === "government scheme") {
      add("sarkari-yojana");
    }
  }

  const org = String(post.organization || "").toLowerCase();
  const shortName = String(post.shortName || "").toLowerCase();
  if (org.includes("bihar school examination board") || shortName === "bseb") {
    add("bihar-board");
  }

  if (!categories.length) {
    const hay = `${relUrl} ${post.title || ""}`.toLowerCase();
    if (hay.includes("scholarship") || hay.includes("medhasoft")) add("scholarships");
    else if (hay.includes("yojana") || hay.includes("pm-kisan") || hay.includes("ayushman")) add("sarkari-yojana");
    else if (hay.includes("admit-card") || hay.includes("hall-ticket")) add("admit-cards");
    else if (hay.includes("result") || hay.includes("merit")) add("latest-results");
    else if (hay.includes("answer-key")) add("answer-keys");
    else if (hay.includes("syllabus")) add("syllabus");
    else if (hay.includes("admission")) add("admissions");
    else if (hay.includes("university") || hay.includes("ignou")) add("university");
    else add("latest-jobs");
  }

  return categories;
}

/** Accurately normalize State / Jurisdiction from title, org & registry. */
function resolveState(raw, title, org) {
  const hay = `${title} ${org} ${raw.shortName || ""}`.toLowerCase();
  if (/\b(upsssc|uppsc|upessc|upcisb|up tet|uptet|up special tet|up scholarship|uttar pradesh)\b/.test(hay)) return "Uttar Pradesh";
  if (/\b(mpesb|mppsc|madhya pradesh)\b/.test(hay)) return "Madhya Pradesh";
  if (/\b(uksssc|ukpsc|uttarakhand)\b/.test(hay)) return "Uttarakhand";
  if (/\b(rpsc|rsmssb|rajasthan|curaj)\b/.test(hay)) return "Rajasthan";
  if (/\b(jpsc|jssc|jharkhand)\b/.test(hay)) return "Jharkhand";
  if (/\b(hssc|hpsc|haryana)\b/.test(hay)) return "Haryana";
  if (/\b(pspcl|punjab)\b/.test(hay)) return "Punjab";
  if (/\b(dsssb|delhi)\b/.test(hay)) return "Delhi";
  if (/\b(mpsc|maharashtra)\b/.test(hay)) return "Maharashtra";
  if (/\b(wbpsc|west bengal)\b/.test(hay)) return "West Bengal";
  if (/\b(bpsc|bssc|bpssc|csbc|bseb|bceceb|dcece|btsc|ofss|bpbcc|bihar|patna university|lnmu|ppu|medhasoft|pms bihar|7 nishchay)\b/.test(hay)) return "Bihar";
  if (/\b(upsc|ssc|rrb|rrc|railway|ibps|sbi|rbi|nta|cbse|ctet|ignou|indian army|ssb|drdo|aiims|pm-kisan|pmjay|ayushman|vishwakarma|e-shram|pmay|nsp|central|all india)\b/.test(hay)) return "All India";
  return String(raw.state || "All India").trim() || "All India";
}

/** Accurately classify Sector for All-India browsing & filtering. */
function resolveSector(title, org, categories) {
  const hay = `${title} ${org}`.toLowerCase();
  if (/\b(railway|rrb|rrc|ecr|station master|alp|ntpc|apprentice)\b/.test(hay)) return "Railway";
  if (/\b(ssc|staff selection commission)\b/.test(hay)) return "SSC";
  if (/\b(upsc|union public service)\b/.test(hay)) return "UPSC";
  if (/\b(ibps|sbi|rbi|bank|cooperative bank|upcisb)\b/.test(hay)) return "Banking";
  if (/\b(army|agniveer|navy|air force|ssb|crpf|bsf|cisf|defence|nda|cds|drdo)\b/.test(hay)) return "Defence";
  if (/\b(police|constable|bpssc|csbc|daroga|havildar|subedar|asi|guard)\b/.test(hay)) return "Police";
  if (/\b(teacher|teaching|tet|ctet|stet|uptet|tre|deled|professor|aedo|education|upessc)\b/.test(hay)) return "Teaching";
  if (/\b(medical|nursing|paramedical|neet|aiims|health|doctor|tutor|resident|veterinary|pharmacist|anm|gnm)\b/.test(hay)) return "Medical & Nursing";
  if (/\b(engineer|polytechnic|dcece|jee|draughtsman|technical|iti|gate|je)\b/.test(hay)) return "Engineering";
  if (categories.includes("scholarships") || categories.includes("sarkari-yojana")) return "Welfare & Schemes";
  if (categories.includes("university") || /\b(university|ignou|cuet|cmat|niftee|aissee)\b/.test(hay)) return "University & Entrance";
  if (categories.includes("bihar-board") || /\b(cbse|bseb|board|matric|10th|12th)\b/.test(hay)) return "Board Exams";
  if (/\b(bpsc|bssc|upsssc|uppsc|mpesb|uksssc|rpsc|jpsc|vidhan sabha|state)\b/.test(hay)) return "State Govt";
  return "Central Govt";
}

/** Extract verified qualification strictly from actual article text (never invented). */
function resolveQualification(blocks, title) {
  let text = `${title} `;
  for (const b of blocks) {
    if (b.runs) text += b.runs.map((r) => r.text).join(" ") + " ";
    if (b.items) for (const it of b.items) text += it.map((r) => r.text).join(" ") + " ";
    if (b.rows) for (const row of b.rows) for (const c of row) text += c.runs.map((r) => r.text).join(" ") + " ";
  }
  const low = text.toLowerCase();
  if (/\b(mbbs|m\.d\.|m\.s\.|nursing|gnm|anm|paramedical|b\.pharm|d\.pharm|veterinary)\b/.test(low)) return "Medical / Nursing";
  if (/\b(b\.ed|d\.el\.ed|deled|ctet|stet|tet|b\.t\.c)\b/.test(low)) return "B.Ed / TET";
  if (/\b(b\.tech|b\.e\.|polytechnic|diploma|iti|draughtsman)\b/.test(low)) return "ITI / Diploma / Engg";
  if (/\b(post graduate|post-graduate|master(?:'s|s)?\s+degree|m\.sc|m\.a\.|mba|ph\.d|ll\.b|judicial)\b/.test(low)) return "Post Graduate / Law";
  if (/\b(bachelor|graduate|graduation|degree)\b/.test(low)) return "Graduate";
  if (/\b(12th|intermediate|10\+2|higher secondary)\b/.test(low)) return "12th Pass";
  if (/\b(10th|matric|high school)\b/.test(low)) return "10th Pass";
  return "Check Official Notice";
}

/** Extract verified application last date (ISO YYYY-MM-DD) ONLY when present in dates table. */
function extractApplicationDeadline(blocks) {
  for (const b of blocks) {
    if (b.type !== "table" || !Array.isArray(b.rows)) continue;
    for (const row of b.rows) {
      if (row.length < 2) continue;
      const label = row[0].runs.map((r) => r.text).join(" ").toLowerCase();
      if (/\b(last date|application deadline|closing date|apply last|end date)\b/.test(label) && !/fee|correction|exam/.test(label)) {
        const val = row[1].runs.map((r) => r.text).join(" ");
        const iso = normalizeDate(val, null);
        if (iso) return iso;
      }
    }
  }
  return null;
}

/**
 * Determine accurate lifecycle status — NEVER marks expected admit cards as released
 * or archived/expired recruitments as active!
 */
function resolveLifecycleStatus(raw, primaryCategory, deadlineIso, title) {
  const hay = `${raw.status || ""} ${raw.badge || ""} ${title}`.toLowerCase();
  const today = new Date().toISOString().slice(0, 10);

  if (/\b(archive|historical|concluded|closed|expired|cancelled)\b/.test(hay)) {
    return "ARCHIVED";
  }
  if (primaryCategory === "answer-keys") {
    return /\b(expected|soon|upcoming)\b/.test(hay) ? "UPCOMING" : "ANSWER_KEY_RELEASED";
  }
  if (primaryCategory === "latest-results") {
    if (/\b(date sheet|calendar|schedule)\b/.test(hay)) return "UPCOMING";
    return /\b(expected|soon|upcoming)\b/.test(hay) ? "UPCOMING" : "RESULT_DECLARED";
  }
  if (primaryCategory === "admit-cards") {
    if (/\b(expected|coming soon|soon|to be announced|upcoming)\b/.test(hay)) return "ADMIT_CARD_EXPECTED";
    if (/\b(exam date|city slip|schedule|fee payment)\b/.test(hay) && !/\b(admit card out|admit card released|download out)\b/.test(hay)) {
      return "UPCOMING";
    }
    return "ADMIT_CARD_RELEASED";
  }
  if (deadlineIso) {
    if (deadlineIso < today) return "CLOSED";
    const diffDays = (Date.parse(`${deadlineIso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000;
    if (diffDays <= 7) return "CLOSING_SOON";
    return "ACTIVE";
  }
  if (/\b(upcoming|expected|calendar|date sheet|starts |opens |coming soon)\b/.test(hay)) {
    return "UPCOMING";
  }
  return "ACTIVE";
}

/** Deduplicate outbound links cleanly and assign distinct action labels. */
function deduplicateLinks(links) {
  const byUrl = new Map();
  for (const l of links) {
    const norm = l.url.trim().replace(/\/+$/, "");
    if (!byUrl.has(norm)) {
      byUrl.set(norm, l);
    } else {
      // Prefer more specific type (apply/notification/download over official/other)
      const prev = byUrl.get(norm);
      const rank = { apply: 4, notification: 4, download: 3, official: 2, internal: 1, other: 0 };
      if ((rank[l.type] || 0) > (rank[prev.type] || 0)) {
        byUrl.set(norm, l);
      }
    }
  }
  return [...byUrl.values()];
}

function pickQuickActions(links) {
  const external = links.filter((l) => l.type !== "internal");
  const apply = external.find((l) => l.type === "apply") || null;
  const notification =
    external.find((l) => l.type === "notification" && /\.pdf(\?|#|$)/i.test(l.url)) ||
    external.find((l) => l.type === "notification" && l.url !== apply?.url) ||
    external.find((l) => l.type === "notification") ||
    null;
  const download = external.find((l) => l.type === "download" && l.url !== apply?.url && l.url !== notification?.url) || null;
  const official =
    external.find((l) => l.type === "official" && l.url !== apply?.url && l.url !== notification?.url) ||
    external.find((l) => l.type === "official") ||
    external[0] ||
    null;
  return {
    ...(apply ? { applyUrl: apply.url, applyLabel: apply.label } : {}),
    ...(notification ? { notificationUrl: notification.url, notificationLabel: notification.label } : {}),
    ...(download ? { downloadUrl: download.url, downloadLabel: download.label } : {}),
    ...(official ? { officialUrl: official.url, officialLabel: official.label } : {})
  };
}

function buildFeed() {
  const registry = loadPostsRegistry();
  const indexItems = [];
  const detailPayloads = new Map();
  const seenIds = new Set();
  const warnings = [];

  for (const raw of registry) {
    const id = String(raw.id ?? "").trim();
    const relUrl = String(raw.url || "").replace(/^\/+/, "");
    if (!id || !relUrl) {
      warnings.push(`Skipping malformed entry: ${JSON.stringify(raw).slice(0, 120)}`);
      continue;
    }
    if (seenIds.has(id)) {
      throw new Error(`Duplicate post id ${id} in js/posts-data.js`);
    }
    seenIds.add(id);

    const absPath = path.join(REPO_ROOT, relUrl);
    if (!fs.existsSync(absPath)) {
      warnings.push(`Skipping missing post HTML (unpublished/deleted): id=${id} url=${relUrl}`);
      continue;
    }

    const html = fs.readFileSync(absPath, "utf8");
    if (/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html)) {
      warnings.push(`Skipping noindex post: id=${id} url=${relUrl}`);
      continue;
    }
    if (/<meta[^>]+http-equiv=["']refresh["']/i.test(html)) {
      warnings.push(`Skipping redirect stub post: id=${id} url=${relUrl}`);
      continue;
    }

    const canonicalUrl = `${SITE_ORIGIN}/${relUrl}`;
    const extracted = extractPost(html, canonicalUrl);
    if (!extracted.blocks.length) {
      throw new Error(`Parsed 0 content blocks for post id=${id} (${relUrl})`);
    }

    const parsedLen = blocksTextLength(extracted.blocks);
    if (extracted.articleTextLength > 300 && parsedLen < extracted.articleTextLength * 0.45) {
      throw new Error(
        `Suspicious text loss for id=${id} (${relUrl}): parsed=${parsedLen} vs article=${extracted.articleTextLength}`
      );
    }

    const slug = path.basename(relUrl, ".html");
    const categories = resolveCategories(raw);
    const primaryCategory = categories[0];
    const jsonLdPub = normalizeDate(findJsonLdValue(extracted.jsonLd, "datePublished"));
    const jsonLdMod = normalizeDate(findJsonLdValue(extracted.jsonLd, "dateModified"));
    const publishedDate = normalizeDate(raw.date, jsonLdPub || "2026-01-01");
    const updatedDate = normalizeDate(raw.lastUpdated, jsonLdMod || publishedDate);

    const ogImg =
      extracted.ogImage && !extracted.ogImage.endsWith("/assets/og-banner.png")
        ? extracted.ogImage
        : null;

    const title = String(raw.title || extracted.title).trim();
    const organization = String(raw.organization || "").trim();
    const state = resolveState(raw, title, organization);
    const sector = resolveSector(title, organization, categories);
    const qualification = resolveQualification(extracted.blocks, title);
    const applicationDeadline = extractApplicationDeadline(extracted.blocks);
    const lifecycleStatus = resolveLifecycleStatus(raw, primaryCategory, applicationDeadline, title);

    const tags = String(raw.category || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const keywords = Array.isArray(raw.keywords)
      ? raw.keywords.map((k) => String(k).trim()).filter(Boolean)
      : [];

    const dedupedLinks = deduplicateLinks(extracted.links);
    const quickActions = pickQuickActions(dedupedLinks);

    // Mark priority strictly for genuinely urgent / active / newly released items (not closed/archived)
    const isTrulyImportant =
      Boolean(raw.priority) &&
      lifecycleStatus !== "ARCHIVED" &&
      lifecycleStatus !== "CLOSED" &&
      (lifecycleStatus === "CLOSING_SOON" || updatedDate >= "2026-11-28");

    const detailBody = {
      schemaVersion: 2,
      id,
      slug,
      title,
      articleTitle: extracted.title || title,
      summary: extracted.metaDescription || "",
      primaryCategory,
      categories,
      tags,
      status: String(raw.status || "").trim(),
      lifecycleStatus,
      badge: String(raw.badge || "").trim(),
      priority: isTrulyImportant,
      publishedDate,
      updatedDate,
      ...(applicationDeadline ? { applicationDeadline } : {}),
      organization,
      shortName: String(raw.shortName || "").trim(),
      state,
      sector,
      qualification,
      canonicalUrl,
      relativeUrl: relUrl,
      officialWebsite: String(raw.officialWebsite || quickActions.officialUrl || "").trim(),
      ...(ogImg ? { thumbnailUrl: ogImg } : {}),
      keywords,
      sections: extracted.sections,
      quickActions,
      links: dedupedLinks,
      blocks: extracted.blocks
    };

    const contentHash = sha256(JSON.stringify(detailBody)).slice(0, 16);
    detailBody.contentHash = contentHash;
    detailPayloads.set(id, detailBody);

    indexItems.push({
      id,
      slug,
      title,
      summary: detailBody.summary,
      primaryCategory,
      categories,
      status: detailBody.status,
      lifecycleStatus,
      badge: detailBody.badge,
      priority: isTrulyImportant,
      publishedDate,
      updatedDate,
      ...(applicationDeadline ? { applicationDeadline } : {}),
      organization,
      shortName: detailBody.shortName,
      state,
      sector,
      qualification,
      canonicalUrl,
      relativeUrl: relUrl,
      ...(ogImg ? { thumbnailUrl: ogImg } : {}),
      keywords,
      contentHash
    });
  }

  indexItems.sort((a, b) => {
    if (b.publishedDate !== a.publishedDate) return b.publishedDate.localeCompare(a.publishedDate);
    if (b.updatedDate !== a.updatedDate) return b.updatedDate.localeCompare(a.updatedDate);
    return Number(b.id) - Number(a.id);
  });

  const categoriesPayload = {
    schemaVersion: 2,
    categories: APP_CATEGORIES.map((c) => ({
      id: c.id,
      name: c.name,
      topic: c.topic,
      postCount: indexItems.filter((p) => p.categories.includes(c.id)).length
    }))
  };

  const indexPayload = {
    schemaVersion: 2,
    siteUrl: SITE_ORIGIN,
    postCount: indexItems.length,
    posts: indexItems
  };

  const indexJsonStable = JSON.stringify(indexPayload, null, 2) + "\n";
  const categoriesJsonStable = JSON.stringify(categoriesPayload, null, 2) + "\n";
  const indexHash = sha256(indexJsonStable).slice(0, 16);
  const categoriesHash = sha256(categoriesJsonStable).slice(0, 16);

  const prevManifest = readJson(path.join(FEED_DIR, "manifest.json"), null);
  const unchanged =
    prevManifest &&
    prevManifest.indexHash === indexHash &&
    prevManifest.categoriesHash === categoriesHash &&
    prevManifest.postCount === indexItems.length;

  const manifestPayload = {
    schemaVersion: 2,
    appMinVersionCode: 1,
    generatedAt: unchanged ? prevManifest.generatedAt : new Date().toISOString(),
    postCount: indexItems.length,
    indexHash,
    categoriesHash,
    endpoints: {
      index: "api/app/v1/index.json",
      categories: "api/app/v1/categories.json",
      postTemplate: "api/app/v1/posts/{id}.json"
    }
  };

  fs.mkdirSync(POSTS_OUT_DIR, { recursive: true });
  const activeFiles = new Set([...detailPayloads.keys()].map((id) => `${id}.json`));
  for (const entry of fs.readdirSync(POSTS_OUT_DIR)) {
    if (entry.endsWith(".json") && !activeFiles.has(entry)) {
      fs.unlinkSync(path.join(POSTS_OUT_DIR, entry));
    }
  }

  for (const [id, detail] of detailPayloads.entries()) {
    writeJson(path.join(POSTS_OUT_DIR, `${id}.json`), detail);
  }
  fs.writeFileSync(path.join(FEED_DIR, "categories.json"), categoriesJsonStable, "utf8");
  fs.writeFileSync(path.join(FEED_DIR, "index.json"), indexJsonStable, "utf8");
  writeJson(path.join(FEED_DIR, "manifest.json"), manifestPayload);

  const seedFlag = process.argv.includes("--seed-notified");
  if (seedFlag || !fs.existsSync(NOTIFIED_STATE_PATH)) {
    const existing = readJson(NOTIFIED_STATE_PATH, { schemaVersion: 1, notifiedIds: [], history: [] });
    const merged = [...new Set([...(existing.notifiedIds || []), ...indexItems.map((p) => p.id)])];
    writeJson(NOTIFIED_STATE_PATH, {
      schemaVersion: 1,
      seededAt: existing.seededAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      notifiedIds: merged,
      history: existing.history || []
    });
  }

  const statesCount = {};
  const sectorsCount = {};
  const statusesCount = {};
  for (const p of indexItems) {
    statesCount[p.state] = (statesCount[p.state] || 0) + 1;
    sectorsCount[p.sector] = (sectorsCount[p.sector] || 0) + 1;
    statusesCount[p.lifecycleStatus] = (statusesCount[p.lifecycleStatus] || 0) + 1;
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        postCount: indexItems.length,
        indexHash,
        unchanged,
        states: statesCount,
        sectors: sectorsCount,
        statuses: statusesCount,
        warnings
      },
      null,
      2
    )
  );
}

buildFeed();

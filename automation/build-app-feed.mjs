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
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  return fallback;
}

/**
 * Derive one or more of the 8 official app categories from folder + registry tags.
 * Primary category comes from folder when under posts/<folder>/, else inferred from tags.
 * Bihar Board is added whenever tags/org/title clearly indicate BSEB / Bihar Board.
 */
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
    // Fallback based on URL/title if root-level post had unusual tag
    const hay = `${relUrl} ${post.title || ""}`.toLowerCase();
    if (hay.includes("admit-card") || hay.includes("hall-ticket")) add("admit-cards");
    else if (hay.includes("result") || hay.includes("merit")) add("latest-results");
    else if (hay.includes("answer-key")) add("answer-keys");
    else if (hay.includes("syllabus")) add("syllabus");
    else if (hay.includes("admission")) add("admissions");
    else if (hay.includes("university") || hay.includes("ignou")) add("university");
    else add("latest-jobs");
  }

  return categories;
}

function pickQuickActions(links) {
  const external = links.filter((l) => l.type !== "internal");
  const apply = external.find((l) => l.type === "apply") || null;
  const notification =
    external.find((l) => l.type === "notification" && /\.pdf(\?|#|$)/i.test(l.url)) ||
    external.find((l) => l.type === "notification") ||
    null;
  const download = external.find((l) => l.type === "download") || null;
  const official = external.find((l) => l.type === "official") || external[0] || null;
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
    // Sanity check: ensure we didn't drop the body text (title + boilerplate accounts for small delta)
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

    // Optional thumbnail: only emit a custom thumbnail if it isn't the generic site OG banner.
    const ogImg = extracted.ogImage && !extracted.ogImage.endsWith("/assets/og-banner.png")
      ? extracted.ogImage
      : null;

    const tags = String(raw.category || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const keywords = Array.isArray(raw.keywords)
      ? raw.keywords.map((k) => String(k).trim()).filter(Boolean)
      : [];

    const quickActions = pickQuickActions(extracted.links);

    const detailBody = {
      schemaVersion: 1,
      id,
      slug,
      title: String(raw.title || extracted.title).trim(),
      articleTitle: extracted.title || String(raw.title || "").trim(),
      summary: extracted.metaDescription || "",
      primaryCategory,
      categories,
      tags,
      status: String(raw.status || "").trim(),
      badge: String(raw.badge || "").trim(),
      priority: Boolean(raw.priority),
      publishedDate,
      updatedDate,
      organization: String(raw.organization || "").trim(),
      shortName: String(raw.shortName || "").trim(),
      state: String(raw.state || "Bihar").trim(),
      canonicalUrl,
      relativeUrl: relUrl,
      officialWebsite: String(raw.officialWebsite || quickActions.officialUrl || "").trim(),
      ...(ogImg ? { thumbnailUrl: ogImg } : {}),
      keywords,
      sections: extracted.sections,
      quickActions,
      links: extracted.links,
      blocks: extracted.blocks
    };

    const contentHash = sha256(JSON.stringify(detailBody)).slice(0, 16);
    detailBody.contentHash = contentHash;
    detailPayloads.set(id, detailBody);

    indexItems.push({
      id,
      slug,
      title: detailBody.title,
      summary: detailBody.summary,
      primaryCategory,
      categories,
      status: detailBody.status,
      badge: detailBody.badge,
      priority: detailBody.priority,
      publishedDate,
      updatedDate,
      organization: detailBody.organization,
      shortName: detailBody.shortName,
      state: detailBody.state,
      canonicalUrl,
      relativeUrl: relUrl,
      ...(ogImg ? { thumbnailUrl: ogImg } : {}),
      keywords,
      contentHash
    });
  }

  // Sort strictly descending by publication date, tie-break by updatedDate then numeric id desc
  indexItems.sort((a, b) => {
    if (b.publishedDate !== a.publishedDate) return b.publishedDate.localeCompare(a.publishedDate);
    if (b.updatedDate !== a.updatedDate) return b.updatedDate.localeCompare(a.updatedDate);
    return Number(b.id) - Number(a.id);
  });

  const categoriesPayload = {
    schemaVersion: 1,
    categories: APP_CATEGORIES.map((c) => ({
      id: c.id,
      name: c.name,
      topic: c.topic,
      postCount: indexItems.filter((p) => p.categories.includes(c.id)).length
    }))
  };

  const indexPayload = {
    schemaVersion: 1,
    siteUrl: SITE_ORIGIN,
    postCount: indexItems.length,
    posts: indexItems
  };

  const indexJsonStable = JSON.stringify(indexPayload, null, 2) + "\n";
  const categoriesJsonStable = JSON.stringify(categoriesPayload, null, 2) + "\n";
  const indexHash = sha256(indexJsonStable).slice(0, 16);
  const categoriesHash = sha256(categoriesJsonStable).slice(0, 16);

  // Preserve generatedAt if nothing changed to avoid noisy commits
  const prevManifest = readJson(path.join(FEED_DIR, "manifest.json"), null);
  const unchanged =
    prevManifest &&
    prevManifest.indexHash === indexHash &&
    prevManifest.categoriesHash === categoriesHash &&
    prevManifest.postCount === indexItems.length;

  const manifestPayload = {
    schemaVersion: 1,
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

  // Write files
  fs.mkdirSync(POSTS_OUT_DIR, { recursive: true });

  // Remove stale post JSON files for deleted/unpublished posts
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

  // Seed notification ledger on first run so existing historical posts never trigger push alerts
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

  const summary = {
    ok: true,
    postCount: indexItems.length,
    indexHash,
    unchanged,
    categories: categoriesPayload.categories.map((c) => `${c.name}:${c.postCount}`),
    warnings
  };
  console.log(JSON.stringify(summary, null, 2));
}

buildFeed();

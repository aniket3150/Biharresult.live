import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { REPO_ROOT, safeFetch, normalizeUrl, isOfficialDomain, titleTokenSimilarity } from "./utils.mjs";

export function loadExistingPostsData() {
  const file = path.join(REPO_ROOT, "js", "posts-data.js");
  const code = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return Array.isArray(sandbox.window.postsData) ? sandbox.window.postsData : [];
}

const DISTINCT_EXAM_CODES = [
  "cgl", "chsl", "mts", "cpo", "je", "gd", "stenographer",
  "nda", "cds", "cse", "capf", "ies", "cms",
  "alp", "ntpc", "rpf", "group-d", "apprentice",
  "neet", "jee", "cuet", "ctet", "stet", "uptet", "deled", "polytechnic", "paramedical",
  "aedo", "tre", "havildar", "constable", "daroga", "asi", "ldc", "udc", "anm", "gnm", "ro", "aro", "pet", "lekhpal"
];

const GENERIC_TITLE_WORDS = new Set([
  "admit", "card", "result", "results", "online", "form", "recruitment", "vacancy",
  "vacancies", "download", "link", "guide", "exam", "examination", "date", "dates",
  "tier", "city", "slip", "status", "official", "notice", "notification", "update",
  "latest", "out", "check", "apply", "portal", "pdf", "list", "merit", "final",
  "2024", "2025", "2026", "2027", "posts", "post", "india", "bihar"
]);

function extractExamCodes(text) {
  const tokens = String(text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/);
  return new Set(tokens.filter((t) => DISTINCT_EXAM_CODES.includes(t)));
}

function coreTitleSimilarity(a, b) {
  const norm = (s) =>
    new Set(
      String(s || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 1 && !GENERIC_TITLE_WORDS.has(w))
    );
  const setA = norm(a);
  const setB = norm(b);
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
  return inter / Math.max(setA.size, setB.size);
}

function findMatchingExistingPost(candidate, existingPosts) {
  const candCodes = extractExamCodes(candidate.title);
  const candTitleLower = String(candidate.title || "").toLowerCase();

  for (const p of existingPosts) {
    const existingSlug = path.basename(String(p.url || ""), ".html").toLowerCase();
    if (existingSlug === candidate.slug) {
      return { post: p, matchReason: `existing-post-slug:${existingSlug}` };
    }

    // Never merge two posts that carry different distinctive exam codes (e.g. SSC CHSL vs SSC CGL)
    const postCodes = extractExamCodes(p.title);
    if (candCodes.size > 0 && postCodes.size > 0) {
      const hasSharedCode = [...candCodes].some((c) => postCodes.has(c));
      if (!hasSharedCode) continue;
    }

    if (candidate.advtNo) {
      const orgShort = String(p.shortName || "").toLowerCase();
      const orgMatches = !orgShort || candTitleLower.includes(orgShort);
      const hay = `${p.title || ""} ${(p.keywords || []).join(" ")}`.toUpperCase();
      if (orgMatches && hay.includes(candidate.advtNo.toUpperCase())) {
        return { post: p, matchReason: `existing-post-advt:${candidate.advtNo}` };
      }
    }

    if (coreTitleSimilarity(candidate.title, p.title) >= 0.72 && titleTokenSimilarity(candidate.title, p.title) >= 0.65) {
      return { post: p, matchReason: `similar-to-existing:${p.title}` };
    }
  }
  return null;
}

/**
 * Duplicate prevention + Update-in-place classifier.
 * Returns:
 *   - { action: "NEW" }
 *   - { action: "UPDATE_EXISTING", existingPost, reason }
 *   - { action: "SKIP_DUPLICATE", reason }
 */
export function classifyCandidate(candidate, state, existingPosts) {
  const normUrl = normalizeUrl(candidate.sourceUrl);
  const modDate = String(candidate.modifiedDate || candidate.publishedDate || "").slice(0, 10);

  const matched = findMatchingExistingPost(candidate, existingPosts);
  if (matched) {
    const existing = matched.post;
    const existingLastUpdated = String(existing.lastUpdated || existing.date || "").slice(0, 10);
    const hasNewerDate = modDate && existingLastUpdated && modDate > existingLastUpdated;
    const hasRichFacts = Boolean(
      candidate.extractedFacts &&
        (candidate.extractedFacts.importantDates?.length ||
          candidate.extractedFacts.officialLinks?.applyUrl ||
          candidate.extractedFacts.officialLinks?.notificationPdfUrl)
    );

    if (hasNewerDate && hasRichFacts) {
      return {
        action: "UPDATE_EXISTING",
        existingPost: existing,
        reason: `newer-verified-update(${modDate} > ${existingLastUpdated}) for ${matched.matchReason}`
      };
    }
    return { action: "SKIP_DUPLICATE", reason: matched.matchReason };
  }

  if (state.processedUrls.includes(normUrl)) {
    return { action: "SKIP_DUPLICATE", reason: "source-url-already-processed" };
  }
  if (state.processedSlugs.includes(candidate.slug)) {
    return { action: "SKIP_DUPLICATE", reason: "slug-already-processed" };
  }
  if (candidate.advtNo && state.processedAdvtNos.includes(candidate.advtNo)) {
    return { action: "SKIP_DUPLICATE", reason: `advt-no-${candidate.advtNo}-already-processed` };
  }

  return { action: "NEW" };
}

/** Backward-compatible wrapper. */
export function isDuplicateCandidate(candidate, state, existingPosts) {
  const res = classifyCandidate(candidate, state, existingPosts);
  return { duplicate: res.action === "SKIP_DUPLICATE", reason: res.reason || null, ...res };
}

export function matchAuthority(candidate, config) {
  const titleHay = String(candidate.title || "");
  const fullHay = `${titleHay} ${candidate.excerpt || ""} ${candidate.officialUrlHint || ""}`;
  const matchesKw = (text, kw) => {
    const escaped = String(kw).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!escaped) return false;
    return new RegExp(`\\b${escaped}\\b`, "i").test(text);
  };
  // Pass 1: Match strictly against the post title first (most accurate)
  for (const auth of config.authorityDirectory) {
    if (auth.keywords.some((kw) => matchesKw(titleHay, kw))) {
      return auth;
    }
  }
  // Pass 2: Fallback to full text (excerpt + officialUrlHint)
  for (const auth of config.authorityDirectory) {
    if (auth.keywords.some((kw) => matchesKw(fullHay, kw))) {
      return auth;
    }
  }
  return null;
}

async function checkUrlReachable(url) {
  let httpStatus = 0;
  try {
    const res = await safeFetch(url, { method: "HEAD" }, 1, 10000);
    httpStatus = res.status;
    if (httpStatus === 405 || httpStatus === 403) {
      const resGet = await safeFetch(url, { method: "GET" }, 1, 10000);
      httpStatus = resGet.status;
    }
  } catch (err) {
    return { reachable: false, httpStatus: 0, error: err.message };
  }
  return { reachable: httpStatus >= 200 && httpStatus < 400, httpStatus };
}

function sanitizeOfficialUrl(raw) {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    // Strip ephemeral OIDC/SSO session tokens (e.g., upsconline.nic.in/candidate/realms/.../auth?state=...)
    if (/openid-connect\/auth|saml|oauth2\/authorize/i.test(u.pathname) || u.searchParams.has("state")) {
      return `${u.origin}/`;
    }
    return raw;
  } catch {
    return raw;
  }
}

export async function verifyCandidate(candidate, config) {
  const authority = matchAuthority(candidate, config);
  const extractedLinks = candidate.extractedFacts?.officialLinks || {};
  const reasons = [];

  // Collect candidate official links in priority order (sanitizing ephemeral OIDC session URLs)
  const rawLinks = {
    applyUrl: sanitizeOfficialUrl(extractedLinks.applyUrl),
    notificationPdfUrl: sanitizeOfficialUrl(extractedLinks.notificationPdfUrl),
    admitCardUrl: sanitizeOfficialUrl(extractedLinks.admitCardUrl),
    resultUrl: sanitizeOfficialUrl(extractedLinks.resultUrl),
    answerKeyUrl: sanitizeOfficialUrl(extractedLinks.answerKeyUrl),
    officialWebsiteUrl: sanitizeOfficialUrl(extractedLinks.officialWebsiteUrl) || (authority ? authority.url : null)
  };

  // Validate every extracted link against officialDomainAllowlist
  const verifiedLinks = {};
  let primaryOfficialUrl = null;
  let primaryHttpStatus = 0;

  for (const [key, url] of Object.entries(rawLinks)) {
    if (!url) continue;
    if (!isOfficialDomain(url, config.officialDomainAllowlist)) {
      continue;
    }
    const check = await checkUrlReachable(url);
    if (check.reachable) {
      verifiedLinks[key] = url;
      if (!primaryOfficialUrl) {
        primaryOfficialUrl = url;
        primaryHttpStatus = check.httpStatus;
      }
    }
  }

  // Fallback to candidate.officialUrlHint or matched authority URL
  if (!primaryOfficialUrl) {
    const fallbackUrl = sanitizeOfficialUrl(candidate.officialUrlHint) || (authority ? authority.url : null);
    if (!authority && !fallbackUrl) {
      reasons.push("No official Indian examination authority matched");
      return {
        verified: false,
        verificationStatus: "UNVERIFIED",
        authority: null,
        officialUrl: null,
        verifiedLinks: {},
        verifiedAt: new Date().toISOString(),
        reasons
      };
    }
    if (!fallbackUrl || !isOfficialDomain(fallbackUrl, config.officialDomainAllowlist)) {
      reasons.push(`Official URL domain not on allowlist: ${fallbackUrl || "none"}`);
      return {
        verified: false,
        verificationStatus: "UNVERIFIED",
        authority,
        officialUrl: fallbackUrl,
        verifiedLinks: {},
        verifiedAt: new Date().toISOString(),
        reasons
      };
    }
    const check = await checkUrlReachable(fallbackUrl);
    primaryHttpStatus = check.httpStatus;
    if (!check.reachable) {
      reasons.push(check.error ? `Official portal unreachable (${check.error})` : `Official portal returned HTTP ${check.httpStatus}`);
      return {
        verified: false,
        verificationStatus: "UNVERIFIED",
        authority,
        officialUrl: fallbackUrl,
        verifiedLinks: {},
        verifiedAt: new Date().toISOString(),
        reasons
      };
    }
    primaryOfficialUrl = fallbackUrl;
    verifiedLinks.officialWebsiteUrl = fallbackUrl;
  }

  if (!authority) {
    // Allowlisted official domain was reachable, but require authority match for secondary discovery sources
    if (candidate.sourceId === "sarkariresult-wp-api" || candidate.sourceId === "biharhelp-wp-api") {
      reasons.push("Discovered via secondary source without recognized authority directory match (routed for human review)");
      return {
        verified: false,
        verificationStatus: "UNVERIFIED",
        authority: null,
        officialUrl: primaryOfficialUrl,
        verifiedLinks,
        verifiedAt: new Date().toISOString(),
        reasons
      };
    }
  }

  return {
    verified: true,
    verificationStatus: "VERIFIED",
    httpStatus: primaryHttpStatus,
    authority: authority || { key: "OFFICIAL", name: "Official Authority", state: "All India", url: primaryOfficialUrl },
    officialUrl: primaryOfficialUrl,
    verifiedLinks,
    verifiedAt: new Date().toISOString(),
    reasons
  };
}

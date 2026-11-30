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

export function isDuplicateCandidate(candidate, state, existingPosts) {
  const normUrl = normalizeUrl(candidate.sourceUrl);
  if (state.processedUrls.includes(normUrl)) return { duplicate: true, reason: "source-url-already-processed" };
  if (state.processedSlugs.includes(candidate.slug)) return { duplicate: true, reason: "slug-already-processed" };
  if (candidate.advtNo && state.processedAdvtNos.includes(candidate.advtNo)) {
    return { duplicate: true, reason: `advt-no-${candidate.advtNo}-already-processed` };
  }

  for (const p of existingPosts) {
    const existingSlug = path.basename(String(p.url || ""), ".html").toLowerCase();
    if (existingSlug === candidate.slug) return { duplicate: true, reason: `existing-post-slug:${existingSlug}` };
    if (titleTokenSimilarity(candidate.title, p.title) >= 0.72) {
      return { duplicate: true, reason: `similar-to-existing:${p.title}` };
    }
  }
  return { duplicate: false };
}

export function matchAuthority(candidate, config) {
  const hay = `${candidate.title} ${candidate.excerpt || ""}`.toLowerCase();
  for (const auth of config.authorityDirectory) {
    if (auth.keywords.some((kw) => hay.includes(kw))) {
      return auth;
    }
  }
  return null;
}

export async function verifyCandidate(candidate, config) {
  const authority = matchAuthority(candidate, config);
  const officialUrl = candidate.officialUrlHint || (authority ? authority.url : null);
  const reasons = [];

  if (!authority && !officialUrl) {
    reasons.push("No official Indian examination authority matched");
    return { verified: false, authority: null, officialUrl: null, verifiedAt: new Date().toISOString(), reasons };
  }

  if (!isOfficialDomain(officialUrl, config.officialDomainAllowlist)) {
    reasons.push(`Official URL domain not on allowlist: ${officialUrl}`);
    return { verified: false, authority, officialUrl, verifiedAt: new Date().toISOString(), reasons };
  }

  let httpStatus = 0;
  try {
    const res = await safeFetch(officialUrl, { method: "HEAD" }, 1, 12000);
    httpStatus = res.status;
    if (httpStatus === 405 || httpStatus === 403) {
      const resGet = await safeFetch(officialUrl, { method: "GET" }, 1, 12000);
      httpStatus = resGet.status;
    }
  } catch (err) {
    reasons.push(`Official portal unreachable (${err.message})`);
  }

  const reachable = httpStatus >= 200 && httpStatus < 400;
  if (!reachable && reasons.length === 0) {
    reasons.push(`Official portal returned HTTP ${httpStatus}`);
  }

  return {
    verified: reachable,
    httpStatus,
    authority: authority || { key: "OFFICIAL", name: "Official Authority", state: "All India", url: officialUrl },
    officialUrl,
    verifiedAt: new Date().toISOString(),
    reasons
  };
}

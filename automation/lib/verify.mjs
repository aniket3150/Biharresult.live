import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { getRepoRoot, safeFetch, isOfficialDomain } from "./utils.mjs";
import { classifyCandidate, collapseMultiSourceCandidates, findBestExistingMatch } from "./dedupe.mjs";
import { evaluateComingSoonCredibility, inferLifecycleStage } from "./lifecycle.mjs";

export { classifyCandidate, collapseMultiSourceCandidates, findBestExistingMatch };

export function loadExistingPostsData(repoRootOverride) {
  const file = path.join(getRepoRoot(repoRootOverride), "js", "posts-data.js");
  const code = fs.readFileSync(file, "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return Array.isArray(sandbox.window.postsData) ? sandbox.window.postsData : [];
}

/** Backward-compatible wrapper. */
export function isDuplicateCandidate(candidate, state, existingPosts, db = null) {
  const res = classifyCandidate(candidate, state, existingPosts, db);
  return { duplicate: res.action === "SKIP_DUPLICATE", reason: res.reason || null, ...res };
}

export function matchAuthority(candidate, config) {
  if (candidate.authorityHint) {
    const direct = (config.authorityDirectory || []).find(
      (a) => a.key.toLowerCase() === String(candidate.authorityHint).toLowerCase()
    );
    if (direct) return direct;
  }

  const titleHay = String(candidate.title || "");
  const fullHay = `${titleHay} ${candidate.excerpt || ""} ${candidate.officialUrlHint || ""}`;
  const matchesKw = (text, kw) => {
    const escaped = String(kw).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (!escaped) return false;
    return new RegExp(`\\b${escaped}\\b`, "i").test(text);
  };

  for (const auth of config.authorityDirectory || []) {
    if (auth.keywords.some((kw) => matchesKw(titleHay, kw))) {
      return auth;
    }
  }
  for (const auth of config.authorityDirectory || []) {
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
    if (httpStatus === 405 || httpStatus === 403 || httpStatus === 400) {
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
    const hasSecretOrPresigned =
      u.searchParams.has("AWSAccessKeyId") ||
      u.searchParams.has("X-Amz-Credential") ||
      u.searchParams.has("X-Amz-Signature") ||
      u.searchParams.has("Signature") ||
      /(AIza[0-9A-Za-z\-_]{35}|sk-[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{36}|AKIA[0-9A-Z]{16})/.test(raw);
    if (
      hasSecretOrPresigned ||
      /openid-connect\/auth|saml|oauth2\/authorize/i.test(u.pathname) ||
      u.searchParams.has("state")
    ) {
      return `${u.origin}/`;
    }
    return raw;
  } catch {
    return raw;
  }
}

/**
 * Official Source Verification Gate (Sections 3, 4, 15, 16):
 * - Enforces source priority:
 *     1: Official government website
 *     2: Official notification/PDF
 *     3: Official department announcement
 *     4: Secondary discovery ONLY (never independently establishes an official result/vacancy claim)
 * - Evaluates Coming Soon credibility separately with strict anti-rumour guards.
 * - Flags multi-source conflicts while prioritizing verified official sources.
 */
export async function verifyCandidate(candidate, config, db = null) {
  const authority = matchAuthority(candidate, config);
  const extractedLinks = candidate.extractedFacts?.officialLinks || {};
  const reasons = [];
  const conflicts = [...(candidate.sourceConflicts || [])];
  const stage = candidate.lifecycleStage || inferLifecycleStage(candidate, candidate.extractedFacts);
  const sourcePriority = Number(candidate.sourcePriority || (candidate.reliability === "primary-official" ? 1 : 4));

  const rawLinks = {
    resultUrl: sanitizeOfficialUrl(extractedLinks.resultUrl),
    admitCardUrl: sanitizeOfficialUrl(extractedLinks.admitCardUrl),
    answerKeyUrl: sanitizeOfficialUrl(extractedLinks.answerKeyUrl),
    applyUrl: sanitizeOfficialUrl(extractedLinks.applyUrl),
    notificationPdfUrl: sanitizeOfficialUrl(extractedLinks.notificationPdfUrl),
    officialWebsiteUrl: sanitizeOfficialUrl(extractedLinks.officialWebsiteUrl) || (authority ? authority.url : null)
  };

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

  // Fallback to candidate.officialUrlHint or authority official portal
  if (!primaryOfficialUrl) {
    const fallbackUrl = sanitizeOfficialUrl(candidate.officialUrlHint) || (authority ? authority.url : null);
    if (fallbackUrl && isOfficialDomain(fallbackUrl, config.officialDomainAllowlist)) {
      const check = await checkUrlReachable(fallbackUrl);
      primaryHttpStatus = check.httpStatus;
      if (check.reachable) {
        primaryOfficialUrl = fallbackUrl;
        verifiedLinks.officialWebsiteUrl = fallbackUrl;
      } else {
        reasons.push(check.error ? `Official portal unreachable (${check.error})` : `Official portal returned HTTP ${check.httpStatus}`);
      }
    } else if (!authority) {
      reasons.push("No official Indian examination authority matched");
    } else {
      reasons.push(`Official URL domain not on allowlist: ${fallbackUrl || "none"}`);
    }
  }

  const officialPortalReachable = Boolean(primaryOfficialUrl);
  const hasSpecificOfficialProof = Boolean(
    sourcePriority <= 3 ||
      verifiedLinks.notificationPdfUrl ||
      verifiedLinks.applyUrl ||
      verifiedLinks.admitCardUrl ||
      verifiedLinks.resultUrl ||
      verifiedLinks.answerKeyUrl ||
      (candidate.officialUrlHint && isOfficialDomain(candidate.officialUrlHint, config.officialDomainAllowlist))
  );

  // Strict Rule #11: Never mark an examination as having a result without official confirmation
  if ((stage === "RESULT_DECLARED" || stage === "FINAL_MERIT_LIST") && sourcePriority === 4 && !verifiedLinks.resultUrl && !verifiedLinks.notificationPdfUrl) {
    reasons.push("Result claim from secondary source lacks verified official result URL or official PDF");
  }

  // Handle Coming Soon candidates with dedicated credibility evaluation
  if (stage === "COMING_SOON") {
    const csEval = evaluateComingSoonCredibility(candidate, {
      verified: officialPortalReachable && hasSpecificOfficialProof,
      authority,
      officialUrl: primaryOfficialUrl,
      officialPortalReachable
    });

    const result = {
      verified: csEval.eligible,
      isComingSoon: true,
      comingSoonStatusLabel: csEval.statusLabel,
      comingSoonDetailedStatus: csEval.detailedStatus,
      verificationStatus: csEval.eligible ? "COMING_SOON_VERIFIED" : "UNVERIFIED",
      sourcePriority,
      httpStatus: primaryHttpStatus,
      officialPortalReachable,
      authority: authority || (primaryOfficialUrl ? { key: "OFFICIAL", name: "Official Authority", state: "All India", url: primaryOfficialUrl } : null),
      officialUrl: primaryOfficialUrl,
      verifiedLinks,
      conflicts,
      verifiedAt: new Date().toISOString(),
      reasons: csEval.eligible ? [] : [...reasons, csEval.reason]
    };

    if (db) {
      db.recordVerification({
        candidateTitle: candidate.title,
        sourceId: candidate.sourceId,
        sourceUrl: candidate.sourceUrl,
        officialUrl: primaryOfficialUrl,
        authorityKey: result.authority?.key || null,
        verificationStatus: result.verificationStatus,
        sourcePriority,
        httpStatus: primaryHttpStatus,
        conflicts,
        reasons: result.reasons
      });
    }
    return result;
  }

  // Standard official update verification gate
  if (!primaryOfficialUrl) {
    const fail = {
      verified: false,
      isComingSoon: false,
      verificationStatus: "UNVERIFIED",
      sourcePriority,
      httpStatus: primaryHttpStatus,
      officialPortalReachable: false,
      authority,
      officialUrl: null,
      verifiedLinks: {},
      conflicts,
      verifiedAt: new Date().toISOString(),
      reasons: reasons.length ? reasons : ["Official source unreachable or not allowlisted"]
    };
    if (db) {
      db.recordVerification({
        candidateTitle: candidate.title,
        sourceId: candidate.sourceId,
        sourceUrl: candidate.sourceUrl,
        officialUrl: null,
        authorityKey: authority?.key || null,
        verificationStatus: "UNVERIFIED",
        sourcePriority,
        httpStatus: primaryHttpStatus,
        conflicts,
        reasons: fail.reasons
      });
    }
    return fail;
  }

  // Secondary discovery sources require BOTH recognized authority match AND official domain proof
  if (sourcePriority === 4 && (!authority || !hasSpecificOfficialProof || reasons.length > 0)) {
    if (!authority) {
      reasons.push("Discovered via secondary source without recognized authority directory match (routed for human review)");
    } else if (!hasSpecificOfficialProof) {
      reasons.push("Secondary discovery item lacks verified official notification/portal deep link");
    }
    const fail = {
      verified: false,
      isComingSoon: false,
      verificationStatus: conflicts.length ? "CONFLICT_REVIEW" : "UNVERIFIED",
      sourcePriority,
      httpStatus: primaryHttpStatus,
      officialPortalReachable,
      authority,
      officialUrl: primaryOfficialUrl,
      verifiedLinks,
      conflicts,
      verifiedAt: new Date().toISOString(),
      reasons
    };
    if (db) {
      db.recordVerification({
        candidateTitle: candidate.title,
        sourceId: candidate.sourceId,
        sourceUrl: candidate.sourceUrl,
        officialUrl: primaryOfficialUrl,
        authorityKey: authority?.key || null,
        verificationStatus: fail.verificationStatus,
        sourcePriority,
        httpStatus: primaryHttpStatus,
        conflicts,
        reasons
      });
    }
    return fail;
  }

  // Flag multi-source conflict into review if official primary source did NOT confirm the disputed field
  if (conflicts.length > 0 && sourcePriority === 4) {
    reasons.push(`Conflicting data reported across sources: ${conflicts.map((c) => `${c.field}(${c.primaryValue} vs ${c.conflictingValue})`).join("; ")}`);
  }

  const verified = reasons.length === 0;
  const result = {
    verified,
    isComingSoon: false,
    verificationStatus: verified ? "VERIFIED" : conflicts.length ? "CONFLICT_REVIEW" : "UNVERIFIED",
    sourcePriority,
    httpStatus: primaryHttpStatus,
    officialPortalReachable,
    authority: authority || { key: "OFFICIAL", name: "Official Authority", state: "All India", url: primaryOfficialUrl },
    officialUrl: primaryOfficialUrl,
    verifiedLinks,
    conflicts,
    verifiedAt: new Date().toISOString(),
    reasons
  };

  if (db) {
    db.recordVerification({
      candidateTitle: candidate.title,
      sourceId: candidate.sourceId,
      sourceUrl: candidate.sourceUrl,
      officialUrl: primaryOfficialUrl,
      authorityKey: result.authority?.key || null,
      verificationStatus: result.verificationStatus,
      sourcePriority,
      httpStatus: primaryHttpStatus,
      conflicts,
      reasons
    });
  }
  return result;
}

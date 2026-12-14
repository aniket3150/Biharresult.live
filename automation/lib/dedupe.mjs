import path from "node:path";
import { normalizeUrl, titleTokenSimilarity, extractAdvtNo, extractExamYear } from "./utils.mjs";
import { compareLifecycleTransition, inferLifecycleStage } from "./lifecycle.mjs";

const DISTINCT_EXAM_CODES = [
  "cgl", "chsl", "mts", "cpo", "je", "gd", "stenographer",
  "nda", "cds", "cse", "capf", "ies", "iss", "cms", "epfo", "apfc",
  "alp", "ntpc", "rpf", "group-d", "apprentice", "paramedical", "technician",
  "neet", "jee", "cuet", "ctet", "stet", "uptet", "deled", "polytechnic",
  "aedo", "tre", "havildar", "constable", "daroga", "si", "asi", "ldc", "udc",
  "anm", "gnm", "ro", "aro", "pet", "lekhpal", "po", "clerk", "so", "sco", "cce",
  "spa", "jca", "norcet", "sakshamta", "iticat", "dcece", "bcece", "jeecup"
];

const STAGE_AND_GENERIC_WORDS = new Set([
  "admit", "card", "result", "results", "online", "form", "recruitment", "vacancy",
  "vacancies", "download", "link", "guide", "exam", "examination", "date", "dates",
  "schedule", "city", "slip", "status", "official", "notice", "notification", "update",
  "latest", "out", "check", "apply", "portal", "pdf", "list", "merit", "final",
  "posts", "post", "india", "coming", "soon", "expected", "awaited", "upcoming",
  "short", "released", "declared", "started", "closed", "answer", "key", "response",
  "sheet", "objection", "window", "corrigendum", "addendum", "revised", "correction",
  "extended", "interview", "counselling", "document", "verification", "cutoff", "cut",
  "off", "marks", "scorecard", "hall", "ticket", "syllabus", "pattern", "bharti",
  "new", "direct", "here", "for", "and", "the", "with", "from", "all", "various"
]);

export function extractExamCodes(text) {
  const tokens = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return new Set(tokens.filter((t) => DISTINCT_EXAM_CODES.includes(t)));
}

const MONTH_AND_DATE_WORDS = new Set([
  "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
  "january", "february", "march", "april", "june", "july", "august", "september", "october", "november", "december",
  "till", "last", "start", "starts", "started", "open", "opens", "closes", "closed", "extended", "today", "tomorrow", "live", "direct", "sub", "inspector"
]);

export function extractCoreExamTokens(text) {
  return new Set(
    String(text || "")
      .toLowerCase()
      .replace(/(\d),(\d)/g, "$1$2")
      .replace(/\b20[2-3]\d(?:[–-]\d{2})?\b/g, " ")
      .replace(/\badvt\.?\s*(?:no\.?)?\s*[0-9a-z/-]+/gi, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => {
        if (w.length <= 1) return false;
        if (STAGE_AND_GENERIC_WORDS.has(w) || MONTH_AND_DATE_WORDS.has(w)) return false;
        if (/^\d{1,2}$/.test(w)) return false; // drop calendar day numbers like 10, 11, 27
        return true;
      })
  );
}

export function coreExamSimilarity(a, b) {
  const setA = extractCoreExamTokens(a);
  const setB = extractCoreExamTokens(b);
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const t of setA) if (setB.has(t)) inter++;
  const jaccard = inter / (setA.size + setB.size - inter);
  const overlap = inter / Math.min(setA.size, setB.size);
  return 0.55 * jaccard + 0.45 * overlap;
}

export function buildCanonicalExamKey(title, authorityKey = null, advtNo = null, year = null) {
  const tokens = [...extractCoreExamTokens(title)].sort().slice(0, 6);
  const parts = [
    (authorityKey || "").toLowerCase(),
    ...tokens,
    advtNo ? `advt-${String(advtNo).toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : "",
    year || extractExamYear(title) || ""
  ].filter(Boolean);
  return parts.join("::");
}

function isSpecificOfficialUrl(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    const p = u.pathname.replace(/\/+$/, "");
    return p.length > 1 && !/^\/(index|home|default)\.(html?|php|aspx?)$/i.test(p);
  } catch {
    return false;
  }
}

function hasConflictingAdvtNos(advtA, advtB) {
  if (!advtA || !advtB) return false;
  return String(advtA).trim().toUpperCase() !== String(advtB).trim().toUpperCase();
}

function extractAllYears(text) {
  const s = String(text || "");
  const out = new Set();
  for (const m of s.matchAll(/\b(20[2-3]\d)\b/g)) out.add(Number(m[1]));
  // Handle spans like 2026-27 or 2026–27
  for (const m of s.matchAll(/\b(20[2-3]\d)[–-](\d{2})\b/g)) {
    const start = Number(m[1]);
    const end = Number(String(start).slice(0, 2) + m[2]);
    if (end === start + 1) out.add(end);
  }
  return out;
}

function hasConflictingYears(yearA, yearB, titleA = "", titleB = "") {
  if (!yearA || !yearB) return false;
  const yA = Number(yearA);
  const yB = Number(yearB);
  if (yA === yB) return false;
  const setA = extractAllYears(`${yearA} ${titleA}`);
  const setB = extractAllYears(`${yearB} ${titleB}`);
  // If both share any year (e.g. "2026–27" matches "2026" or "2027"), no conflict
  for (const y of setA) if (setB.has(y)) return false;
  return true;
}

function hasConflictingExamCodes(titleA, titleB) {
  const codesA = extractExamCodes(titleA);
  const codesB = extractExamCodes(titleB);
  if (!codesA.size || !codesB.size) return false;
  return ![...codesA].some((c) => codesB.has(c));
}

function scoreMatch(candidate, target) {
  const signals = [];
  let score = 0;

  const candSlug = String(candidate.slug || "").toLowerCase();
  const targetSlug = String(target.slug || "").toLowerCase();
  if (candSlug && targetSlug && candSlug === targetSlug) {
    signals.push(`exact-slug:${targetSlug}`);
    score = Math.max(score, 1.0);
  }

  // Never merge two genuinely different advertisements with explicit different advtNos
  const candAdvt = candidate.advtNo || extractAdvtNo(candidate.title);
  const targetAdvt = target.advtNo || extractAdvtNo(`${target.title || ""} ${(target.keywords || []).join(" ")}`);
  if (hasConflictingAdvtNos(candAdvt, targetAdvt)) {
    return { matched: false, score: 0, signals: ["conflicting-advt-no"] };
  }

  // Never merge different distinctive exam codes (e.g., SSC CGL vs SSC CHSL)
  if (hasConflictingExamCodes(candidate.title, target.title)) {
    return { matched: false, score: 0, signals: ["conflicting-exam-codes"] };
  }

  // Never merge different recruitment years unless same exact advtNo, overlapping cycle (2026–27), or identical adjacent-year recruitment
  const candYear = candidate.examYear || extractExamYear(candidate.title);
  const targetYear = target.examYear || extractExamYear(target.title);
  const preCoreSim = coreExamSimilarity(candidate.title, target.title);
  const adjacentSameExam =
    candYear && targetYear && Math.abs(Number(candYear) - Number(targetYear)) === 1 && preCoreSim >= 0.8;
  if (
    hasConflictingYears(candYear, targetYear, candidate.title, target.title) &&
    !(candAdvt && targetAdvt && candAdvt === targetAdvt) &&
    !adjacentSameExam
  ) {
    return { matched: false, score: 0, signals: ["conflicting-year"] };
  }

  // Specific official URL match (e.g. exact notification PDF or exam portal subpath)
  const candOffUrl = candidate.officialUrlHint || candidate.extractedFacts?.officialLinks?.notificationPdfUrl || null;
  const targetUrls = [target.officialWebsite, ...(target.officialUrls || [])].filter(isSpecificOfficialUrl);
  if (isSpecificOfficialUrl(candOffUrl)) {
    const normCandOff = normalizeUrl(candOffUrl);
    if (targetUrls.some((u) => normalizeUrl(u) === normCandOff)) {
      signals.push(`official-url:${normCandOff}`);
      score = Math.max(score, 0.96);
    }
  }

  // Advt No + Authority/Department match
  if (candAdvt && targetAdvt && candAdvt.toUpperCase() === targetAdvt.toUpperCase()) {
    const orgA = String(candidate.authorityHint || "").toLowerCase();
    const orgB = String(target.shortName || target.authorityKey || "").toLowerCase();
    const titleHasOrg = !orgB || String(candidate.title || "").toLowerCase().includes(orgB) || (orgA && orgA === orgB);
    if (titleHasOrg) {
      signals.push(`advt-no:${candAdvt}`);
      score = Math.max(score, 0.95);
    }
  }

  // Core exam title similarity (stage-agnostic so Coming Soon -> Notification -> Admit Card -> Result matches!)
  const coreSim = coreExamSimilarity(candidate.title, target.title);
  const rawSim = titleTokenSimilarity(candidate.title, target.title);
  if (coreSim >= 0.72) {
    signals.push(`core-exam-similarity:${coreSim.toFixed(2)}`);
    score = Math.max(score, coreSim);
  } else if (coreSim >= 0.6 && rawSim >= 0.62) {
    signals.push(`combined-title-similarity:${coreSim.toFixed(2)}/${rawSim.toFixed(2)}`);
    score = Math.max(score, (coreSim + rawSim) / 2);
  }

  return { matched: score >= 0.72, score, signals };
}

/**
 * Collapse duplicate updates discovered across multiple websites within the
 * same monitoring cycle (e.g., 3 different websites reporting the same recruitment).
 * Official priority-1 sources always take precedence over secondary discovery sources.
 */
export function collapseMultiSourceCandidates(candidates, db = null) {
  // Sort by sourcePriority ascending (official primary first), then richer extracted facts
  const ordered = [...candidates].sort((a, b) => {
    const priDiff = Number(a.sourcePriority || 4) - Number(b.sourcePriority || 4);
    if (priDiff !== 0) return priDiff;
    const factsA = a.extractedFacts ? Object.keys(a.extractedFacts).length : 0;
    const factsB = b.extractedFacts ? Object.keys(b.extractedFacts).length : 0;
    return factsB - factsA;
  });

  const groups = [];

  for (const cand of ordered) {
    let matchedGroup = null;
    let bestMatch = null;
    for (const grp of groups) {
      const m = scoreMatch(cand, {
        slug: grp.primary.slug,
        title: grp.primary.title,
        advtNo: grp.primary.advtNo,
        examYear: grp.primary.examYear,
        authorityKey: grp.primary.authorityHint,
        officialUrls: [grp.primary.officialUrlHint, grp.primary.sourceUrl]
      });
      if (m.matched && (!bestMatch || m.score > bestMatch.score)) {
        matchedGroup = grp;
        bestMatch = m;
      }
    }

    if (!matchedGroup) {
      groups.push({
        primary: {
          ...cand,
          mergedSources: [{ sourceId: cand.sourceId, sourceName: cand.sourceName, sourceUrl: cand.sourceUrl, sourcePriority: cand.sourcePriority }],
          sourceConflicts: []
        },
        duplicates: []
      });
    } else {
      const primary = matchedGroup.primary;
      primary.mergedSources.push({
        sourceId: cand.sourceId,
        sourceName: cand.sourceName,
        sourceUrl: cand.sourceUrl,
        sourcePriority: cand.sourcePriority
      });

      // Detect factual conflicts (e.g., conflicting totalVacancies across sources)
      const vacA = primary.extractedFacts?.totalVacancies || null;
      const vacB = cand.extractedFacts?.totalVacancies || null;
      if (vacA && vacB && String(vacA).replace(/\D/g, "") !== String(vacB).replace(/\D/g, "")) {
        primary.sourceConflicts.push({
          field: "totalVacancies",
          primarySource: primary.sourceId,
          primaryValue: vacA,
          conflictingSource: cand.sourceId,
          conflictingValue: vacB,
          resolution: "Prioritized higher-priority/official source"
        });
      }

      // Enrich missing structured facts without overwriting higher-priority official facts
      if (!primary.advtNo && cand.advtNo) primary.advtNo = cand.advtNo;
      if (!primary.officialUrlHint && cand.officialUrlHint) primary.officialUrlHint = cand.officialUrlHint;
      if (!primary.extractedFacts && cand.extractedFacts) {
        primary.extractedFacts = cand.extractedFacts;
      } else if (primary.extractedFacts && cand.extractedFacts) {
        const pf = primary.extractedFacts;
        const cf = cand.extractedFacts;
        if (!pf.totalVacancies && cf.totalVacancies) pf.totalVacancies = cf.totalVacancies;
        if ((!pf.importantDates || !pf.importantDates.length) && cf.importantDates?.length) pf.importantDates = cf.importantDates;
        if ((!pf.applicationFee || !pf.applicationFee.length) && cf.applicationFee?.length) pf.applicationFee = cf.applicationFee;
        if ((!pf.ageLimit || !pf.ageLimit.length) && cf.ageLimit?.length) pf.ageLimit = cf.ageLimit;
        if ((!pf.vacancyDetails || !pf.vacancyDetails.length) && cf.vacancyDetails?.length) pf.vacancyDetails = cf.vacancyDetails;
        if ((!pf.eligibility || !pf.eligibility.length) && cf.eligibility?.length) pf.eligibility = cf.eligibility;
        if ((!pf.selectionProcess || !pf.selectionProcess.length) && cf.selectionProcess?.length) pf.selectionProcess = cf.selectionProcess;
        if (cf.officialLinks) {
          pf.officialLinks = {
            ...(cf.officialLinks || {}),
            ...(pf.officialLinks || {}),
            applyUrl: pf.officialLinks?.applyUrl || cf.officialLinks?.applyUrl || null,
            notificationPdfUrl: pf.officialLinks?.notificationPdfUrl || cf.officialLinks?.notificationPdfUrl || null,
            admitCardUrl: pf.officialLinks?.admitCardUrl || cf.officialLinks?.admitCardUrl || null,
            resultUrl: pf.officialLinks?.resultUrl || cf.officialLinks?.resultUrl || null,
            answerKeyUrl: pf.officialLinks?.answerKeyUrl || cf.officialLinks?.answerKeyUrl || null,
            officialWebsiteUrl: pf.officialLinks?.officialWebsiteUrl || cf.officialLinks?.officialWebsiteUrl || null
          };
        }
      }

      // If primary was Coming Soon but secondary/another source has official notification link, upgrade stage
      if (primary.lifecycleStage === "COMING_SOON" && cand.lifecycleStage !== "COMING_SOON" && cand.sourcePriority <= primary.sourcePriority) {
        primary.lifecycleStage = cand.lifecycleStage;
        primary.isComingSoon = false;
      }

      matchedGroup.duplicates.push({ cand, match: bestMatch });
      if (db) {
        db.recordDedupe({
          incomingTitle: cand.title,
          incomingSourceId: cand.sourceId,
          incomingSourceUrl: cand.sourceUrl,
          matchedExamId: null,
          matchedPostUrl: null,
          matchSignals: bestMatch.signals,
          similarityScore: Number(bestMatch.score.toFixed(3)),
          resolution: "MULTI_SOURCE_COLLAPSED"
        });
      }
    }
  }

  return {
    uniqueCandidates: groups.map((g) => g.primary),
    collapsedCount: groups.reduce((acc, g) => acc + g.duplicates.length, 0)
  };
}

/**
 * Search the entire existing website post registry + database examinations table
 * to find the best matching existing post for a candidate update.
 */
export function findBestExistingMatch(candidate, existingPosts, db = null) {
  let best = null;

  // Index DB examinations by postUrl for instant lookup
  const dbExams = db ? Object.values(db.loadTable("examinations").items) : [];
  const examByPostUrl = new Map(dbExams.filter((e) => e.postUrl).map((e) => [e.postUrl, e]));

  for (const post of existingPosts || []) {
    const relUrl = String(post.url || "").replace(/^\/+/, "");
    const existingSlug = path.basename(relUrl, ".html").toLowerCase();
    const linkedExam = examByPostUrl.get(relUrl) || null;

    const m = scoreMatch(candidate, {
      slug: existingSlug,
      title: post.title,
      shortName: post.shortName,
      authorityKey: linkedExam?.authorityKey || post.shortName,
      advtNo: linkedExam?.advtNo || extractAdvtNo(`${post.title || ""} ${(post.keywords || []).join(" ")}`),
      examYear: linkedExam?.year || extractExamYear(post.title),
      officialWebsite: post.officialWebsite,
      officialUrls: linkedExam?.officialUrls || [],
      keywords: post.keywords || []
    });

    if (m.matched && (!best || m.score > best.score)) {
      best = {
        post,
        exam: linkedExam,
        score: m.score,
        signals: m.signals
      };
    }
  }

  return best;
}

/**
 * Full duplicate prevention + lifecycle update-in-place classifier.
 */
export function classifyCandidate(candidate, state, existingPosts, db = null) {
  const normUrl = normalizeUrl(candidate.sourceUrl);
  const modDate = String(candidate.modifiedDate || candidate.publishedDate || "").slice(0, 10);
  const incomingStage = candidate.lifecycleStage || inferLifecycleStage(candidate, candidate.extractedFacts);

  const matched = findBestExistingMatch(candidate, existingPosts, db);
  if (matched) {
    const existing = matched.post;
    const existingExam = matched.exam;
    const existingStatusLower = String(existing.status || "").toLowerCase();
    const inferredCurrentStage =
      existingExam?.lifecycleStage ||
      (existingStatusLower.includes("coming soon") || existingStatusLower.includes("expected") || existingStatusLower.includes("awaited")
        ? "COMING_SOON"
        : inferLifecycleStage({ title: `${existing.title} ${existing.status || ""}`, excerpt: "" }));

    const isCorrection = Boolean(candidate.isCorrection || candidate.isReplacementPdf);
    const transition = compareLifecycleTransition(inferredCurrentStage, incomingStage, isCorrection);

    const existingLastUpdated = String(existing.lastUpdated || existing.date || "").slice(0, 10);
    const hasNewerDate = Boolean(modDate && existingLastUpdated && modDate > existingLastUpdated);
    const alreadySameOfficialUrl = matched.signals.some((s) => s.startsWith("official-url:"));
    const alreadyProcessedUrl = (state.processedUrls || []).includes(normUrl);
    const hasRichFacts = Boolean(
      candidate.extractedFacts &&
        (candidate.extractedFacts.importantDates?.length ||
          candidate.extractedFacts.officialLinks?.applyUrl ||
          candidate.extractedFacts.officialLinks?.admitCardUrl ||
          candidate.extractedFacts.officialLinks?.resultUrl ||
          candidate.extractedFacts.officialLinks?.answerKeyUrl)
    );
    const canRefreshSameStage =
      transition.transitionType === "SAME_STAGE" &&
      hasNewerDate &&
      hasRichFacts &&
      incomingStage !== "COMING_SOON" &&
      !alreadySameOfficialUrl &&
      !alreadyProcessedUrl;

    if (transition.shouldUpdate || canRefreshSameStage) {
      const transitionType = transition.shouldUpdate ? transition.transitionType : "DETAILS_REFRESHED";
      if (db) {
        db.recordDedupe({
          incomingTitle: candidate.title,
          incomingSourceId: candidate.sourceId,
          incomingSourceUrl: candidate.sourceUrl,
          matchedExamId: existingExam?.examId || null,
          matchedPostUrl: existing.url,
          matchSignals: matched.signals,
          similarityScore: Number(matched.score.toFixed(3)),
          resolution: "MERGED_UPDATE"
        });
      }
      return {
        action: "UPDATE_EXISTING",
        existingPost: existing,
        existingExam,
        currentStage: inferredCurrentStage,
        incomingStage,
        transitionType,
        matchSignals: matched.signals,
        reason: transition.shouldUpdate
          ? `${transition.reason} (${matched.signals.join(", ")})`
          : `newer-verified-update(${modDate} > ${existingLastUpdated}) for ${matched.signals.join(", ")}`
      };
    }

    if (db) {
      db.recordDedupe({
        incomingTitle: candidate.title,
        incomingSourceId: candidate.sourceId,
        incomingSourceUrl: candidate.sourceUrl,
        matchedExamId: existingExam?.examId || null,
        matchedPostUrl: existing.url,
        matchSignals: matched.signals,
        similarityScore: Number(matched.score.toFixed(3)),
        resolution: "SKIPPED_DUPLICATE"
      });
    }
    return {
      action: "SKIP_DUPLICATE",
      reason: `${matched.signals.join(", ")} (${transition.reason})`,
      matchSignals: matched.signals
    };
  }

  // No existing post matched; check historical processed state
  if (!candidate.isReplacementPdf && !candidate.isCorrection) {
    if ((state.processedUrls || []).includes(normUrl)) {
      return { action: "SKIP_DUPLICATE", reason: "source-url-already-processed" };
    }
    if ((state.processedSlugs || []).includes(candidate.slug)) {
      return { action: "SKIP_DUPLICATE", reason: "slug-already-processed" };
    }
    if (candidate.advtNo && (state.processedAdvtNos || []).includes(candidate.advtNo)) {
      return { action: "SKIP_DUPLICATE", reason: `advt-no-${candidate.advtNo}-already-processed` };
    }
  }

  return { action: "NEW", incomingStage };
}

import fs from "node:fs";
import path from "node:path";
import { isOfficialDomain, getRepoRoot } from "./utils.mjs";

const UNSAFE_PATTERN = /<script\b|javascript:|onerror=|onload=|<iframe\b|<object\b|<embed\b/i;
const COMPETITOR_BRAND_PATTERN = /\b(sarkariresult\.com\.cm|sarkariresult\.com|biharhelp\.in|freejobalert\.com)\b/i;
const CHOPPED_TITLE_PATTERN = /\b(of|for|in|on|to|from|by|with|and|the|a|an|as|at|direct recruitment of|registration from)$/i;
const MINOR_NOTICE_PATTERN = /^(corrigendum\s+dated|updated\s+vacancies\s+as\s+on|annexure|addendum|errata)\b/i;

function loadSeoLock() {
  try {
    const p = path.join(getRepoRoot(), "automation", "seo-lock.json");
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {}
  return { lockedPages: [] };
}

export function validateGeneratedArticle(article, candidate, verification, config) {
  const reasons = [];

  if (!verification || !verification.verified) {
    reasons.push(...(verification?.reasons?.length ? verification.reasons : ["Official source not verified"]));
  }
  if (!verification?.officialUrl || !isOfficialDomain(verification.officialUrl, config.officialDomainAllowlist)) {
    reasons.push("Missing allowlisted official URL");
  }
  if (!article || typeof article !== "object") {
    reasons.push("AI returned invalid article structure");
    return { decision: "NEEDS_REVIEW", reasons };
  }

  const serialized = JSON.stringify(article);
  if (UNSAFE_PATTERN.test(serialized)) {
    reasons.push("Unsafe HTML/script pattern detected in generated content");
  }
  if (COMPETITOR_BRAND_PATTERN.test(serialized)) {
    reasons.push("Third-party competitor branding leaked into generated content");
  }

  if (!article.title || article.title.length < 18 || article.title.length > 90) {
    reasons.push("Title length out of SEO-safe range (18-90 chars)");
  }
  if (CHOPPED_TITLE_PATTERN.test(String(article.title || "").trim())) {
    reasons.push("Truncated or incomplete title detected — sent to review to protect CTR & search rank");
  }
  if (MINOR_NOTICE_PATTERN.test(String(candidate?.title || article.title || "").trim())) {
    reasons.push("Minor corrigendum/vacancy annexure should update an existing canonical page instead of creating a thin stub");
  }
  if (!article.metaDescription || article.metaDescription.length < 70 || article.metaDescription.length > 160) {
    reasons.push("Meta description length out of SEO-safe range (70-160 chars)");
  }
  if (!article.intro || article.intro.length < 80) {
    reasons.push("Introduction too short for Google Helpful Content quality");
  }
  if (!Array.isArray(article.highlights) || article.highlights.length < 3) {
    reasons.push("Requires at least 3 highlight rows");
  }
  if (!Array.isArray(article.faqs) || article.faqs.length < 2) {
    reasons.push("Requires at least 2 FAQs");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate.publishedDate || "")) {
    reasons.push("Invalid publication date format");
  }

  // RANK-SHIELD ANTI-THIN-STUB GATE:
  // Never auto-publish boilerplate stubs lacking real extracted vacancies AND dates!
  const hasNotAvailableVacancy = Array.isArray(article.highlights) &&
    article.highlights.some((r) => /vacanc/i.test(String(r[0] || "")) && /not available/i.test(String(r[1] || "")));
  const hasGenericDates = Array.isArray(article.importantDates) &&
    article.importantDates.some((r) => /refer to official notification pdf/i.test(String(r[1] || "")));
  const facts = candidate?.extractedFacts || {};
  const hasRichFacts = Boolean(
    facts.totalVacancies ||
    (Array.isArray(facts.importantDates) && facts.importantDates.length >= 2) ||
    (Array.isArray(facts.vacancyDetails) && facts.vacancyDetails.length >= 1) ||
    (Array.isArray(facts.applicationFee) && facts.applicationFee.length >= 1)
  );
  if (hasNotAvailableVacancy && hasGenericDates && !hasRichFacts && !verification?.isComingSoon) {
    reasons.push("Boilerplate thin stub detected (missing verified dates & vacancies) — queued for enrichment so sitewide SEO quality stays high");
  }

  // RANK-SHIELD CANNIBALIZATION GUARD against locked GSC top-performing pages
  const lock = loadSeoLock();
  const candTitleLow = String(article.title || "").toLowerCase();
  const candRelUrl = `posts/${candidate.folder}/${candidate.slug}.html`;
  for (const lp of lock.lockedPages || []) {
    if (!lp.topicKey || lp.url === candRelUrl) continue;
    const reqTokens = Array.isArray(lp.requiredTitleTokens) ? lp.requiredTitleTokens : [];
    if (reqTokens.length >= 2 && reqTokens.every((t) => candTitleLow.includes(String(t).toLowerCase()))) {
      reasons.push(`Potential keyword cannibalization with locked top-ranking page (${lp.url}) — queued for safe in-place update`);
      break;
    }
  }

  // Strict Rule #4 & #11: Coming Soon must clearly indicate expected status and never claim confirmed result
  if (verification?.isComingSoon || article.isComingSoon) {
    const statusAndNotice = `${article.status || ""} ${article.badge || ""} ${article.noticeBox || ""}`;
    if (!/\b(coming soon|expected|awaited)\b/i.test(statusAndNotice)) {
      reasons.push("Coming Soon post missing explicit Coming Soon / Expected / Awaited status indicator");
    }
    if (/\bresult\s+(?:declared|out|released)\b/i.test(`${article.status || ""} ${article.badge || ""}`)) {
      reasons.push("Coming Soon post cannot claim a confirmed Result Declared status");
    }
  }

  // Strict Rule #11: Result Declared requires verified official confirmation
  if ((article.lifecycleStage === "RESULT_DECLARED" || article.lifecycleStage === "FINAL_MERIT_LIST") && verification?.verificationStatus !== "VERIFIED") {
    reasons.push("Result status requires VERIFIED official confirmation");
  }

  return {
    decision: reasons.length === 0 ? "AUTO_PUBLISH" : "NEEDS_REVIEW",
    reasons
  };
}

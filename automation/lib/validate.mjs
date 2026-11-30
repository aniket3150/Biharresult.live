import { isOfficialDomain } from "./utils.mjs";

const UNSAFE_PATTERN = /<script\b|javascript:|onerror=|onload=|<iframe\b/i;

export function validateGeneratedArticle(article, candidate, verification, config) {
  const reasons = [];

  if (!verification.verified) {
    reasons.push(...(verification.reasons.length ? verification.reasons : ["Official source not verified"]));
  }
  if (!verification.officialUrl || !isOfficialDomain(verification.officialUrl, config.officialDomainAllowlist)) {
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

  if (!article.title || article.title.length < 20 || article.title.length > 110) {
    reasons.push("Title length out of acceptable range (20-110 chars)");
  }
  if (!article.metaDescription || article.metaDescription.length < 60 || article.metaDescription.length > 200) {
    reasons.push("Meta description length out of acceptable range (60-200 chars)");
  }
  if (!article.intro || article.intro.length < 60) {
    reasons.push("Introduction too short");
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

  return {
    decision: reasons.length === 0 ? "AUTO_PUBLISH" : "NEEDS_REVIEW",
    reasons
  };
}

import { isOfficialDomain } from "./utils.mjs";

const UNSAFE_PATTERN = /<script\b|javascript:|onerror=|onload=|<iframe\b|<object\b|<embed\b/i;
const COMPETITOR_BRAND_PATTERN = /\b(sarkariresult\.com\.cm|sarkariresult\.com|biharhelp\.in|freejobalert\.com)\b/i;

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

  if (!article.title || article.title.length < 18 || article.title.length > 115) {
    reasons.push("Title length out of acceptable range (18-115 chars)");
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

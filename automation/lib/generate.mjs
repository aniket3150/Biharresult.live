import { safeFetch } from "./utils.mjs";
import { LIFECYCLE_STAGES, inferLifecycleStage } from "./lifecycle.mjs";

const SYSTEM_INSTRUCTIONS = `You are a Senior Government Exam Content Specialist for BiharResult.Live (an independent Pan-India government job and examination portal).
Generate a completely ORIGINAL, accurate, student-friendly article JSON in clean, easy-to-understand English from ONLY the verified facts provided.

STRICT RULES:
1. NEVER fabricate or guess vacancy counts, dates, age limits, eligibility criteria, exam patterns, salaries, or fees not present in the input.
2. If a field is unavailable in the input, write "To Be Announced" (for upcoming/expected fields) or "Not Available" (for undisclosed fields) or omit optional empty tables.
3. For COMING SOON items: explicitly distinguish expected updates from officially confirmed notifications; NEVER invent exact vacancy numbers or confirmed application/result dates.
4. NEVER copy third-party prose verbatim or mention competitor website names, ads, or promotional text.
5. NEVER include <script>, <iframe>, or inline JS handlers.
6. Return ONLY valid JSON matching this exact schema:
{
  "title": "Clear SEO title (40-95 chars, no clickbait)",
  "metaDescription": "Unique SEO meta description (120-158 chars)",
  "keywords": ["kw1", "kw2", "kw3", "kw4", "kw5"],
  "status": "Clear lifecycle status",
  "badge": "Short 2-4 word badge",
  "intro": "2-4 clear sentences summarizing the verified update",
  "noticeBox": "1-2 sentence high-priority status callout",
  "highlights": [["Label", "Verified Value"]],
  "importantDates": [["Event", "Confirmed Date or To Be Announced"]],
  "applicationFee": [["Category", "Fee"]],
  "ageLimit": [["Rule", "Value"]],
  "ageAsOn": null,
  "vacancyDetails": [["Post / Category", "Details"]],
  "categoryWiseVacancy": [["Category", "Posts"]],
  "eligibility": ["Qualification requirement 1"],
  "selectionProcess": ["Stage 1"],
  "examPattern": [["Subject / Section", "Details"]],
  "salary": "Pay scale if verified, else null",
  "requiredDocuments": ["Document 1"],
  "steps": ["Step 1", "Step 2", "Step 3"],
  "importantInstructions": ["Instruction 1"],
  "faqs": [{"q": "Question?", "a": "Clear factual answer."}]
}`;

function buildUserPrompt(candidate, verification, existingContext = null) {
  const facts = candidate.extractedFacts || null;
  const stage = candidate.lifecycleStage || inferLifecycleStage(candidate, facts);
  return JSON.stringify({
    task: verification.isComingSoon
      ? "Write an original COMING SOON article JSON in clean English clearly distinguishing expected status from official confirmation"
      : existingContext
        ? "Write an updated factual article JSON reflecting the new verified lifecycle stage while preserving accuracy"
        : "Write an original factual article JSON in clean English using ONLY the verified facts below",
    lifecycle_stage: stage,
    is_coming_soon: Boolean(verification.isComingSoon),
    coming_soon_label: verification.comingSoonStatusLabel || null,
    is_correction: Boolean(candidate.isCorrection || candidate.isReplacementPdf),
    existing_post_context: existingContext
      ? {
          title: existingContext.title,
          previousStage: existingContext.previousStage,
          previousStatus: existingContext.status
        }
      : null,
    discovery_metadata: {
      title: candidate.title,
      publishedDate: candidate.publishedDate,
      modifiedDate: candidate.modifiedDate || candidate.publishedDate,
      section: candidate.category,
      advtNo: candidate.advtNo || null,
      excerpt: candidate.excerpt || null
    },
    extracted_structured_facts: facts
      ? {
          totalVacancies: facts.totalVacancies || null,
          importantDates: facts.importantDates || [],
          applicationFee: facts.applicationFee || [],
          ageLimit: facts.ageLimit || [],
          ageAsOn: facts.ageAsOn || null,
          vacancyDetails: facts.vacancyDetails || [],
          categoryWiseVacancy: facts.categoryWiseVacancy || [],
          eligibility: facts.eligibility || [],
          selectionProcess: facts.selectionProcess || [],
          examPattern: facts.examPattern || [],
          salary: facts.salary || null,
          requiredDocuments: facts.requiredDocuments || []
        }
      : null,
    verified_authority: {
      organization: verification.authority.name,
      shortName: verification.authority.key,
      state: verification.authority.state,
      officialUrl: verification.officialUrl,
      verifiedLinks: verification.verifiedLinks || {},
      verifiedAt: verification.verifiedAt
    }
  });
}

function parseJsonFromModel(text) {
  const cleaned = String(text || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

function cleanArticleTitle(rawTitle, isComingSoon) {
  let clean = String(rawTitle || "")
    .replace(/\s*[-–|:]\s*(apply online now|download pdf|complete guide|full notification|check now|last date today).*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (isComingSoon && !/\b(coming soon|expected|awaited)\b/i.test(clean)) {
    clean = `${clean} — Coming Soon`;
  }

  if (clean.length > 64) {
    clean = clean
      .slice(0, 64)
      .replace(/\s+\S*$/, "")
      .replace(/\s+(?:to|of|for|in|on|by|and|the|a|an|[-—–:;,(]+)$/i, "")
      .trim();
  }
  return clean;
}

export function buildDeterministicArticle(candidate, verification, existingContext = null) {
  const org = verification.authority.name;
  const shortName = verification.authority.key;
  const orgDisplay =
    org.toLowerCase().includes(`(${shortName.toLowerCase()})`) || org.toLowerCase() === shortName.toLowerCase()
      ? org
      : `${org} (${shortName})`;
  const state = verification.authority.state || "All India";
  const facts = candidate.extractedFacts || {};
  const stage = candidate.lifecycleStage || inferLifecycleStage(candidate, facts);
  const stageMeta = LIFECYCLE_STAGES[stage] || LIFECYCLE_STAGES.NOTIFICATION_RELEASED;
  const isComingSoon = Boolean(verification.isComingSoon || stage === "COMING_SOON");
  const isCorrection = Boolean(candidate.isCorrection || candidate.isReplacementPdf);
  const officialPortal = verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl;

  const cleanTitle = cleanArticleTitle(candidate.title, isComingSoon);
  const yearTag = candidate.examYear || new Date().getFullYear().toString();

  let status = isComingSoon
    ? verification.comingSoonDetailedStatus || stageMeta.defaultStatus
    : stageMeta.defaultStatus;
  let badge = isComingSoon
    ? verification.comingSoonStatusLabel || "COMING SOON"
    : stageMeta.defaultBadge;

  if (isCorrection && !isComingSoon) {
    status = `Updated / Corrigendum (${stageMeta.label})`;
    badge = "Revised Notice";
  }

  // Build accurate, non-hallucinated Overview / Intro in clean English
  let intro;
  if (isComingSoon) {
    intro = `${orgDisplay} is expected to release the official notification for ${cleanTitle.replace(/\s*[—-]\s*Coming Soon$/i, "")} for eligible candidates (${state}). This page currently tracks the expected update status based on verified authority announcements. Official vacancy counts, application dates, eligibility rules, and direct apply links will be updated automatically on this exact page as soon as the official notification PDF is released on ${officialPortal}.`;
  } else if (isCorrection) {
    intro = `${orgDisplay} has published an official corrigendum/revised notice for ${cleanTitle}. Candidates applying under ${state} coverage should carefully review the revised schedule, updated requirements, and official notice details below while preserving all earlier notification information.`;
  } else if (stage === "RESULT_DECLARED" || stage === "FINAL_MERIT_LIST") {
    intro = `${orgDisplay} has officially released the ${stage === "FINAL_MERIT_LIST" ? "final merit list" : "examination result"} for ${cleanTitle}. Candidates who appeared in this ${state} examination can verify their qualifying status, cut-off details, and official result PDF/portal using the verified links below.`;
  } else if (stage === "ADMIT_CARD_RELEASED" || stage === "EXAM_CITY_INTIMATION") {
    intro = `${orgDisplay} has issued the official ${stage === "EXAM_CITY_INTIMATION" ? "exam city intimation / application status" : "admit card (hall ticket)"} for ${cleanTitle}. Registered candidates can check exam dates, reporting instructions, and download their hall ticket directly through the official ${shortName} portal.`;
  } else if (stage === "ANSWER_KEY_RELEASED") {
    intro = `${orgDisplay} has published the official answer key and response sheet update for ${cleanTitle}. Candidates can compare their marked responses and review objection window timelines directly on the official portal.`;
  } else if (stage === "COUNSELLING" || stage === "DOCUMENT_VERIFICATION" || stage === "INTERVIEW_UPDATE") {
    intro = `${orgDisplay} has released the official ${stageMeta.label.toLowerCase()} schedule for ${cleanTitle}. Shortlisted candidates should verify reporting dates, required original documents, and official instructions below.`;
  } else {
    const vacClause = facts.totalVacancies ? ` covering ${facts.totalVacancies}` : "";
    const deadlineRow = (facts.importantDates || []).find(([k]) => /last date|deadline|closing/i.test(k));
    const deadlineClause = deadlineRow ? ` The reported closing date is ${deadlineRow[1]}.` : "";
    intro = `${orgDisplay} has released an official recruitment/examination update for ${cleanTitle}${vacClause} (${state}). Eligible candidates can review the verified highlights, important dates, eligibility criteria, selection process, and direct official links below.${deadlineClause}`;
  }

  const noticeBox = isComingSoon
    ? `COMING SOON — Official Notification Awaited: This update reflects an expected announcement linked to ${orgDisplay} (${officialPortal}). Exact vacancy numbers, application dates, and fee details are NOT confirmed yet and will be updated automatically on this same page once the official notification PDF is published.`
    : isCorrection
      ? `Official Corrigendum / Revised Update: Verified updated official notice at ${verification.officialUrl}. Previous historical timeline is preserved below for reference.`
      : `Official Source Verified (${verification.officialUrl}): Current stage is ${stageMeta.label}. Always confirm final deadlines, eligibility rules, and instructions directly on the official ${shortName} portal.`;

  const highlights = [
    ["Organization Name", orgDisplay],
    ["Post / Examination Name", cleanTitle.replace(/\s*[—-]\s*Coming Soon$/i, "")],
    ["Category", candidate.category || "Latest Jobs"],
    ["Current Status", status],
    ["Region / Coverage", state],
    ["Total Vacancies", isComingSoon ? "To Be Announced" : facts.totalVacancies || "Not Available"],
    ...(candidate.advtNo ? [["Advertisement / Reference No.", candidate.advtNo]] : []),
    ...(facts.salary ? [["Salary / Pay Scale", facts.salary]] : []),
    ["Last Verified Date", candidate.modifiedDate || candidate.publishedDate],
    ["Official Website", officialPortal]
  ];

  const importantDates = isComingSoon
    ? [
        ["Notification Status", verification.comingSoonStatusLabel || "COMING SOON (Official Notification Awaited)"],
        ["Application Start Date", "To Be Announced"],
        ["Last Date to Apply", "To Be Announced"],
        ["Exam Date", "To Be Announced"]
      ]
    : Array.isArray(facts.importantDates) && facts.importantDates.length
      ? facts.importantDates
      : [
          ["Official Update Date", candidate.publishedDate],
          ["Application / Exam Schedule", "Refer to official notification PDF on the conducting portal"]
        ];

  const applicationFee = isComingSoon
    ? [["Application Fee", "To Be Announced in Official Notification"]]
    : Array.isArray(facts.applicationFee) && facts.applicationFee.length
      ? facts.applicationFee
      : [];

  const ageLimit = isComingSoon
    ? [["Age Limit Criteria", "To Be Announced in Official Notification"]]
    : Array.isArray(facts.ageLimit) && facts.ageLimit.length
      ? facts.ageLimit
      : [];

  const vacancyDetails = isComingSoon
    ? []
    : Array.isArray(facts.vacancyDetails)
      ? facts.vacancyDetails
      : [];

  const categoryWiseVacancy = isComingSoon
    ? []
    : Array.isArray(facts.categoryWiseVacancy)
      ? facts.categoryWiseVacancy
      : [];

  const eligibility = isComingSoon
    ? [`Detailed educational qualification, age limit, and reservation criteria will be published once ${shortName} releases the official notification PDF on ${officialPortal}.`]
    : Array.isArray(facts.eligibility) && facts.eligibility.length
      ? facts.eligibility
      : [`Verify post-wise educational qualification, minimum percentage, and reservation rules in the official ${shortName} notification.`];

  const selectionProcess = isComingSoon
    ? ["To Be Announced in the official notification PDF"]
    : Array.isArray(facts.selectionProcess) && facts.selectionProcess.length
      ? facts.selectionProcess
      : [];

  const examPattern = isComingSoon ? [] : Array.isArray(facts.examPattern) ? facts.examPattern : [];

  const requiredDocuments =
    Array.isArray(facts.requiredDocuments) && facts.requiredDocuments.length
      ? facts.requiredDocuments
      : [
          "Recent passport-size colour photograph and scanned signature",
          "Valid Photo ID proof (Aadhaar Card / PAN / Voter ID / Driving Licence)",
          "Educational qualification certificates and mark sheets",
          "Category, EWS, Domicile, or PwD certificate (if applicable)"
        ];

  const steps = isComingSoon
    ? [
        `Bookmark this BiharResult.Live page — it will automatically update with official dates and links as soon as ${shortName} releases the notification.`,
        `Periodically check the official ${shortName} website (${officialPortal}) under Latest Notifications / Recruitment.`,
        `Keep your scanned photograph, signature, ID proof, and academic certificates ready before the application portal opens.`
      ]
    : stage === "RESULT_DECLARED" || stage === "FINAL_MERIT_LIST"
      ? [
          `Visit the official ${shortName} website at ${officialPortal} or click the verified result link in the Important Links table below.`,
          `Open the ${cleanTitle} result / merit list PDF or candidate login portal.`,
          `Search your Roll Number or log in with Registration Number and Date of Birth.`,
          `Download and save the scorecard or merit list PDF for Document Verification and future reference.`
        ]
      : stage === "ADMIT_CARD_RELEASED" || stage === "EXAM_CITY_INTIMATION"
        ? [
            `Open the official ${shortName} portal at ${officialPortal} or use the direct verified link in the Important Links table.`,
            `Click on the link for ${cleanTitle}.`,
            `Enter your Registration Number / Application ID and Date of Birth / Password.`,
            `Verify exam date, shift timing, and exam centre details, then print a clear copy of the admit card.`
          ]
        : [
            `Visit the official ${shortName} portal at ${officialPortal}.`,
            `Download and read the official notification PDF for ${cleanTitle} carefully before applying.`,
            `Complete online registration using an active mobile number and email address.`,
            `Fill in personal and educational details, upload required documents, pay the applicable fee, and save the confirmation printout.`
          ];

  const importantInstructions = [
    `Always cross-check dates, vacancy breakups, and instructions against the official ${shortName} notification PDF at ${officialPortal}.`,
    isComingSoon
      ? "Do not rely on unofficial rumours or third-party payment links; wait for the official portal notification."
      : "Submit forms or download documents well before the deadline to avoid last-minute server congestion."
  ];

  const faqs = [
    {
      q: `What is the current status of ${cleanTitle.replace(/\s*[—-]\s*Coming Soon$/i, "")}?`,
      a: isComingSoon
        ? `The official notification is currently awaited (COMING SOON). Confirmed dates and vacancies will be updated on this page once published by ${orgDisplay}.`
        : `The current verified status is "${status}" as issued by ${orgDisplay}. Check the Important Links table for official portal access.`
    },
    {
      q: `Where can I check the official notification and direct links for ${shortName}?`,
      a: `All official notifications, corrigendums, admit cards, and results are published directly on ${officialPortal}.`
    },
    ...(!isComingSoon && facts.totalVacancies
      ? [
          {
            q: `How many total vacancies are announced in ${cleanTitle}?`,
            a: `According to the verified recruitment update, there are ${facts.totalVacancies}. Check the official notification PDF for detailed category-wise posts.`
          }
        ]
      : []),
    {
      q: `Is BiharResult.Live an official government website?`,
      a: `No. BiharResult.Live is an independent educational information portal. Always verify official notices and final deadlines at ${officialPortal}.`
    }
  ];

  const rawMeta = isComingSoon
    ? `${cleanTitle}: Expected ${shortName} (${state}) update. Check expected status, official portal (${officialPortal}) and alerts on BiharResult.Live.`
    : `${cleanTitle} — Verified ${shortName} (${state}) ${stageMeta.label} update with dates, eligibility and official links on BiharResult.Live.`;
  let metaDescription = rawMeta.replace(/\s+/g, " ").trim();
  if (metaDescription.length > 148) {
    metaDescription =
      metaDescription
        .slice(0, 146)
        .replace(/\s+\S*$/, "")
        .replace(/[\s,(\-—–:;]+$/, "")
        .replace(/\s+(?:and|at|or|of|in|to|for|with|from|on|by|the|a|an)$/i, "")
        .trim() + ".";
  }

  const keywords = [
    ...new Set([
      cleanTitle,
      `${shortName} ${yearTag}`,
      candidate.category || "Latest Jobs",
      `${state} Govt Exams`,
      stageMeta.label,
      ...(candidate.advtNo ? [`Advt ${candidate.advtNo}`] : [])
    ])
  ];

  return {
    title: cleanTitle,
    metaDescription,
    keywords,
    status,
    badge,
    lifecycleStage: stage,
    isComingSoon,
    isCorrection,
    intro,
    noticeBox,
    highlights,
    importantDates,
    applicationFee,
    ageLimit,
    ageAsOn: facts.ageAsOn || null,
    vacancyDetails,
    categoryWiseVacancy,
    eligibility,
    selectionProcess,
    examPattern,
    salary: facts.salary || null,
    requiredDocuments,
    steps,
    importantInstructions,
    faqs
  };
}

export async function generateArticle(candidate, verification, existingContext = null) {
  const provider = (
    process.env.AI_PROVIDER ||
    (process.env.GEMINI_API_KEY ? "gemini" : process.env.OPENAI_API_KEY ? "openai" : "deterministic")
  ).toLowerCase();

  if (
    provider === "deterministic" ||
    (provider === "gemini" && !process.env.GEMINI_API_KEY) ||
    (provider === "openai" && !process.env.OPENAI_API_KEY)
  ) {
    return {
      ok: true,
      provider: "deterministic-template",
      article: buildDeterministicArticle(candidate, verification, existingContext)
    };
  }

  const userPrompt = buildUserPrompt(candidate, verification, existingContext);
  const fallbackBase = buildDeterministicArticle(candidate, verification, existingContext);

  try {
    if (provider === "gemini") {
      const apiKey = process.env.GEMINI_API_KEY;
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await safeFetch(
        endpoint,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTIONS }] },
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            generationConfig: { temperature: 0.2, responseMimeType: "application/json" }
          })
        },
        2,
        30000
      );

      if (!res.ok) return { ok: false, error: `Gemini API HTTP ${res.status}` };
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) return { ok: false, error: "Empty Gemini response" };
      const parsed = parseJsonFromModel(text);
      return {
        ok: true,
        provider: `gemini:${model}`,
        article: {
          ...fallbackBase,
          ...parsed,
          lifecycleStage: fallbackBase.lifecycleStage,
          isComingSoon: fallbackBase.isComingSoon,
          isCorrection: fallbackBase.isCorrection
        }
      };
    }

    if (provider === "openai") {
      const apiKey = process.env.OPENAI_API_KEY;
      const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
      const res = await safeFetch(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: SYSTEM_INSTRUCTIONS },
              { role: "user", content: userPrompt }
            ]
          })
        },
        2,
        30000
      );

      if (!res.ok) return { ok: false, error: `OpenAI API HTTP ${res.status}` };
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content;
      if (!text) return { ok: false, error: "Empty OpenAI response" };
      const parsed = parseJsonFromModel(text);
      return {
        ok: true,
        provider: `openai:${model}`,
        article: {
          ...fallbackBase,
          ...parsed,
          lifecycleStage: fallbackBase.lifecycleStage,
          isComingSoon: fallbackBase.isComingSoon,
          isCorrection: fallbackBase.isCorrection
        }
      };
    }
  } catch (err) {
    return { ok: false, error: `AI provider error (${provider}): ${err.message}` };
  }

  return { ok: false, error: `Unsupported AI_PROVIDER: ${provider}` };
}

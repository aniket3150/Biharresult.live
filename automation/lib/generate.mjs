import { safeFetch } from "./utils.mjs";

const SYSTEM_INSTRUCTIONS = `You are the Senior Education & Exam Content Specialist for BiharResult.Live (an independent Pan-India education portal).
Generate a completely ORIGINAL, factual, student-first English article JSON from the provided verified facts.

STRICT RULES:
1. NEVER copy third-party paragraphs or competitor wording verbatim. Write fresh, clear, independent BiharResult.Live prose.
2. NEVER invent dates, vacancy counts, age limits, eligibility, or fees that are NOT present in the supplied facts. Only include fields genuinely present in the input.
3. NEVER present expected dates as confirmed official dates.
4. NEVER include HTML <script> tags, competitor names (e.g. SarkariResult.com.cm), ads, or promotional fluff.
5. Clearly cite the official conducting authority as the authoritative source.
6. Return ONLY valid JSON matching this exact schema:
{
  "title": "Clear SEO title (45-85 chars, no clickbait)",
  "metaDescription": "Unique meta description (125-158 chars)",
  "keywords": ["kw1", "kw2", "kw3", "kw4"],
  "status": "Active Update | Applications Open | Released | Exam Update",
  "badge": "Short 3-5 word badge",
  "intro": "2-3 clear sentences summarizing the official update",
  "noticeBox": "1-sentence high-priority status callout",
  "highlights": [["Label", "Verified Value"]],
  "importantDates": [["Event", "Confirmed Date"]],
  "applicationFee": [["Category", "Fee"]],
  "ageLimit": [["Rule", "Value"]],
  "vacancyDetails": [["Post / Category", "Details"]],
  "eligibility": ["Bullet point 1"],
  "selectionProcess": ["Stage 1"],
  "steps": ["Step 1", "Step 2", "Step 3"],
  "faqs": [{"q": "Question?", "a": "Concise factual answer."}]
}`;

function buildUserPrompt(candidate, verification) {
  const facts = candidate.extractedFacts || null;
  return JSON.stringify({
    task: "Write an original, factual article JSON for BiharResult.Live using ONLY verified facts below",
    discovery_metadata: {
      title: candidate.title,
      publishedDate: candidate.publishedDate,
      modifiedDate: candidate.modifiedDate || candidate.publishedDate,
      section: candidate.category,
      advtNo: candidate.advtNo || null
    },
    extracted_structured_facts: facts
      ? {
          totalVacancies: facts.totalVacancies || null,
          importantDates: facts.importantDates || [],
          applicationFee: facts.applicationFee || [],
          ageLimit: facts.ageLimit || [],
          ageAsOn: facts.ageAsOn || null,
          vacancyDetails: facts.vacancyDetails || [],
          eligibility: facts.eligibility || [],
          selectionProcess: facts.selectionProcess || []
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
  const cleaned = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  return JSON.parse(cleaned);
}

function buildDeterministicArticle(candidate, verification) {
  const org = verification.authority.name;
  const shortName = verification.authority.key;
  const orgDisplay = org.toLowerCase().includes(`(${shortName.toLowerCase()})`) || org.toLowerCase() === shortName.toLowerCase()
    ? org
    : `${org} (${shortName})`;
  const state = verification.authority.state || "All India";
  const facts = candidate.extractedFacts || {};

  const rawClean = String(candidate.title || "")
    .replace(/\s*[-–|:]\s*(apply online now|download pdf|complete guide|full notification|check now|last date today).*$/i, "")
    .trim();
  const cleanTitle =
    rawClean.length <= 95
      ? rawClean
      : rawClean
          .slice(0, 95)
          .replace(/\s+\S*$/, "")
          .replace(/\s+(?:to|of|for|in|on|by|and|the|a|an)$/i, "")
          .trim();

  const isResult = candidate.folder === "results";
  const isAdmit = candidate.folder === "admit-card";
  const isAnswer = candidate.folder === "answer-key";
  const isAdmission = candidate.folder === "admission";

  const status = isResult
    ? "Result Update"
    : isAdmit
      ? "Admit Card Update"
      : isAnswer
        ? "Answer Key Update"
        : isAdmission
          ? "Admission Update"
          : "Active Update";

  const actionVerb = isResult
    ? "check the official result and merit list"
    : isAdmit
      ? "download the official admit card and verify exam centre details"
      : isAnswer
        ? "download the official answer key and response sheet"
        : "read the official notification and submit the application form";

  const vacancyClause = facts.totalVacancies ? ` for ${facts.totalVacancies}` : "";
  const deadlineRow = (facts.importantDates || []).find(([k]) => /last date|deadline|closing/i.test(k));
  const deadlineClause = deadlineRow ? ` The notified closing date is ${deadlineRow[1]}.` : "";
  const eligSnippet =
    Array.isArray(facts.eligibility) && facts.eligibility.length
      ? ` Applicants should check the prescribed qualification (${facts.eligibility[0].slice(0, 110)}) before applying.`
      : "";

  const intro = isResult
    ? `${orgDisplay} has published the official result update for ${cleanTitle}. Candidates who appeared in this ${state === "All India" ? "all-India" : state} examination can review the verified status, download steps, and direct official result portal link below.`
    : isAdmit
      ? `Hall ticket and examination schedule details for ${cleanTitle} have been notified by ${orgDisplay}. Registered candidates across ${state === "All India" ? "India" : state} can verify exam dates, reporting instructions, and the official download portal below.`
      : isAnswer
        ? `${orgDisplay} has released the official answer key update for ${cleanTitle}. Candidates can verify provisional responses, calculate expected scores, and check objection window instructions through the official link below.`
        : isAdmission
          ? `Admission and entrance examination details for ${cleanTitle} are now available from ${orgDisplay}. Prospective applicants can check verified schedule highlights, eligibility criteria, and the official portal link below.${deadlineClause}`
          : `${orgDisplay} has invited applications under ${cleanTitle}${vacancyClause} for eligible candidates in ${state === "All India" ? "all Indian states" : state}.${deadlineClause}${eligSnippet}`;

  const highlights = [
    ["Issuing Authority", orgDisplay],
    ["Category", candidate.category],
    ["Region / Coverage", state],
    ...(facts.totalVacancies ? [["Total Vacancies", facts.totalVacancies]] : []),
    ...(candidate.advtNo ? [["Reference / Advt. No.", candidate.advtNo]] : []),
    ["Update Date", candidate.modifiedDate || candidate.publishedDate],
    ["Official Portal", verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl]
  ];

  const importantDates =
    Array.isArray(facts.importantDates) && facts.importantDates.length
      ? facts.importantDates
      : [
          ["Notice / Update Date", candidate.publishedDate],
          ["Official Schedule", "Refer to official notification PDF on the issuing portal"]
        ];

  const applicationFee = Array.isArray(facts.applicationFee) ? facts.applicationFee : [];
  const ageLimit = Array.isArray(facts.ageLimit) ? facts.ageLimit : [];
  const vacancyDetails = Array.isArray(facts.vacancyDetails) ? facts.vacancyDetails : [];
  const selectionProcess = Array.isArray(facts.selectionProcess) ? facts.selectionProcess : [];
  const eligibility =
    Array.isArray(facts.eligibility) && facts.eligibility.length
      ? facts.eligibility
      : [`Verify post-specific educational qualification, age limit, and relaxation rules directly in the official ${shortName} notification.`];

  const steps = [
    `Visit the official ${shortName} portal at ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl}.`,
    `Open the latest recruitment/examination notice for ${cleanTitle}.`,
    `Read the official notification PDF carefully to confirm eligibility, dates, and fee requirements.`,
    `Complete the online process using valid candidate credentials and save a copy of the confirmation receipt.`
  ];

  const faqs = [
    {
      q: `Where can I verify official details for ${cleanTitle}?`,
      a: `All official notices, dates, and direct links are published by ${org} on ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl}.`
    },
    {
      q: `Who is the conducting authority for this update?`,
      a: `This update is issued by ${org} (${shortName}) for eligible candidates (${state}).`
    },
    ...(facts.totalVacancies
      ? [
          {
            q: `How many vacancies are listed for ${cleanTitle}?`,
            a: `The recruitment notice lists ${facts.totalVacancies}. Confirm category-wise breakup in the official notification PDF.`
          }
        ]
      : []),
    {
      q: `Is BiharResult.Live an official government portal?`,
      a: `No. BiharResult.Live is an independent informational platform. Always confirm final deadlines and official notices on ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl}.`
    }
  ];

  return {
    title: cleanTitle,
    metaDescription: `${cleanTitle} — Verified ${shortName} (${state}) update with official links, dates, eligibility, and notification details on BiharResult.Live.`.slice(
      0,
      158
    ),
    keywords: [cleanTitle, `${shortName} 2026`, candidate.category, `${state} Exams`],
    status,
    badge: `${shortName} Official Update`,
    intro,
    noticeBox: `Official source verified (${verification.officialUrl}). Always confirm final dates, fees, and eligibility directly on the official ${shortName} portal.`,
    highlights,
    importantDates,
    applicationFee,
    ageLimit,
    ageAsOn: facts.ageAsOn || null,
    vacancyDetails,
    eligibility,
    selectionProcess,
    steps,
    faqs
  };
}

export async function generateArticle(candidate, verification) {
  const provider = (
    process.env.AI_PROVIDER ||
    (process.env.GEMINI_API_KEY ? "gemini" : process.env.OPENAI_API_KEY ? "openai" : "deterministic")
  ).toLowerCase();

  if (
    provider === "deterministic" ||
    (provider === "gemini" && !process.env.GEMINI_API_KEY) ||
    (provider === "openai" && !process.env.OPENAI_API_KEY)
  ) {
    return { ok: true, provider: "deterministic-template", article: buildDeterministicArticle(candidate, verification) };
  }

  const userPrompt = buildUserPrompt(candidate, verification);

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
    return { ok: true, provider: `gemini:${model}`, article: parseJsonFromModel(text) };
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
    return { ok: true, provider: `openai:${model}`, article: parseJsonFromModel(text) };
  }

  return { ok: false, error: `Unsupported AI_PROVIDER: ${provider}` };
}

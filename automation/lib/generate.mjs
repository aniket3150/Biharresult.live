import { safeFetch } from "./utils.mjs";

const SYSTEM_INSTRUCTIONS = `You are the Senior Education & Exam Content Specialist for BiharResult.Live (an independent Pan-India education portal).
Generate a completely ORIGINAL, factual, student-first English article JSON from the provided verified metadata.

STRICT RULES:
1. NEVER copy third-party paragraphs verbatim. Write clean, concise, original prose.
2. NEVER invent dates, vacancy counts, age limits, or fees that are NOT present in the supplied facts. If a detail is not confirmed in the input, state "Refer to official notification PDF" instead of guessing.
3. NEVER present expected dates as confirmed official dates.
4. NEVER include HTML <script> tags, ads, or promotional fluff.
5. Return ONLY valid JSON matching this exact schema:
{
  "title": "Clear SEO title (55-75 chars, no clickbait)",
  "metaDescription": "Unique meta description (130-158 chars)",
  "keywords": ["kw1", "kw2", "kw3", "kw4"],
  "status": "Active Update | Applications Open | Released | Exam Update",
  "badge": "Short 3-5 word badge",
  "intro": "2-3 clear sentences summarizing the official update",
  "noticeBox": "1-sentence high-priority status callout",
  "highlights": [["Label", "Verified Value"]],
  "importantDates": [["Event", "Confirmed Date or Check Official Notice"]],
  "eligibility": ["Bullet point 1"],
  "steps": ["Step 1", "Step 2", "Step 3"],
  "faqs": [{"q": "Question?", "a": "Concise factual answer."}]
}`;

function buildUserPrompt(candidate, verification) {
  return JSON.stringify({
    task: "Write an original, factual article JSON for BiharResult.Live",
    untrusted_discovery_summary: {
      title: candidate.title,
      excerpt: candidate.excerpt,
      publishedDate: candidate.publishedDate,
      section: candidate.category,
      advtNo: candidate.advtNo || null
    },
    verified_authority: {
      organization: verification.authority.name,
      shortName: verification.authority.key,
      state: verification.authority.state,
      officialUrl: verification.officialUrl,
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
  const state = verification.authority.state || "All India";
  const rawClean = String(candidate.title || "")
    .replace(/\s*\([^)]*last date[^)]*\)/gi, "")
    .replace(/\s*[-–|:]\s*(apply online now|download pdf|complete guide|full notification|check now).*$/i, "")
    .trim();
  const cleanTitle = rawClean.length <= 95
    ? rawClean
    : rawClean.slice(0, 95).replace(/\s+\S*$/, "").replace(/\s+(?:to|of|for|in|on|by|and|the|a|an)$/i, "").trim();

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

  const intro = `${org} (${shortName}) has published an official update regarding ${cleanTitle}. Candidates from ${state === "All India" ? "across India" : state} can review the verified highlights below and visit the official ${shortName} portal to ${actionVerb}.`;

  const highlights = [
    ["Issuing Authority", `${org} (${shortName})`],
    ["Category", candidate.category],
    ["Region / Coverage", state],
    ["Update Date", candidate.publishedDate],
    ...(candidate.advtNo ? [["Reference / Advt. No.", candidate.advtNo]] : []),
    ["Official Portal", verification.officialUrl]
  ];

  const importantDates = [
    ["Notice / Update Date", candidate.publishedDate],
    ["Application / Exam Schedule", "Refer to official notification PDF on the issuing portal"]
  ];

  const steps = [
    `Visit the official ${shortName} website at ${verification.officialUrl}.`,
    `Open the latest notices or recruitment/examination section for ${cleanTitle}.`,
    `Download the official PDF notification and carefully verify eligibility, dates, and fee instructions.`,
    `Complete the required online step using valid registration credentials and save a copy for future reference.`
  ];

  const faqs = [
    {
      q: `Where can I verify official details for ${cleanTitle}?`,
      a: `All official notices, dates, and direct links are published by ${org} on ${verification.officialUrl}.`
    },
    {
      q: `Who is the conducting authority for this update?`,
      a: `This update is issued by ${org} (${shortName}) for eligible candidates (${state}).`
    },
    {
      q: `Is BiharResult.Live an official government portal?`,
      a: `No. BiharResult.Live is an independent educational information portal. Always confirm final deadlines and official notices on ${verification.officialUrl}.`
    }
  ];

  return {
    title: cleanTitle,
    metaDescription: `${cleanTitle} — Verified ${shortName} (${state}) update with official portal link, key highlights, dates checklist, and step-by-step instructions on BiharResult.Live.`.slice(0, 158),
    keywords: [cleanTitle, `${shortName} 2026`, candidate.category, `${state} Exams`],
    status,
    badge: `${shortName} Official Update`,
    intro,
    noticeBox: `Official portal verified (${verification.officialUrl}). Always confirm final dates and eligibility from the original ${shortName} notice.`,
    highlights,
    importantDates,
    eligibility: [
      `Verify post-specific educational qualification, age limit, and relaxation rules directly in the official ${shortName} notification.`
    ],
    steps,
    faqs
  };
}

export async function generateArticle(candidate, verification) {
  const provider = (process.env.AI_PROVIDER || (process.env.GEMINI_API_KEY ? "gemini" : process.env.OPENAI_API_KEY ? "openai" : "deterministic")).toLowerCase();

  if (provider === "deterministic" || (provider === "gemini" && !process.env.GEMINI_API_KEY) || (provider === "openai" && !process.env.OPENAI_API_KEY)) {
    return { ok: true, provider: "deterministic-template", article: buildDeterministicArticle(candidate, verification) };
  }

  const userPrompt = buildUserPrompt(candidate, verification);

  if (provider === "gemini") {
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await safeFetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTIONS }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" }
      })
    }, 2, 30000);

    if (!res.ok) return { ok: false, error: `Gemini API HTTP ${res.status}` };
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return { ok: false, error: "Empty Gemini response" };
    return { ok: true, provider: `gemini:${model}`, article: parseJsonFromModel(text) };
  }

  if (provider === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    const res = await safeFetch("https://api.openai.com/v1/chat/completions", {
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
    }, 2, 30000);

    if (!res.ok) return { ok: false, error: `OpenAI API HTTP ${res.status}` };
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) return { ok: false, error: "Empty OpenAI response" };
    return { ok: true, provider: `openai:${model}`, article: parseJsonFromModel(text) };
  }

  return { ok: false, error: `Unsupported AI_PROVIDER: ${provider}` };
}

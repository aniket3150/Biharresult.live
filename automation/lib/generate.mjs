import { safeFetch } from "./utils.mjs";

const SYSTEM_INSTRUCTIONS = `You are the Senior Education & Exam Content Specialist for BiharResult.Live (an independent Pan-India education portal).
Generate a completely ORIGINAL, factual, student-first article JSON from the provided verified facts.
Keep the post title and headings in clean English, and write the intro, noticeBox, steps, and FAQ answers in clear, natural Hinglish (simple Hindi + English mix) so Bihar, UP, and Pan-India students can understand everything easily.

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

  const vacancyClause = facts.totalVacancies ? ` (${facts.totalVacancies})` : "";
  const deadlineRow = (facts.importantDates || []).find(([k]) => /last date|deadline|closing/i.test(k));
  const deadlineClause = deadlineRow ? ` Apply karne ki last date ${deadlineRow[1]} hai.` : "";
  const eligSnippet =
    Array.isArray(facts.eligibility) && facts.eligibility.length
      ? ` Form bharne se pehle qualification (${facts.eligibility[0].slice(0, 110)}) zaroor check kar lein.`
      : "";

  const intro = isResult
    ? `${orgDisplay} ne ${cleanTitle} ka official result update jaari kar diya hai. Jo candidates is ${state === "All India" ? "All-India" : state} exam mein shaamil hue the, wo neeche diye gaye steps aur direct official portal link se apna result aur merit list check kar sakte hain.`
    : isAdmit
      ? `${orgDisplay} ne ${cleanTitle} ke liye Admit Card / Exam Schedule notice jaari kar diya hai. Registered candidates neeche exam date, zaroori instructions aur direct official download link check kar sakte hain.`
      : isAnswer
        ? `${orgDisplay} ne ${cleanTitle} ki official Answer Key jaari kar di hai. Candidates neeche diye gaye official link se apna response sheet check kar sakte hain aur objection rules dekh sakte hain.`
        : isAdmission
          ? `${orgDisplay} dwara ${cleanTitle} ke admission / entrance exam ka official update jaari kiya gaya hai. Interested students neeche important dates, eligibility aur official apply link check kar sakte hain.${deadlineClause}`
          : `${orgDisplay} ne ${cleanTitle}${vacancyClause} ke liye online applications invite kiye hain (${state === "All India" ? "All India" : state} candidates ke liye).${deadlineClause}${eligSnippet}`;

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
    `Sabse pehle ${shortName} ke official portal ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl} par jayein.`,
    `Homepage par ${cleanTitle} ka latest recruitment / exam link kholein.`,
    `Official notification PDF ko dhyan se padhein aur apni eligibility, last date aur application fee confirm karein.`,
    `Sahi details aur documents ke saath online process poora karein aur confirmation receipt ka printout save rakh lein.`
  ];

  const faqs = [
    {
      q: `Where can I verify official details for ${cleanTitle}?`,
      a: `Saari official notices, dates aur direct links ${org} ke official portal ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl} par available hain.`
    },
    {
      q: `Who is the conducting authority for this update?`,
      a: `Yeh official update ${org} (${shortName}) dwara ${state} candidates ke liye jaari kiya gaya hai.`
    },
    ...(facts.totalVacancies
      ? [
          {
            q: `How many vacancies are listed for ${cleanTitle}?`,
            a: `Is recruitment notice mein ${facts.totalVacancies} hain. Category-wise breakup ke liye official notification PDF zaroor dekhein.`
          }
        ]
      : []),
    {
      q: `Is BiharResult.Live an official government portal?`,
      a: `Nahi. BiharResult.Live ek independent informational portal hai. Final dates aur official notice hamesha ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl} par verify karein.`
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
    noticeBox: `Zaroori Soochna: Official source verified (${verification.officialUrl}). Final dates, fee aur eligibility hamesha ${shortName} ke official portal par zaroor confirm karein.`,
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

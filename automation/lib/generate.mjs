import { safeFetch } from "./utils.mjs";

const SYSTEM_INSTRUCTIONS = `You are the Senior Education & Exam Content Specialist for BiharResult.Live (an independent Pan-India education portal).
Generate a completely ORIGINAL, factual, student-first article JSON from the provided verified facts.
Keep the post title and headings in clean English, and write the intro, noticeBox, eligibility notes, selectionProcess summary, steps, and FAQ answers in clear, natural Hindi (Devanagari script — हिन्दी) mixed with standard English exam terms so Bihar, UP, and Pan-India students can understand everything easily.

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
  const deadlineClause = deadlineRow ? ` आवेदन की अंतिम तिथि ${deadlineRow[1]} है।` : "";
  const eligSnippet =
    Array.isArray(facts.eligibility) && facts.eligibility.length
      ? ` आवेदन से पहले शैक्षणिक योग्यता (${facts.eligibility[0].slice(0, 110)}) अवश्य जाँचें।`
      : "";

  const intro = isResult
    ? `${orgDisplay} ने ${cleanTitle} का आधिकारिक परिणाम (Result) जारी कर दिया है। इस ${state === "All India" ? "All-India" : state} परीक्षा में शामिल हुए अभ्यर्थी नीचे दिए गए चरणों और आधिकारिक लिंक के माध्यम से अपना रिजल्ट व मेरिट सूची देख सकते हैं।`
    : isAdmit
      ? `${orgDisplay} द्वारा ${cleanTitle} का एडमिट कार्ड (Hall Ticket) व परीक्षा कार्यक्रम जारी कर दिया गया है। पंजीकृत अभ्यर्थी नीचे परीक्षा तिथि, महत्वपूर्ण निर्देश और आधिकारिक डाउनलोड लिंक देख सकते हैं।`
      : isAnswer
        ? `${orgDisplay} ने ${cleanTitle} की आधिकारिक उत्तर कुंजी (Answer Key) जारी कर दी है। अभ्यर्थी नीचे दिए गए लिंक से अपने उत्तरों का मिलान कर सकते हैं और आपत्ति (Objection) दर्ज करने की प्रक्रिया देख सकते हैं।`
        : isAdmission
          ? `${orgDisplay} द्वारा ${cleanTitle} के प्रवेश/प्रवेश परीक्षा से संबंधित आधिकारिक सूचना जारी कर दी गई है। इच्छुक छात्र नीचे महत्वपूर्ण तिथियाँ, पात्रता मानदंड और आधिकारिक आवेदन लिंक देख सकते हैं।${deadlineClause}`
          : `${orgDisplay} ने योग्य अभ्यर्थियों के लिए ${cleanTitle}${vacancyClause} हेतु ऑनलाइन आवेदन आमंत्रित किए हैं। पात्र उम्मीदवार नीचे महत्वपूर्ण तिथियाँ, पात्रता मानदंड, चयन प्रक्रिया और आधिकारिक आवेदन लिंक देख सकते हैं।${deadlineClause}${eligSnippet}`;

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
      : [`पद के अनुसार शैक्षणिक योग्यता (Qualification), आयु सीमा (Age Limit) और आरक्षित वर्ग की छूट (पात्रता मानदंड) की पुष्टि ${shortName} के आधिकारिक नोटिफिकेशन में अवश्य करें।`];

  const steps = [
    `सबसे पहले ${shortName} के आधिकारिक पोर्टल ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl} पर जाएँ।`,
    `होमपेज पर ${cleanTitle} से संबंधित नवीनतम लिंक खोलें।`,
    `आधिकारिक नोटिफिकेशन PDF को ध्यान से पढ़ें और पात्रता मानदंड, अंतिम तिथि व शुल्क की पुष्टि करें।`,
    `अपनी सही जानकारी व दस्तावेजों के साथ ऑनलाइन प्रक्रिया पूरी करें और भविष्य के लिए प्रिंटआउट सुरक्षित रखें।`
  ];

  const faqs = [
    {
      q: `Where can I verify official details for ${cleanTitle}?`,
      a: `सभी आधिकारिक सूचनाएँ, तिथियाँ और सीधे लिंक ${org} की आधिकारिक वेबसाइट ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl} पर प्रकाशित किए जाते हैं।`
    },
    {
      q: `Who is the conducting authority for this update?`,
      a: `यह आधिकारिक अपडेट ${org} (${shortName}) द्वारा योग्य अभ्यर्थियों (${state}) के लिए जारी किया गया है।`
    },
    ...(facts.totalVacancies
      ? [
          {
            q: `How many vacancies are listed for ${cleanTitle}?`,
            a: `इस भर्ती अधिसूचना में कुल ${facts.totalVacancies} हैं। श्रेणी-वार विवरण के लिए आधिकारिक नोटिफिकेशन PDF देखें।`
          }
        ]
      : []),
    {
      q: `Is BiharResult.Live an official government portal?`,
      a: `नहीं। BiharResult.Live एक स्वतंत्र सूचना पोर्टल है। अंतिम तिथियों और आधिकारिक सूचनाओं की पुष्टि सदैव ${verification.verifiedLinks?.officialWebsiteUrl || verification.officialUrl} पर करें।`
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
    noticeBox: `महत्वपूर्ण सूचना: आधिकारिक स्रोत सत्यापित (${verification.officialUrl})। आवेदन या डाउनलोड करने से पहले अंतिम तिथि, शुल्क और पात्रता मानदंड की पुष्टि ${shortName} के आधिकारिक पोर्टल पर अवश्य करें।`,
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

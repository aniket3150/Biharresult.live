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

export async function generateArticle(candidate, verification) {
  const provider = (process.env.AI_PROVIDER || (process.env.GEMINI_API_KEY ? "gemini" : process.env.OPENAI_API_KEY ? "openai" : "none")).toLowerCase();

  if (provider === "none") {
    return { ok: false, error: "No AI API key configured (set GEMINI_API_KEY or OPENAI_API_KEY in GitHub Secrets)" };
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

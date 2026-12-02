import { decodeHtml, extractAdvtNo, safeFetch } from "./utils.mjs";
import { findAll, findFirst, parseHtml, resolveUrl, textOf } from "./app-feed-parse.mjs";

const robotsCache = new Map();

const IGNORED_DOMAINS = [
  "sarkariresult.com.cm",
  "whatsapp.com",
  "t.me",
  "telegram.me",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "play.google.com",
  "apps.apple.com",
  "news.google.com",
  "google.com",
  "googlesyndication.com",
  "doubleclick.net",
  "schema.org",
  "w3.org"
];

const BOILERPLATE_LINE = /\b(sarkariresult|sarkari result|join our whatsapp|join our telegram|you may also check|download .* app|preferred source|follow now|candidates are advised to confirm)\b/i;

function cleanText(str) {
  return decodeHtml(str)
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Check robots.txt for a given origin and pathname.
 * Respects User-agent: * Disallow rules strictly.
 */
export async function checkRobotsAllowed(targetUrl) {
  let u;
  try {
    u = new URL(targetUrl);
  } catch {
    return { allowed: false, reason: "Invalid URL" };
  }

  const origin = u.origin;
  if (!robotsCache.has(origin)) {
    try {
      const res = await safeFetch(`${origin}/robots.txt`, {}, 1, 10000);
      if (res.status === 404) {
        robotsCache.set(origin, { disallows: [] });
      } else if (!res.ok) {
        robotsCache.set(origin, { disallows: ["/"], reason: `robots.txt HTTP ${res.status}` });
      } else {
        const text = await res.text();
        const disallows = [];
        let inWildcard = false;
        for (const rawLine of text.split(/\r?\n/)) {
          const line = rawLine.replace(/#.*$/, "").trim();
          if (!line) continue;
          const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
          if (!m) continue;
          const key = m[1].toLowerCase();
          const val = m[2].trim();
          if (key === "user-agent") {
            inWildcard = val === "*";
          } else if (inWildcard && key === "disallow" && val) {
            disallows.push(val);
          }
        }
        robotsCache.set(origin, { disallows });
      }
    } catch (err) {
      robotsCache.set(origin, { disallows: ["/"], reason: `robots.txt fetch error: ${err.message}` });
    }
  }

  const rules = robotsCache.get(origin);
  if (rules.reason) return { allowed: false, reason: rules.reason };
  for (const rule of rules.disallows) {
    if (rule === "/" || u.pathname.startsWith(rule)) {
      return { allowed: false, reason: `Disallowed by robots.txt (${rule})` };
    }
  }
  return { allowed: true };
}

/** Detect anti-bot / CAPTCHA / rate-limit blocks so we stop politely without bypassing. */
export function detectAccessRestriction(res, bodyText = "") {
  if (res.status === 403 || res.status === 429 || res.status === 503) {
    return `HTTP ${res.status} access restriction or rate limit`;
  }
  const sample = bodyText.slice(0, 4000);
  if (
    /cf-turnstile|challenges\.cloudflare\.com|just a moment\.\.\.|verify you are human|g-recaptcha|hcaptcha/i.test(
      sample
    )
  ) {
    return "Anti-bot or CAPTCHA challenge detected";
  }
  return null;
}

function isIgnoredHost(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return IGNORED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return true;
  }
}

function splitKeyValue(line) {
  const m = line.match(/^([^:–-]{2,65})\s*[:–]\s*(.+)$/);
  if (!m) return null;
  const key = m[1].trim();
  const val = m[2].trim();
  if (!key || !val || BOILERPLATE_LINE.test(key) || BOILERPLATE_LINE.test(val)) return null;
  return [key, val];
}

function extractListLines(container) {
  const lines = [];
  for (const li of findAll(container, (n) => n.tag === "li")) {
    // Skip parent <li> that wraps nested <ul> so we keep leaf items cleanly
    if (findFirst(li, (c) => c.tag === "ul" || c.tag === "ol")) {
      const direct = li.children
        .filter((c) => c.tag !== "ul" && c.tag !== "ol")
        .map(textOf)
        .join(" ");
      const t = cleanText(direct);
      if (t && !BOILERPLATE_LINE.test(t) && !/[\u0900-\u097F]/.test(t)) lines.push(t);
    } else {
      const t = cleanText(textOf(li));
      if (t && !BOILERPLATE_LINE.test(t) && !/[\u0900-\u097F]/.test(t)) lines.push(t);
    }
  }
  return [...new Set(lines)];
}

/**
 * Extract strictly factual, non-copyrighted structured metadata from a public
 * SarkariResult.com.cm post HTML page. Never copies competitor prose or branding.
 */
export function extractSarkariResultFacts(html, pageUrl) {
  const dom = parseHtml(html);
  const main =
    findFirst(dom, (n) => n.tag === "main") ||
    findFirst(dom, (n) => n.tag === "article") ||
    dom;

  const facts = {
    importantDates: [],
    applicationFee: [],
    ageLimit: [],
    ageAsOn: null,
    totalVacancies: null,
    vacancyDetails: [],
    eligibility: [],
    selectionProcess: [],
    officialLinks: {
      applyUrl: null,
      notificationPdfUrl: null,
      admitCardUrl: null,
      resultUrl: null,
      answerKeyUrl: null,
      officialWebsiteUrl: null,
      allCandidates: []
    },
    advtNo: null
  };

  // 1. Inspect GenerateBlocks containers by their heading label
  const containers = findAll(main, (n) => n.tag === "div" && (n.attrs?.class || "").includes("gb-container"));
  for (const box of containers) {
    const heading = box.children.find((c) => c.tag && /^h[2-6]$/.test(c.tag));
    if (!heading) continue;
    const hText = cleanText(textOf(heading));
    const hLower = hText.toLowerCase();

    if (hLower.includes("important dates") && !facts.importantDates.length) {
      for (const line of extractListLines(box)) {
        const kv = splitKeyValue(line);
        if (kv) facts.importantDates.push(kv);
      }
    } else if (hLower.includes("application fee") && !facts.applicationFee.length) {
      const payModes = [];
      for (const line of extractListLines(box)) {
        if (/^(debit card|credit card|internet banking|net banking|imps|upi|cash card|mobile wallet|e-challan)/i.test(line)) {
          payModes.push(line);
          continue;
        }
        if (/you can make the payment|payment mode/i.test(line)) continue;
        const kv = splitKeyValue(line);
        if (kv) facts.applicationFee.push(kv);
      }
      if (payModes.length) {
        facts.applicationFee.push(["Payment Mode", payModes.join(", ")]);
      }
    } else if (hLower.includes("age limit") && !facts.ageLimit.length) {
      const asOn = hText.match(/as on\s+([0-9]{1,2}\s+[a-z]+\s+[0-9]{4}|[0-9]{2}[-/][0-9]{2}[-/][0-9]{4})/i);
      if (asOn) facts.ageAsOn = asOn[1].trim();
      for (const line of extractListLines(box)) {
        const kv = splitKeyValue(line);
        if (kv) facts.ageLimit.push(kv);
        else if (/relaxation/i.test(line) && line.length <= 160) {
          facts.ageLimit.push(["Age Relaxation", "As per official recruitment rules"]);
        }
      }
    } else if (hLower === "total post" || hLower === "total posts" || hLower === "total vacancy") {
      const raw = cleanText(textOf(box)).replace(hText, "").trim();
      const postMatch = raw.match(/\b(\d[\d,]*\s*(?:posts?|vacancies)?)\b/i);
      if (postMatch && !facts.totalVacancies) facts.totalVacancies = postMatch[1].trim();
    }
  }

  // 2. Inspect tables for Vacancy/Eligibility, Mode of Selection, and Important Links
  const seenLinkUrls = new Set();
  for (const table of findAll(main, (n) => n.tag === "table")) {
    const tableText = cleanText(textOf(table));
    if (BOILERPLATE_LINE.test(tableText) && !/apply online|official notification|official website|admit card|result|answer key/i.test(tableText)) {
      continue;
    }

    const trs = findAll(table, (n) => n.tag === "tr");
    const parsedRows = trs
      .map((tr) =>
        tr.children
          .filter((c) => c.tag === "td" || c.tag === "th")
          .map((cell) => ({
            text: cleanText(textOf(cell)),
            links: findAll(cell, (a) => a.tag === "a")
              .map((a) => ({
                text: cleanText(textOf(a)),
                url: resolveUrl(a.attrs?.href, pageUrl)
              }))
              .filter((l) => l.url && !isIgnoredHost(l.url))
          }))
      )
      .filter((r) => r.length > 0);

    if (!parsedRows.length) continue;

    // Mode of Selection table
    if (/mode of selection|selection process/i.test(parsedRows[0][0]?.text || "")) {
      for (let i = 1; i < parsedRows.length; i++) {
        for (const cell of parsedRows[i]) {
          for (const part of cell.text.split(/[•\n]/).map((s) => s.trim()).filter(Boolean)) {
            if (!BOILERPLATE_LINE.test(part) && part.length <= 160) facts.selectionProcess.push(part);
          }
        }
      }
      continue;
    }

    // Vacancy & Eligibility table
    if (
      parsedRows[0].length >= 2 &&
      /post name|trade|branch|category/i.test(parsedRows[0][0].text) &&
      /eligibility|qualification|total|post/i.test(parsedRows[0].map((c) => c.text).join(" "))
    ) {
      for (let i = 1; i < parsedRows.length && facts.vacancyDetails.length < 15; i++) {
        const rowTexts = parsedRows[i].map((c) => c.text).filter(Boolean);
        if (rowTexts.length >= 2 && !BOILERPLATE_LINE.test(rowTexts.join(" "))) {
          facts.vacancyDetails.push(rowTexts.slice(0, 3));
          const eligCell = rowTexts[rowTexts.length - 1];
          if (eligCell.length > 15 && eligCell.length <= 260 && !/^\d+$/.test(eligCell)) {
            facts.eligibility.push(`${rowTexts[0]}: ${eligCell}`);
          }
        }
      }
      continue;
    }

    // Important Links table rows (strictly 2-column label + outbound official link, skip narrative blocks)
    for (const row of parsedRows) {
      if (row.length < 2) continue;
      const label = row[0]?.text || "";
      if (label.length > 90) continue;
      const rowLinks = row.flatMap((c) => c.links);
      for (const link of rowLinks) {
        if (seenLinkUrls.has(link.url)) continue;
        seenLinkUrls.add(link.url);
        const combined = `${label} ${link.text}`.toLowerCase();
        const isPdf = /\.pdf(\?|#|$)/i.test(link.url);

        facts.officialLinks.allCandidates.push({ label: label || link.text, url: link.url, isPdf });

        if (!facts.officialLinks.applyUrl && /\b(apply online|registration|login|fill form|online form)\b/i.test(combined)) {
          facts.officialLinks.applyUrl = link.url;
        } else if (
          (/\b(notification|notice|advertisement|advt|brochure|syllabus)\b/i.test(combined) || isPdf) &&
          (!facts.officialLinks.notificationPdfUrl || (isPdf && !/\.pdf(\?|#|$)/i.test(facts.officialLinks.notificationPdfUrl)))
        ) {
          facts.officialLinks.notificationPdfUrl = link.url;
        } else if (!facts.officialLinks.admitCardUrl && /\b(admit card|hall ticket|exam city|call letter)\b/i.test(combined)) {
          facts.officialLinks.admitCardUrl = link.url;
        } else if (!facts.officialLinks.resultUrl && /\b(result|merit list|score ?card|cut ?off)\b/i.test(combined)) {
          facts.officialLinks.resultUrl = link.url;
        } else if (!facts.officialLinks.answerKeyUrl && /\b(answer key|response sheet)\b/i.test(combined)) {
          facts.officialLinks.answerKeyUrl = link.url;
        } else if (!facts.officialLinks.officialWebsiteUrl && /\b(official website|official portal)\b/i.test(combined)) {
          facts.officialLinks.officialWebsiteUrl = link.url;
        }
      }
    }
  }

  // Fallback: collect any remaining outbound official anchor in <main>
  for (const a of findAll(main, (n) => n.tag === "a")) {
    const url = resolveUrl(a.attrs?.href, pageUrl);
    if (!url || isIgnoredHost(url) || seenLinkUrls.has(url)) continue;
    seenLinkUrls.add(url);
    facts.officialLinks.allCandidates.push({
      label: cleanText(textOf(a)) || "Official Portal",
      url,
      isPdf: /\.pdf(\?|#|$)/i.test(url)
    });
  }

  if (!facts.officialLinks.officialWebsiteUrl && facts.officialLinks.allCandidates.length) {
    facts.officialLinks.officialWebsiteUrl = facts.officialLinks.allCandidates[0].url;
  }

  const fullText = cleanText(textOf(main));
  facts.advtNo = extractAdvtNo(fullText);
  facts.eligibility = [...new Set(facts.eligibility)].slice(0, 8);
  facts.selectionProcess = [...new Set(facts.selectionProcess)].slice(0, 6);

  return facts;
}

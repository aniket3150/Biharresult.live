import { safeFetch, decodeHtml, sleep, extractAdvtNo, slugify } from "./utils.mjs";
import { checkRobotsAllowed, detectAccessRestriction, extractSarkariResultFacts } from "./sarkariresult-extract.mjs";

const EXCLUDE_PATTERN = /\b(loan|money earning|business|festival|biography|full form|kaise kamaye|dream11|ipl|horoscope|rashifal|about us|contact us|privacy policy|disclaimer|home|archive|gallery|tender|outsourcing|sewayojan)\b/i;
const EXAM_RELEVANT_PATTERN = /\b(recruitment|vacancy|result|admit card|answer key|admission|notification|exam date|merit list|cut off|scholarship|syllabus|hall ticket|date sheet|counselling|scorecard|corrigendum|shortlist|interview|advt|online form|apprentice|dv |tier|pre |mains)\b/i;
const YEAR_OR_ACTION_PATTERN = /\b(2025|2026|2027|advt\.?|cen\s*\d+|notice|result|admit card|answer key|merit list|recruitment|vacancy|apply|date sheet|hall ticket|online form)\b/i;

function inferSection(title, wpCategoryIds = []) {
  const t = title.toLowerCase();
  const hasCat = (id) => Array.isArray(wpCategoryIds) && wpCategoryIds.includes(id);

  if (t.includes("scholarship") || t.includes("kanya utthan") || t.includes("medhasoft") || hasCat(9)) {
    return { folder: "scholarships", category: "Scholarships", breadcrumbName: "Scholarships", breadcrumbUrl: "scholarships.html" };
  }
  if (t.includes("yojana") || t.includes("yojna") || t.includes("pm kisan") || t.includes("ayushman") || hasCat(8)) {
    return { folder: "sarkari-yojana", category: "Sarkari Yojana", breadcrumbName: "Scholarships", breadcrumbUrl: "scholarships.html" };
  }
  if (t.includes("answer key") || hasCat(4)) {
    return { folder: "answer-key", category: "Answer Key", breadcrumbName: "Answer Key", breadcrumbUrl: "answer-key.html" };
  }
  if (t.includes("admit card") || t.includes("hall ticket") || t.includes("exam city") || hasCat(3)) {
    return { folder: "admit-card", category: "Admit Card", breadcrumbName: "Admit Card", breadcrumbUrl: "admit-card.html" };
  }
  if (t.includes("result") || t.includes("merit list") || t.includes("scorecard") || hasCat(6)) {
    return { folder: "results", category: "Result", breadcrumbName: "Latest Result", breadcrumbUrl: "latest-result.html" };
  }
  if (t.includes("admission") || t.includes("counselling") || t.includes("entrance") || hasCat(2)) {
    return { folder: "admission", category: "Admission", breadcrumbName: "Admissions", breadcrumbUrl: "admission.html" };
  }
  if (t.includes("syllabus") || hasCat(10)) {
    return { folder: "syllabus", category: "Syllabus", breadcrumbName: "Syllabus", breadcrumbUrl: "syllabus.html" };
  }
  if (t.includes("university") || t.includes("semester") || t.includes("ignou") || t.includes("lnmu") || t.includes("patliputra")) {
    return { folder: "university", category: "University", breadcrumbName: "University", breadcrumbUrl: "university.html" };
  }
  return { folder: "jobs", category: "Latest Jobs", breadcrumbName: "Latest Jobs", breadcrumbUrl: "latest-jobs.html" };
}

export async function discoverUpdates(config, state) {
  const candidates = [];
  const seenSlugs = new Set();
  const seenUrls = new Set();
  const sourceReport = [];

  const pushUnique = (cand) => {
    const u = String(cand.sourceUrl || "").toLowerCase().replace(/\/+$/, "");
    if (!cand.slug || seenSlugs.has(cand.slug) || seenUrls.has(u)) return false;
    seenSlugs.add(cand.slug);
    seenUrls.add(u);
    candidates.push(cand);
    return true;
  };

  for (const src of config.sources.filter((s) => s.enabled)) {
    const nowIso = new Date().toISOString();
    const stat = state.sourceStats[src.id] || { lastChecked: null, lastSuccess: null, errorCount: 0 };
    stat.lastChecked = nowIso;

    try {
      if (src.respectRobotsTxt) {
        const robots = await checkRobotsAllowed(src.url);
        if (!robots.allowed) {
          throw new Error(`Skipped per robots.txt: ${robots.reason}`);
        }
      }

      const fetchUrl =
        src.type === "sarkariresult-wp" && process.env.WP_PER_PAGE
          ? src.url.replace(/per_page=\d+/, `per_page=${Number(process.env.WP_PER_PAGE)}`)
          : src.url;
      const res = await safeFetch(fetchUrl);
      const restriction = detectAccessRestriction(res);
      if (restriction) throw new Error(restriction);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      if (src.type === "sarkariresult-wp") {
        const items = await res.json();
        const maxDetails = Number(process.env.MAX_DETAIL_FETCHES || src.maxDetailFetches || 6);
        let kept = 0;
        let detailFetches = 0;

        for (const item of items) {
          const title = decodeHtml(item?.title?.rendered || item?.title || "");
          const link = item?.link || "";
          if (!title || !link || EXCLUDE_PATTERN.test(title) || !EXAM_RELEVANT_PATTERN.test(title)) continue;

          const sec = inferSection(title, item.categories || []);
          let extractedFacts = null;

          if (detailFetches < maxDetails) {
            const pageRobots = await checkRobotsAllowed(link);
            if (pageRobots.allowed) {
              try {
                if (detailFetches > 0 && src.rateLimitMs) await sleep(src.rateLimitMs);
                const pageRes = await safeFetch(link, {}, 1, 15000);
                const pageHtml = await pageRes.text();
                const pageBlock = detectAccessRestriction(pageRes, pageHtml);
                if (pageBlock) {
                  // Stop further detail fetches politely if source rate-limits or challenges
                  detailFetches = maxDetails;
                } else if (pageRes.ok) {
                  extractedFacts = extractSarkariResultFacts(pageHtml, link);
                }
              } catch {
                // Keep discovery metadata even if detail fetch timed out; verification gate will handle it safely
              }
              detailFetches++;
            }
          }

          const advtNo = extractedFacts?.advtNo || extractAdvtNo(title);
          const bestOfficialHint =
            extractedFacts?.officialLinks?.notificationPdfUrl ||
            extractedFacts?.officialLinks?.applyUrl ||
            extractedFacts?.officialLinks?.admitCardUrl ||
            extractedFacts?.officialLinks?.resultUrl ||
            extractedFacts?.officialLinks?.officialWebsiteUrl ||
            null;

          if (
            pushUnique({
              sourceId: src.id,
              sourceName: src.name,
              sourceUrl: link,
              officialUrlHint: bestOfficialHint,
              title,
              slug: slugify(item.slug || title),
              publishedDate: String(item.date || nowIso).slice(0, 10),
              modifiedDate: String(item.modified || item.date || nowIso).slice(0, 10),
              excerpt: `${title} — discovered via ${src.name} (pending official verification)`,
              advtNo,
              extractedFacts,
              ...sec
            })
          ) {
            kept++;
          }
        }
        stat.lastSuccess = nowIso;
        stat.lastError = null;
        sourceReport.push({ id: src.id, name: src.name, status: "OK", discovered: kept });
      } else if (src.type === "wp-json") {
        const items = await res.json();
        let kept = 0;
        for (const item of items) {
          const title = decodeHtml(item?.title?.rendered || item?.title || "");
          const excerpt = decodeHtml(item?.excerpt?.rendered || item?.excerpt || "");
          if (!title || EXCLUDE_PATTERN.test(title) || !EXAM_RELEVANT_PATTERN.test(`${title} ${excerpt}`)) continue;

          const sec = inferSection(title);
          if (
            pushUnique({
              sourceId: src.id,
              sourceName: src.name,
              sourceUrl: item.link || `https://biharhelp.in/${item.slug}/`,
              title,
              slug: slugify(item.slug || title),
              publishedDate: String(item.date || nowIso).slice(0, 10),
              modifiedDate: String(item.modified || item.date || nowIso).slice(0, 10),
              excerpt: excerpt.slice(0, 500),
              advtNo: extractAdvtNo(`${title} ${excerpt}`),
              ...sec
            })
          ) {
            kept++;
          }
        }
        stat.lastSuccess = nowIso;
        stat.lastError = null;
        sourceReport.push({ id: src.id, name: src.name, status: "OK", discovered: kept });
      } else {
        // Official HTML notice check (lightweight health + anchor discovery)
        const html = await res.text();
        const links = [...html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];
        let kept = 0;
        for (const m of links) {
          const text = decodeHtml(m[2]);
          if (text.length < 28 || text.length > 180) continue;
          if (!EXAM_RELEVANT_PATTERN.test(text) || !YEAR_OR_ACTION_PATTERN.test(text) || EXCLUDE_PATTERN.test(text)) continue;
          let href = m[1].trim();
          if (href.startsWith("javascript:") || href.startsWith("#")) continue;
          try {
            href = new URL(href, src.url).toString();
          } catch {
            continue;
          }
          const sec = inferSection(text);
          if (
            pushUnique({
              sourceId: src.id,
              sourceName: src.name,
              sourceUrl: href,
              officialUrlHint: href,
              title: text,
              slug: slugify(text),
              publishedDate: nowIso.slice(0, 10),
              modifiedDate: nowIso.slice(0, 10),
              excerpt: text,
              advtNo: extractAdvtNo(text),
              ...sec
            })
          ) {
            kept++;
          }
          if (kept >= 5) break;
        }
        stat.lastSuccess = nowIso;
        stat.lastError = null;
        sourceReport.push({ id: src.id, name: src.name, status: "OK", discovered: kept });
      }
    } catch (err) {
      stat.errorCount = (stat.errorCount || 0) + 1;
      stat.lastError = String(err.message || err);
      sourceReport.push({ id: src.id, name: src.name, status: "FAILED", error: stat.lastError, discovered: 0 });
    }

    state.sourceStats[src.id] = stat;
    if (src.rateLimitMs) await sleep(src.rateLimitMs);
  }

  return { candidates, sourceReport };
}

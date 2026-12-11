import {
  safeFetch,
  decodeHtml,
  sleep,
  extractAdvtNo,
  extractExamYear,
  slugify,
  sha256,
  isOfficialDomain
} from "./utils.mjs";
import { checkRobotsAllowed, detectAccessRestriction, extractSarkariResultFacts } from "./sarkariresult-extract.mjs";
import { inferLifecycleStage, inferSectionAndCategories, isCorrectionNotice, hasComingSoonSignal } from "./lifecycle.mjs";

const EXCLUDE_PATTERN = /\b(loan|money earning|business|festival|biography|full form|kaise kamaye|dream11|ipl|horoscope|rashifal|about us|contact us|privacy policy|disclaimer|home|archive|gallery|tender|outsourcing|sewayojan)\b/i;
const EXAM_RELEVANT_PATTERN = /\b(recruitment|vacancy|vacancies|result|admit card|answer key|admission|notification|exam date|exam schedule|merit list|cut[- ]?off|scholarship|syllabus|exam pattern|hall ticket|date sheet|counselling|scorecard|corrigendum|addendum|shortlist|interview|document verification|exam city|application status|advt|online form|apprentice|dv |tier|pre |mains|coming soon|expected|short notice|calendar)\b/i;
const YEAR_OR_ACTION_PATTERN = /\b(2025|2026|2027|2028|advt\.?|cen\s*\d+|notice|result|admit card|answer key|merit list|recruitment|vacancy|apply|date sheet|hall ticket|online form|corrigendum|counselling|coming soon|expected|short notice|interview|cut[- ]?off)\b/i;

const OFFICIAL_DISCOVERY_SUFFIXES = [".gov.in", ".nic.in", ".ac.in", ".edu.in"];

function discoverOfficialDomainsFromHtml(html, baseUrl, sourceId, config, db) {
  if (!db || !html) return;
  const knownHosts = new Set(
    (config.sources || [])
      .map((s) => {
        try {
          return new URL(s.url).hostname.toLowerCase();
        } catch {
          return null;
        }
      })
      .filter(Boolean)
  );
  const hrefs = [...String(html).matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)];
  let discovered = 0;
  for (const m of hrefs) {
    if (discovered >= 10) break;
    try {
      const u = new URL(m[1], baseUrl);
      const host = u.hostname.toLowerCase();
      if (knownHosts.has(host)) continue;
      if (OFFICIAL_DISCOVERY_SUFFIXES.some((sfx) => host.endsWith(sfx))) {
        db.recordDiscoveredOfficialDomain(host, u.toString(), sourceId);
        knownHosts.add(host);
        discovered++;
      }
    } catch {
      // Ignore malformed URLs
    }
  }
}

/**
 * Monitor a PDF document for new appearance or replacement (ETag / Last-Modified /
 * Content-Length / SHA-256 comparison). Never bypasses access controls.
 */
export async function monitorOfficialPdf(pdfUrl, meta = {}, db = null) {
  if (!pdfUrl || !db) return { ok: false, skipped: true };
  try {
    const headRes = await safeFetch(pdfUrl, { method: "HEAD" }, 1, 10000);
    const restriction = detectAccessRestriction(headRes);
    if (restriction) return { ok: false, restricted: true, error: restriction };

    let etag = headRes.headers.get("etag") || null;
    let lastModified = headRes.headers.get("last-modified") || null;
    let contentLength = Number(headRes.headers.get("content-length") || 0) || null;
    let contentType = headRes.headers.get("content-type") || "application/pdf";
    let digest = null;

    // Fetch bytes to hash when HEAD is unsupported or PDF is reasonably small (<= 5MB)
    if (!headRes.ok || (!etag && !lastModified) || (contentLength && contentLength <= 5 * 1024 * 1024)) {
      const getRes = await safeFetch(pdfUrl, { method: "GET" }, 1, 15000);
      if (getRes.ok) {
        etag = getRes.headers.get("etag") || etag;
        lastModified = getRes.headers.get("last-modified") || lastModified;
        contentType = getRes.headers.get("content-type") || contentType;
        const buf = Buffer.from(await getRes.arrayBuffer());
        contentLength = buf.length;
        if (buf.length <= 5 * 1024 * 1024) {
          digest = sha256(buf);
        }
      }
    }

    const tracked = db.trackOfficialDocument({
      url: pdfUrl,
      examId: meta.examId || null,
      sourceId: meta.sourceId || null,
      title: meta.title || "",
      contentType,
      etag,
      lastModified,
      contentLength,
      sha256: digest
    });
    return { ok: true, ...tracked };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
}

function parseRssOrAtom(xml, baseUrl) {
  const items = [];
  const itemMatches = [...xml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi)];
  for (const m of itemMatches) {
    const block = m[1];
    const titleM = block.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const linkM =
      block.match(/<link[^>]+href=["']([^"']+)["']/i) ||
      block.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
    const descM =
      block.match(/<(?:description|summary)[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/(?:description|summary)>/i);
    const dateM = block.match(/<(?:pubDate|updated|published)[^>]*>([\s\S]*?)<\/(?:pubDate|updated|published)>/i);

    const title = decodeHtml(titleM ? titleM[1] : "");
    let link = (linkM ? linkM[1] : "").trim();
    if (!title || !link) continue;
    try {
      link = new URL(link, baseUrl).toString();
    } catch {
      continue;
    }
    const pubDate = dateM ? new Date(dateM[1].trim()) : null;
    const isoDate = pubDate && !Number.isNaN(pubDate.getTime()) ? pubDate.toISOString().slice(0, 10) : null;
    items.push({
      title,
      link,
      excerpt: decodeHtml(descM ? descM[1] : title).slice(0, 500),
      publishedDate: isoDate
    });
  }
  return items;
}

function parseSitemapXml(xml) {
  const items = [];
  for (const m of xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
    const block = m[1];
    const locM = block.match(/<loc[^>]*>([\s\S]*?)<\/loc>/i);
    const modM = block.match(/<lastmod[^>]*>([\s\S]*?)<\/lastmod>/i);
    if (!locM) continue;
    const link = locM[1].trim();
    const slugPart = decodeURIComponent(link.split("/").filter(Boolean).pop() || "").replace(/\.(html?|pdf)$/i, "");
    const title = slugPart.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
    if (!title || title.length < 10) continue;
    items.push({
      title,
      link,
      excerpt: title,
      publishedDate: modM ? modM[1].trim().slice(0, 10) : null
    });
  }
  return items;
}

function shouldPollSource(src, dbRow, options = {}) {
  if (!src.enabled) return { poll: false, reason: "disabled" };
  if (dbRow && dbRow.enabled === false) return { poll: false, reason: "disabled-in-db" };
  if (options.tier && options.tier !== "all") {
    const srcTier = src.priorityTier || "medium";
    if (options.tier === "high" && srcTier !== "high") {
      return { poll: false, reason: `tier-skip(${srcTier})` };
    }
  }
  if (options.force) return { poll: true, reason: "forced" };

  const now = Date.now();
  if (dbRow?.backoffUntil && Date.parse(dbRow.backoffUntil) > now) {
    return { poll: false, reason: `backoff-until:${dbRow.backoffUntil}` };
  }
  if (dbRow?.nextCheckAfter && Date.parse(dbRow.nextCheckAfter) > now) {
    return { poll: false, reason: `interval-wait:${dbRow.nextCheckAfter}` };
  }
  return { poll: true, reason: "due" };
}

function enrichCandidate(raw, src, nowIsoStr) {
  const stage = inferLifecycleStage(raw, raw.extractedFacts || null);
  const sec = inferSectionAndCategories(raw.title, raw.wpCategories || [], stage);
  const combined = `${raw.title || ""} ${raw.excerpt || ""}`;
  return {
    ...raw,
    sourceId: src.id,
    sourceName: src.name,
    reliability: src.reliability || "primary-official",
    sourcePriority: Number(src.sourcePriority || (src.reliability === "secondary-discovery" ? 4 : 1)),
    authorityHint: src.authority || null,
    detectedAt: nowIsoStr,
    publishedDate: raw.publishedDate || nowIsoStr.slice(0, 10),
    modifiedDate: raw.modifiedDate || raw.publishedDate || nowIsoStr.slice(0, 10),
    advtNo: raw.advtNo || extractAdvtNo(combined),
    examYear: extractExamYear(combined),
    lifecycleStage: stage,
    isComingSoon: stage === "COMING_SOON" || hasComingSoonSignal(combined),
    isCorrection: isCorrectionNotice(combined),
    ...sec
  };
}

export async function discoverUpdates(config, state, options = {}) {
  const db = options.db || null;
  const candidates = [];
  const seenUrlPerSource = new Set();
  const sourceReport = [];

  if (db) db.syncSourcesFromConfig(config);
  const dbSources = db ? db.loadTable("sources").items : {};

  // Sort sources by official sourcePriority (1 first, 4 secondary last) so official sources win first
  const sortedSources = [...(config.sources || [])].sort(
    (a, b) => Number(a.sourcePriority || 1) - Number(b.sourcePriority || 1)
  );

  for (const src of sortedSources) {
    const dbRow = dbSources[src.id] || null;
    const pollDecision = shouldPollSource(src, dbRow, options);
    if (!pollDecision.poll) {
      sourceReport.push({
        id: src.id,
        name: src.name,
        status: "SKIPPED",
        reason: pollDecision.reason,
        discovered: 0
      });
      continue;
    }

    const nowIsoStr = new Date().toISOString();
    const stat = state.sourceStats[src.id] || { lastChecked: null, lastSuccess: null, errorCount: 0 };
    stat.lastChecked = nowIsoStr;

    const pushCandidate = (cand) => {
      const key = `${src.id}::${String(cand.sourceUrl || "").toLowerCase().replace(/\/+$/, "")}`;
      if (!cand.slug || seenUrlPerSource.has(key)) return false;
      seenUrlPerSource.add(key);
      candidates.push(enrichCandidate(cand, src, nowIsoStr));
      return true;
    };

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

      const condHeaders = {};
      if (!options.force && dbRow?.etag) condHeaders["If-None-Match"] = dbRow.etag;
      if (!options.force && dbRow?.lastModified) condHeaders["If-Modified-Since"] = dbRow.lastModified;

      const res = await safeFetch(fetchUrl, { headers: condHeaders });

      if (res.status === 304) {
        stat.lastSuccess = nowIsoStr;
        stat.lastError = null;
        if (db) db.recordSourceCheck(src.id, { ok: true, notModified: true, discovered: 0 });
        sourceReport.push({ id: src.id, name: src.name, status: "UNCHANGED", discovered: 0 });
        state.sourceStats[src.id] = stat;
        continue;
      }

      const restriction = detectAccessRestriction(res);
      if (restriction) {
        const err = new Error(restriction);
        err.restricted = true;
        throw err;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const etag = res.headers.get("etag") || null;
      const lastModified = res.headers.get("last-modified") || null;

      if (src.type === "sarkariresult-wp") {
        const rawText = await res.text();
        const contentHash = sha256(rawText);
        const items = JSON.parse(rawText);
        const maxDetails = Number(process.env.MAX_DETAIL_FETCHES || src.maxDetailFetches || 6);
        let kept = 0;
        let detailFetches = 0;

        for (const item of items) {
          const title = decodeHtml(item?.title?.rendered || item?.title || "");
          const link = item?.link || "";
          if (!title || !link || EXCLUDE_PATTERN.test(title) || !EXAM_RELEVANT_PATTERN.test(title)) continue;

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
                  detailFetches = maxDetails;
                } else if (pageRes.ok) {
                  extractedFacts = extractSarkariResultFacts(pageHtml, link);
                  discoverOfficialDomainsFromHtml(pageHtml, link, src.id, config, db);
                }
              } catch {
                // Verification gate will handle safely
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
            pushCandidate({
              sourceUrl: link,
              officialUrlHint: bestOfficialHint,
              title,
              slug: slugify(item.slug || title),
              publishedDate: String(item.date || nowIsoStr).slice(0, 10),
              modifiedDate: String(item.modified || item.date || nowIsoStr).slice(0, 10),
              excerpt: `${title} — discovered via ${src.name} (pending official verification)`,
              advtNo,
              wpCategories: item.categories || [],
              extractedFacts
            })
          ) {
            kept++;
          }
        }
        stat.lastSuccess = nowIsoStr;
        stat.lastError = null;
        if (db) db.recordSourceCheck(src.id, { ok: true, discovered: kept, etag, lastModified, contentHash });
        sourceReport.push({ id: src.id, name: src.name, status: "OK", discovered: kept });
      } else if (src.type === "wp-json" || src.type === "official-api") {
        const rawText = await res.text();
        const contentHash = sha256(rawText);
        const payload = JSON.parse(rawText);
        const items = Array.isArray(payload) ? payload : payload.items || payload.data || payload.notices || [];
        let kept = 0;

        for (const item of items) {
          const title = decodeHtml(item?.title?.rendered || item?.title || item?.name || "");
          const excerpt = decodeHtml(item?.excerpt?.rendered || item?.excerpt || item?.summary || "");
          const link = item?.link || item?.url || (item?.slug ? new URL(`/${item.slug}/`, src.url).toString() : src.url);
          if (!title || EXCLUDE_PATTERN.test(title) || !EXAM_RELEVANT_PATTERN.test(`${title} ${excerpt}`)) continue;

          const pdfUrl = item?.pdfUrl || (/\.pdf(\?|#|$)/i.test(link) ? link : null);
          let docChange = null;
          if (pdfUrl && db && isOfficialDomain(pdfUrl, config.officialDomainAllowlist)) {
            docChange = await monitorOfficialPdf(pdfUrl, { sourceId: src.id, title }, db);
          }

          if (
            pushCandidate({
              sourceUrl: link,
              officialUrlHint: item?.officialUrl || (src.reliability === "primary-official" ? link : null),
              title,
              slug: slugify(item.slug || title),
              publishedDate: String(item.date || item.publishedDate || nowIsoStr).slice(0, 10),
              modifiedDate: String(item.modified || item.modifiedDate || item.date || nowIsoStr).slice(0, 10),
              excerpt: excerpt.slice(0, 500),
              advtNo: item.advtNo || extractAdvtNo(`${title} ${excerpt}`),
              extractedFacts: item.facts || null,
              documentChange: docChange,
              credibleEvidence: item.credibleEvidence || null
            })
          ) {
            kept++;
          }
        }
        stat.lastSuccess = nowIsoStr;
        stat.lastError = null;
        if (db) db.recordSourceCheck(src.id, { ok: true, discovered: kept, etag, lastModified, contentHash });
        sourceReport.push({ id: src.id, name: src.name, status: "OK", discovered: kept });
      } else if (src.type === "official-rss" || src.type === "official-sitemap") {
        const xml = await res.text();
        const contentHash = sha256(xml);
        const items = src.type === "official-rss" ? parseRssOrAtom(xml, src.url) : parseSitemapXml(xml);
        let kept = 0;
        for (const item of items) {
          if (EXCLUDE_PATTERN.test(item.title) || !EXAM_RELEVANT_PATTERN.test(`${item.title} ${item.excerpt}`)) continue;
          let docChange = null;
          if (/\.pdf(\?|#|$)/i.test(item.link) && db) {
            docChange = await monitorOfficialPdf(item.link, { sourceId: src.id, title: item.title }, db);
          }
          if (
            pushCandidate({
              sourceUrl: item.link,
              officialUrlHint: item.link,
              title: item.title,
              slug: slugify(item.title),
              publishedDate: item.publishedDate || nowIsoStr.slice(0, 10),
              modifiedDate: item.publishedDate || nowIsoStr.slice(0, 10),
              excerpt: item.excerpt,
              documentChange: docChange
            })
          ) {
            kept++;
          }
          if (kept >= 10) break;
        }
        stat.lastSuccess = nowIsoStr;
        stat.lastError = null;
        if (db) db.recordSourceCheck(src.id, { ok: true, discovered: kept, etag, lastModified, contentHash });
        sourceReport.push({ id: src.id, name: src.name, status: "OK", discovered: kept });
      } else {
        // Official HTML notice board + PDF link monitoring + dynamic official domain discovery
        const html = await res.text();
        const htmlRestriction = detectAccessRestriction(res, html);
        if (htmlRestriction) {
          const err = new Error(htmlRestriction);
          err.restricted = true;
          throw err;
        }
        const contentHash = sha256(html);
        discoverOfficialDomainsFromHtml(html, src.url, src.id, config, db);

        const unchangedPage = !options.force && dbRow?.contentHash && dbRow.contentHash === contentHash;
        if (unchangedPage) {
          stat.lastSuccess = nowIsoStr;
          stat.lastError = null;
          if (db) db.recordSourceCheck(src.id, { ok: true, notModified: true, discovered: 0, etag, lastModified, contentHash });
          sourceReport.push({ id: src.id, name: src.name, status: "UNCHANGED", discovered: 0 });
          state.sourceStats[src.id] = stat;
          continue;
        }

        const links = [...html.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
        let kept = 0;
        let pdfChecks = 0;

        const GENERIC_MENU_LINK = /^(?:admit\s*card|call\s*letter|hall\s*ticket|results?|latest\s*results?|answer\s*keys?|syllabus|latest\s*jobs?|notifications?|recruitments?|online\s*form|apply\s*online|important\s*notices?|exam\s*dates?|exam\s*schedule|merit\s*list|cut[- ]?off|admissions?|counselling|scholarships?|objections?)(?:\s*[\/&|,-]\s*(?:admit\s*card|call\s*letter|hall\s*ticket|results?|answer\s*keys?|syllabus|notifications?|recruitments?|online\s*form|download|links?|status|notices?))*$/i;
        for (const m of links) {
          const text = decodeHtml(m[2]);
          if (text.length < 28 || text.length > 220) continue;
          if (GENERIC_MENU_LINK.test(text.trim())) continue;
          if (!EXAM_RELEVANT_PATTERN.test(text) || !YEAR_OR_ACTION_PATTERN.test(text) || EXCLUDE_PATTERN.test(text)) continue;
          let href = m[1].trim();
          if (href.startsWith("javascript:") || href.startsWith("#") || href.startsWith("mailto:")) continue;
          try {
            href = new URL(href, src.url).toString();
          } catch {
            continue;
          }

          let docChange = null;
          const isPdf = /\.pdf(\?|#|$)/i.test(href);
          if (isPdf && db && pdfChecks < 5 && isOfficialDomain(href, config.officialDomainAllowlist)) {
            docChange = await monitorOfficialPdf(href, { sourceId: src.id, title: text }, db);
            pdfChecks++;
          }

          const extractedFacts = isPdf
            ? {
                officialLinks: {
                  notificationPdfUrl: href,
                  officialWebsiteUrl: src.url,
                  allCandidates: [{ label: text, url: href, isPdf: true }]
                },
                advtNo: extractAdvtNo(text)
              }
            : null;

          if (
            pushCandidate({
              sourceUrl: href,
              officialUrlHint: href,
              title: text,
              slug: slugify(text),
              publishedDate: nowIsoStr.slice(0, 10),
              modifiedDate: nowIsoStr.slice(0, 10),
              excerpt: text,
              advtNo: extractAdvtNo(text),
              extractedFacts,
              documentChange: docChange,
              isReplacementPdf: docChange?.changeType === "REPLACED_DOCUMENT"
            })
          ) {
            kept++;
          }
          if (kept >= 8) break;
        }

        stat.lastSuccess = nowIsoStr;
        stat.lastError = null;
        if (db) db.recordSourceCheck(src.id, { ok: true, discovered: kept, etag, lastModified, contentHash });
        sourceReport.push({ id: src.id, name: src.name, status: "OK", discovered: kept });
      }
    } catch (err) {
      const errMsg = String(err.message || err);
      stat.errorCount = (stat.errorCount || 0) + 1;
      stat.lastError = errMsg;
      if (db) {
        db.recordSourceCheck(src.id, {
          ok: false,
          restricted: Boolean(err.restricted),
          error: errMsg
        });
        // Enqueue recoverable outages for automatic retry (never assume notification released)
        if (!err.restricted) {
          db.enqueueFailedJob("SOURCE_FETCH", { key: `source:${src.id}`, sourceId: src.id, url: src.url }, errMsg);
        }
      }
      sourceReport.push({ id: src.id, name: src.name, status: err.restricted ? "RESTRICTED" : "FAILED", error: errMsg, discovered: 0 });
    }

    state.sourceStats[src.id] = stat;
    if (src.rateLimitMs && !options.skipRateLimit) await sleep(src.rateLimitMs);
  }

  return { candidates, sourceReport };
}

// Zero-dependency HTML -> structured content blocks converter for the
// BiharResult.Live Android app feed. Read-only: never modifies website files.

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW_TEXT = new Set(["script", "style", "noscript", "template", "svg"]);
// Elements that implicitly close an open element of the same kind.
const AUTO_CLOSE = {
  p: new Set(["p", "div", "ul", "ol", "table", "h1", "h2", "h3", "h4", "h5", "h6", "section"]),
  li: new Set(["li"]),
  tr: new Set(["tr"]),
  td: new Set(["td", "th", "tr"]),
  th: new Set(["td", "th", "tr"])
};

const NAMED_ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", copy: "©", reg: "®",
  trade: "™", rarr: "→", larr: "←", bull: "•", middot: "·", rupee: "₹", times: "×", deg: "°"
};

export function decodeEntities(str) {
  return String(str).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    const v = NAMED_ENTITIES[code.toLowerCase()];
    return v === undefined ? m : v;
  });
}

function parseAttrs(src) {
  const attrs = {};
  const re = /([^\s=\/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(src))) {
    attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

/** Tolerant HTML parser producing a simple DOM tree: {tag, attrs, children} | {text}. */
export function parseHtml(html) {
  const root = { tag: "#root", attrs: {}, children: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const tagRe = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/\s*([a-zA-Z0-9]+)\s*>|<([a-zA-Z][a-zA-Z0-9]*)((?:\s+[^\s=\/>"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/gi;
  let last = 0;
  let m;
  while ((m = tagRe.exec(html))) {
    if (m.index > last) top().children.push({ text: decodeEntities(html.slice(last, m.index)) });
    last = tagRe.lastIndex;
    if (m[0].startsWith("<!")) continue;
    if (m[1]) {
      const name = m[1].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === name) { stack.length = i; break; }
      }
      continue;
    }
    const name = m[2].toLowerCase();
    const node = { tag: name, attrs: parseAttrs(m[3] || ""), children: [] };
    const closers = Object.entries(AUTO_CLOSE);
    for (const [openTag, triggers] of closers) {
      if (triggers.has(name)) {
        for (let i = stack.length - 1; i > 0; i--) {
          const t = stack[i].tag;
          if (t === openTag) { stack.length = i; break; }
          if (["table", "ul", "ol", "div", "section", "article"].includes(t)) break;
        }
      }
    }
    top().children.push(node);
    if (RAW_TEXT.has(name)) {
      const endRe = new RegExp(`</${name}\\s*>`, "ig");
      endRe.lastIndex = last;
      const end = endRe.exec(html);
      last = end ? endRe.lastIndex : html.length;
      tagRe.lastIndex = last;
      continue;
    }
    if (!VOID.has(name) && !m[4]) stack.push(node);
  }
  if (last < html.length) top().children.push({ text: decodeEntities(html.slice(last)) });
  return root;
}

export function findFirst(node, pred) {
  if (!node || node.text !== undefined) return null;
  if (pred(node)) return node;
  for (const c of node.children) {
    const f = findFirst(c, pred);
    if (f) return f;
  }
  return null;
}

export function findAll(node, pred, out = []) {
  if (!node || node.text !== undefined) return out;
  if (pred(node)) out.push(node);
  for (const c of node.children) findAll(c, pred, out);
  return out;
}

const hasClass = (node, cls) => (node.attrs?.class || "").split(/\s+/).includes(cls);

export function textOf(node) {
  if (!node) return "";
  if (node.text !== undefined) return node.text;
  if (node.tag === "br") return "\n";
  return node.children.map(textOf).join("");
}

const clean = (s) => s.replace(/[ \t\r\f\v\u00a0]+/g, " ").replace(/ *\n */g, "\n").trim();

/** Resolve a link relative to the post page. Returns null for unsupported schemes. */
export function resolveUrl(href, pageUrl) {
  if (!href) return null;
  const h = href.trim();
  if (/^(javascript|data|vbscript|file):/i.test(h)) return null;
  if (/^(mailto|tel):/i.test(h)) return h;
  if (h.startsWith("#")) return null;
  try {
    const u = new URL(h, pageUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Convert inline content into runs: [{text, bold?, href?}] */
function inlineRuns(node, ctx, style = {}, runs = []) {
  if (node.text !== undefined) {
    const t = node.text.replace(/\s+/g, " ");
    if (t) runs.push({ text: t, ...(style.bold ? { bold: true } : {}), ...(style.href ? { href: style.href } : {}) });
    return runs;
  }
  if (RAW_TEXT.has(node.tag) || node.tag === "img" || node.tag === "input" || node.tag === "button") return runs;
  if (node.tag === "br") { runs.push({ text: "\n" }); return runs; }
  const next = { ...style };
  if (node.tag === "strong" || node.tag === "b") next.bold = true;
  if (node.tag === "a") {
    const url = resolveUrl(node.attrs.href, ctx.pageUrl);
    if (url) next.href = url;
  }
  for (const c of node.children) inlineRuns(c, ctx, next, runs);
  return runs;
}

function normalizeRuns(runs) {
  const out = [];
  for (const r of runs) {
    const prev = out[out.length - 1];
    if (prev && !!prev.bold === !!r.bold && prev.href === r.href) prev.text += r.text;
    else out.push({ ...r });
  }
  if (out.length) {
    out[0].text = out[0].text.replace(/^\s+/, "");
    out[out.length - 1].text = out[out.length - 1].text.replace(/\s+$/, "");
  }
  return out.filter((r) => r.text.length > 0).map((r) => ({ ...r, text: r.text.replace(/ {2,}/g, " ") }));
}

const runsOf = (node, ctx) => normalizeRuns(inlineRuns(node, ctx));
const runsText = (runs) => runs.map((r) => r.text).join("");

const BLOCK_TAGS = new Set(["p", "div", "section", "ul", "ol", "table", "h1", "h2", "h3", "h4", "h5", "h6", "article", "main", "nav", "aside", "header", "footer", "form", "details", "blockquote", "figure"]);

function hasBlockChild(node) {
  return node.children.some((c) => c.tag && BLOCK_TAGS.has(c.tag));
}

function tableBlock(table, ctx) {
  const rows = [];
  for (const tr of findAll(table, (n) => n.tag === "tr")) {
    const cells = tr.children
      .filter((c) => c.tag === "td" || c.tag === "th")
      .map((c) => ({ runs: runsOf(c, ctx), ...(c.tag === "th" ? { header: true } : {}) }));
    if (cells.length) rows.push(cells);
  }
  if (!rows.length) return null;
  const linkTable = hasClass(table, "important-links-table") || (ctx.parentClasses || []).some((c) => c === "links-table");
  return { type: "table", rows, ...(linkTable ? { links: true } : {}) };
}

function walkBlocks(node, ctx, blocks) {
  for (const child of node.children) {
    if (child.text !== undefined) {
      const t = clean(child.text);
      if (t) blocks.push({ type: "paragraph", runs: [{ text: t }] });
      continue;
    }
    const tag = child.tag;
    if (RAW_TEXT.has(tag) || tag === "img" || tag === "button" || tag === "form" || tag === "input" || tag === "label") continue;
    if (tag === "h1") continue; // title is delivered separately
    if (/^h[2-6]$/.test(tag)) {
      const text = clean(textOf(child));
      if (text) blocks.push({ type: "heading", level: Math.min(Number(tag[1]), 4), text });
      continue;
    }
    if (tag === "table") {
      const b = tableBlock(child, ctx);
      if (b) blocks.push(b);
      continue;
    }
    if (tag === "ul" || tag === "ol") {
      const items = child.children
        .filter((c) => c.tag === "li")
        .map((li) => runsOf(li, ctx))
        .filter((r) => runsText(r).trim().length > 0);
      if (items.length) blocks.push({ type: "list", ordered: tag === "ol", items });
      continue;
    }
    if (tag === "div" || tag === "section" || tag === "aside" || tag === "details" || tag === "blockquote" || tag === "figure") {
      if (hasClass(child, "notice-box") || hasClass(child, "disclaimer-box") || hasClass(child, "info-box") || hasClass(child, "highlight-box")) {
        if (!hasBlockChild(child)) {
          const runs = runsOf(child, ctx);
          if (runs.length) blocks.push({ type: hasClass(child, "disclaimer-box") ? "disclaimer" : "notice", runs });
          continue;
        }
      }
      // Skip interactive widgets (age calculator etc.) that need website JavaScript.
      if (/calculator|age-calc|share|toc|ad-slot|adsbygoogle/i.test(child.attrs.class || "") || /calculator/i.test(child.attrs.id || "")) continue;
      const nextCtx = { ...ctx, parentClasses: [...(ctx.parentClasses || []), ...(child.attrs.class || "").split(/\s+/)] };
      if (hasBlockChild(child)) walkBlocks(child, nextCtx, blocks);
      else {
        const runs = runsOf(child, ctx);
        if (runs.length) blocks.push({ type: "paragraph", runs });
      }
      continue;
    }
    if (tag === "p") {
      const badge = findFirst(child, (n) => hasClass(n, "status-badge"));
      if (badge && clean(textOf(child)) === clean(textOf(badge))) {
        blocks.push({ type: "badge", text: clean(textOf(badge)) });
        continue;
      }
      if (hasBlockChild(child)) { walkBlocks(child, ctx, blocks); continue; }
      const runs = runsOf(child, ctx);
      if (runs.length) blocks.push({ type: "paragraph", runs });
      continue;
    }
    // Inline-level or unknown element at block level.
    if (hasBlockChild(child)) walkBlocks(child, ctx, blocks);
    else {
      const runs = runsOf(child, ctx);
      if (runs.length) blocks.push({ type: "paragraph", runs });
    }
  }
  return blocks;
}

/** Merge consecutive loose inline paragraphs produced from stray text nodes. */
function tidyBlocks(blocks) {
  return blocks.filter((b) => {
    if (b.type === "paragraph") return runsText(b.runs).trim().length > 0;
    return true;
  });
}

const LINK_RULES = [
  ["apply", /\b(apply|application|online form|registration|register|fill form|submit)\b/i],
  ["notification", /\b(notification|notice|advertisement|advt|brochure|prospectus|information bulletin|date sheet|schedule|calendar|syllabus)\b/i],
  ["download", /\b(download|admit card|hall ticket|city slip|result|answer key|merit list|scorecard|score card|cut ?off|rejection list)\b/i],
  ["official", /\b(official|website|portal|home ?page|visit)\b/i]
];

export function classifyLink(label, url) {
  const isPdf = /\.pdf(\?|#|$)/i.test(url || "");
  for (const [type, re] of LINK_RULES) {
    if (re.test(label)) {
      if (type === "official" && isPdf) return "notification";
      return type;
    }
  }
  return isPdf ? "notification" : "other";
}

/** Collect every outbound link with the most descriptive label available. */
function collectLinks(article, ctx) {
  const links = [];
  const seen = new Set();
  const push = (label, anchorText, url) => {
    if (!url || /^(mailto|tel):/i.test(url)) return;
    let host = "";
    try { host = new URL(url).hostname.toLowerCase(); } catch { return; }
    const internal = host === "biharresult.live" || host === "www.biharresult.live";
    const key = `${url}|${label}`;
    if (seen.has(key)) return;
    seen.add(key);
    const fullLabel = clean(label || anchorText || url);
    links.push({
      label: fullLabel,
      ...(anchorText && clean(anchorText) !== fullLabel ? { action: clean(anchorText) } : {}),
      url,
      type: internal ? "internal" : classifyLink(`${fullLabel} ${anchorText || ""}`, url),
      ...(internal ? {} : { host })
    });
  };
  for (const tr of findAll(article, (n) => n.tag === "tr")) {
    const th = tr.children.find((c) => c.tag === "th");
    for (const a of findAll(tr, (n) => n.tag === "a")) {
      push(th ? textOf(th) : textOf(a), textOf(a), resolveUrl(a.attrs.href, ctx.pageUrl));
    }
  }
  for (const a of findAll(article, (n) => n.tag === "a")) {
    push(textOf(a), textOf(a), resolveUrl(a.attrs.href, ctx.pageUrl));
  }
  return links;
}

/**
 * Extract the post article from a full HTML page.
 * Returns { title, blocks, links, sections, metaDescription, ogImage, jsonLd }.
 */
export function extractPost(html, pageUrl) {
  const dom = parseHtml(html);
  const article = findFirst(dom, (n) => n.tag === "article" && hasClass(n, "post-header"))
    || findFirst(dom, (n) => n.tag === "article")
    || findFirst(dom, (n) => n.tag === "main");
  if (!article) throw new Error("No <article> found");
  const h1 = findFirst(article, (n) => n.tag === "h1");
  const ctx = { pageUrl };
  const blocks = tidyBlocks(walkBlocks(article, ctx, []));
  const links = collectLinks(article, ctx);
  const sections = blocks.filter((b) => b.type === "heading" && b.level === 2).map((b) => b.text);

  const meta = (name) => {
    const n = findFirst(dom, (x) => x.tag === "meta" && (x.attrs.name === name || x.attrs.property === name));
    return n ? clean(n.attrs.content || "") : "";
  };
  const jsonLd = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)) {
    try { jsonLd.push(JSON.parse(m[1])); } catch { /* ignore invalid JSON-LD */ }
  }
  const articleText = clean(textOf(article));
  return {
    title: h1 ? clean(textOf(h1)) : "",
    blocks,
    links,
    sections,
    metaDescription: meta("description"),
    ogImage: meta("og:image"),
    jsonLd,
    articleTextLength: articleText.length
  };
}

export function blocksTextLength(blocks) {
  let n = 0;
  for (const b of blocks) {
    if (b.text) n += b.text.length;
    if (b.runs) n += runsText(b.runs).length;
    if (b.items) for (const it of b.items) n += runsText(it).length;
    if (b.rows) for (const r of b.rows) for (const c of r) n += runsText(c.runs).length;
  }
  return n;
}

/** Find a value (datePublished / dateModified) anywhere in JSON-LD graphs. */
export function findJsonLdValue(jsonLd, key) {
  const stack = [...jsonLd];
  while (stack.length) {
    const v = stack.pop();
    if (Array.isArray(v)) stack.push(...v);
    else if (v && typeof v === "object") {
      if (typeof v[key] === "string") return v[key];
      stack.push(...Object.values(v));
    }
  }
  return null;
}

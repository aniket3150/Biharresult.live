function parseDate(value) {
  if (!value) return 0;
  return new Date(`${value}T00:00:00`).getTime();
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getRootPrefix() {
  const homeLink = document.querySelector('#main-menu a[href$="index.html"]');
  if (homeLink) {
    const href = homeLink.getAttribute("href") || "";
    return href.slice(0, href.length - "index.html".length);
  }
  const script = document.querySelector('script[src*="js/main.js"]');
  if (script) {
    const src = script.getAttribute("src") || "";
    const idx = src.indexOf("js/main.js");
    if (idx >= 0) return src.slice(0, idx);
  }
  return "";
}

function resolveSiteUrl(url) {
  const raw = String(url || "").trim();
  if (!raw || /^(?:javascript|data|vbscript):/i.test(raw)) return "#";
  if (/^(?:https?:|mailto:|tel:|#|\/)/i.test(raw)) return raw;
  return `${getRootPrefix()}${raw}`;
}

function unregisterServiceWorkers() {
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        registrations.forEach((registration) => {
          const url = String(registration?.active?.scriptURL || registration?.installing?.scriptURL || registration?.waiting?.scriptURL || "");
          if (/onesignal/i.test(url)) return;
          registration.unregister();
        });
      })
      .catch(() => {
        // Ignore cleanup failures in unsupported/locked-down browsers.
      });
  });
}

let __sortedPostsCache = null;
let __sortedPostsSourceRef = null;
const __formattedDateCache = new Map();
const __dateFormatter =
  typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function"
    ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : null;

function isClosedStatus(status) {
  const key = String(status || "").toLowerCase();
  return /\b(closed|concluded|exam held|cbt concluded|completed|cycle complete|archive|historical|expired|passed|postponed)\b/.test(key);
}

function getSortedPosts() {
  const data = Array.isArray(window.postsData)
    ? window.postsData
    : (typeof postsData !== "undefined" && Array.isArray(postsData) ? postsData : []);
  if (__sortedPostsCache && __sortedPostsSourceRef === data && __sortedPostsCache.length === data.length) {
    return __sortedPostsCache;
  }
  const keyed = data.map((item) => ({
    item,
    closed: isClosedStatus(item.status) ? 1 : 0,
    urgent: item.urgent && !isClosedStatus(item.status) ? 1 : 0,
    trendingRank: Number(item.trendingRank || 0),
    featured: item.featured && !isClosedStatus(item.status) ? 1 : 0,
    pinned: item.pinned ? 1 : 0,
    updated: parseDate(item.lastUpdated || item.date),
    published: parseDate(item.date),
    id: Number(item.id || 0)
  }));
  keyed.sort((a, b) => {
    if (a.closed !== b.closed) return a.closed - b.closed;
    if (b.urgent !== a.urgent) return b.urgent - a.urgent;
    if (b.trendingRank !== a.trendingRank) return b.trendingRank - a.trendingRank;
    if (b.featured !== a.featured) return b.featured - a.featured;
    if (b.pinned !== a.pinned) return b.pinned - a.pinned;
    if (b.updated !== a.updated) return b.updated - a.updated;
    if (b.published !== a.published) return b.published - a.published;
    return b.id - a.id;
  });
  __sortedPostsSourceRef = data;
  __sortedPostsCache = keyed.map((entry) => entry.item);
  return __sortedPostsCache;
}

function formatDate(value) {
  if (!value) return "To Be Updated";
  const key = String(value);
  if (__formattedDateCache.has(key)) return __formattedDateCache.get(key);
  const date = new Date(`${key}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    __formattedDateCache.set(key, key);
    return key;
  }
  const formatted = __dateFormatter
    ? __dateFormatter.format(date)
    : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  __formattedDateCache.set(key, formatted);
  return formatted;
}

function formatUpdateValue(value) {
  if (!value) return "To Be Updated";
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return formatDate(value);
  return String(value);
}

function getManualLatestUpdates() {
  const data = Array.isArray(window.latestUpdatesManual) ? window.latestUpdatesManual : [];
  return data
    .filter((item) => item && item.title && item.url)
    .map((item, idx) => ({
      title: item.title,
      url: item.url,
      updated: item.updated || item.lastUpdated || item.date || "",
      date: item.date || item.published || item.updated || item.lastUpdated || "",
      urgent: Boolean(item.urgent),
      badge: item.badge || "",
      _idx: idx
    }))
    .sort((a, b) => {
      if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
      if (a.urgent && b.urgent) return a._idx - b._idx;
      return parseDate(b.updated || b.date) - parseDate(a.updated || a.date);
    });
}

function slugify(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function statusClass(status) {
  const key = String(status || "").toLowerCase();
  if (isClosedStatus(key)) return "status-closed";
  if (key.includes("released") || key.includes("available") || key.includes("out") || key.includes("declared") || key.includes("scorecard") || key.includes("rank card")) return "status-released";
  if (key.includes("open") || key.includes("live") || key === "new" || key.includes("apply")) return "status-new";
  if (key.includes("expected") || key.includes("soon") || key.includes("awaited") || key.includes("apply from")) return "status-expected";
  if (key.includes("latest update")) return "status-latest-update";
  if (key.includes("to be updated")) return "status-to-be-updated";
  return "status-latest-update";
}

function statusGroup(status) {
  const key = String(status || "").toLowerCase();
  if (isClosedStatus(key)) return "closed";
  if (key.includes("released") || key.includes("out") || key.includes("declared") || key.includes("scorecard") || key.includes("rank card")) return "released";
  if (key.includes("open") || key.includes("live") || key === "new" || key.includes("apply") || key.includes("active") || key.includes("latest update")) return "active";
  if (key.includes("expected") || key.includes("soon") || key.includes("awaited") || key.includes("apply from")) return "upcoming";
  return "other";
}

function findPostByUrl(url) {
  const clean = String(url || "").replace(/^\.\.\//g, "").replace(/^\//, "");
  return getSortedPosts().find((p) => p.url === clean || clean.endsWith(p.url));
}

function isUrgentLastDate(post) {
  if (!post || isClosedStatus(post.status)) return false;
  return Boolean(post.urgent);
}

function isFeaturedHighlight(post) {
  if (!post || isClosedStatus(post.status) || isUrgentLastDate(post)) return false;
  return Boolean(post.featured) || Number(post.trendingRank || 0) >= 110;
}

function renderRichUpdateItem(post, showDetailLink = true, showDescription = false) {
  const href = escapeHtml(resolveSiteUrl(post.url));
  const title = escapeHtml(post.title);
  const badgeText = post.badge || post.status || "";
  const isUrgent = isUrgentLastDate(post);
  const isFeatured = isFeaturedHighlight(post);
  const liClass = isUrgent ? ' class="urgent-last-date"' : (isFeatured ? ' class="featured-highlight"' : "");
  const titleClass = isUrgent ? "update-item-title urgent-last-date-link" : (isFeatured ? "update-item-title featured-highlight-link" : "update-item-title");
  const titleStyle = isUrgent ? ' style="color:#dc2626;font-weight:700;"' : "";
  const urgentStyle = isUrgent
    ? ' style="background:#dc2626;color:#ffffff;border:1px solid #b91c1c;font-weight:700;"'
    : "";
  const badgeClass = isUrgent ? `status-badge status-urgent-last-date` : (isFeatured ? `status-badge status-featured-live` : `status-badge ${statusClass(post.status)}`);
  const status = badgeText
    ? `<span class="${badgeClass}"${urgentStyle}>${escapeHtml(badgeText)}</span>`
    : "";
  const trendingPill = isFeatured
    ? `<span class="trending-pill featured-pill">★ Highlighted</span>`
    : (!isUrgent && Number(post.trendingRank || 0) >= 95 && !isClosedStatus(post.status)
      ? `<span class="trending-pill">🔥 Trending</span>`
      : "");
  const org = post.shortName || post.organization ? `<span>${escapeHtml(post.shortName || post.organization)}</span>` : "";
  const updated = escapeHtml(formatUpdateValue(post.lastUpdated || post.updated || post.date));
  const detailLink = showDetailLink ? `<a class="update-detail-link" href="${href}">View Details &rarr;</a>` : "";
  const descText = post.hindiDescription || post.description || "";
  const descHtml = showDescription && descText
    ? `<p class="update-hindi-desc" lang="hi">${escapeHtml(descText)}</p>`
    : "";

  return `
    <li${liClass} data-status-group="${escapeHtml(statusGroup(post.status))}" data-search-text="${escapeHtml(`${post.title} ${post.organization || ""} ${post.shortName || ""} ${post.category || ""} ${post.status || ""} ${post.description || ""} ${post.hindiDescription || ""}`.toLowerCase())}">
      <div class="update-item">
        <div class="update-item-top">
          <a class="${titleClass}" href="${href}"${titleStyle}>${title}</a>
          <span style="display:inline-flex;flex-wrap:wrap;gap:0.3rem;align-items:center;">${trendingPill}${status}</span>
        </div>
        ${descHtml}
        <div class="meta-row">
          ${org}
          <span>Updated: ${updated}</span>
          ${detailLink}
        </div>
      </div>
    </li>
  `;
}

function renderLatestUpdates() {
  const latestNode = document.getElementById("latest-updates-list");
  if (!latestNode) return;

  const manualPosts = getManualLatestUpdates();
  if (manualPosts.length) {
    latestNode.innerHTML = manualPosts
      .slice(0, 10)
      .map((item) => {
        const matched = findPostByUrl(item.url);
        return renderRichUpdateItem(
          {
            title: item.title,
            url: item.url,
            updated: item.updated,
            urgent: item.urgent,
            badge: item.badge || (matched ? matched.status : "Latest Update"),
            status: matched ? matched.status : "Latest Update",
            shortName: matched ? matched.shortName || matched.organization : "Official Notice"
          },
          true
        );
      })
      .join("");
    return;
  }

  const posts = getSortedPosts().slice(0, 10);
  latestNode.innerHTML = posts.map((post) => renderRichUpdateItem(post, true)).join("");
}

function renderPriorityUpdates() {
  const node = document.getElementById("priority-updates-list");
  if (!node) return;

  const posts = getSortedPosts()
    .filter((post) => Boolean(post.priority) && statusGroup(post.status) !== "closed")
    .sort((a, b) => Number(isUrgentLastDate(b)) - Number(isUrgentLastDate(a)))
    .slice(0, 9);

  node.innerHTML = posts
    .map((post) => {
      const href = escapeHtml(resolveSiteUrl(post.url));
      const badge = post.badge || post.status || "Notice";
      const isUrgent = isUrgentLastDate(post);
      const liClass = isUrgent ? ' class="urgent-last-date"' : "";
      const titleClass = isUrgent ? "update-item-title urgent-last-date-link" : "update-item-title";
      const titleStyle = isUrgent ? ' style="color:#dc2626;font-weight:700;"' : "";
      const badgeClass = isUrgent ? "status-badge status-urgent-last-date" : `status-badge ${statusClass(post.status)}`;
      const badgeStyle = isUrgent ? ' style="background:#dc2626;color:#ffffff;border:1px solid #b91c1c;font-weight:700;"' : "";
      return `
        <li${liClass}>
          <div class="update-item">
            <div class="update-item-top">
              <a class="${titleClass}" href="${href}"${titleStyle}>${escapeHtml(post.title)}</a>
              <span class="${badgeClass}"${badgeStyle}>${escapeHtml(badge)}</span>
            </div>
            <div class="meta-row">
              <span>${escapeHtml(post.shortName || post.organization || "Bihar Update")}</span>
              <span>Updated: ${escapeHtml(formatDate(post.lastUpdated || post.date))}</span>
            </div>
          </div>
        </li>
      `;
    })
    .join("");
}

function matchesCategory(post, categoryFilter) {
  if (!categoryFilter) return false;
  const filters = categoryFilter.split(",").map((item) => item.trim().toLowerCase());
  const postCategories = String(post.category || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return postCategories.some((item) => filters.includes(item));
}

function setupListingFilters(listNode) {
  if (!listNode || listNode.dataset.filterAttached === "true") return;
  if (listNode.classList.contains("category-panel-list") || listNode.classList.contains("latest-result-blink-list")) return;

  const items = Array.from(listNode.querySelectorAll("li"));
  if (items.length < 2) return;

  listNode.dataset.filterAttached = "true";
  const bar = document.createElement("div");
  bar.className = "filter-bar";
  bar.innerHTML = `
    <div>
      <label for="listing-filter-input" class="sr-only">Filter updates in this category</label>
      <input id="listing-filter-input" type="search" placeholder="Filter by exam, post, or department..." aria-label="Filter updates in this category">
    </div>
    <div class="filter-controls" role="group" aria-label="Filter by status">
      <button type="button" class="filter-chip active" data-filter="all">All</button>
      <button type="button" class="filter-chip" data-filter="active">Open / Latest</button>
      <button type="button" class="filter-chip" data-filter="released">Released</button>
      <button type="button" class="filter-chip" data-filter="upcoming">Expected</button>
      <button type="button" class="filter-chip" data-filter="closed">Closed</button>
      <span class="filter-count" aria-live="polite">${items.length} updates</span>
    </div>
  `;

  listNode.parentNode.insertBefore(bar, listNode);

  const input = bar.querySelector("#listing-filter-input");
  const countNode = bar.querySelector(".filter-count");
  const chips = Array.from(bar.querySelectorAll(".filter-chip"));
  let currentStatus = "all";

  const emptyMsg = document.createElement("li");
  emptyMsg.className = "filter-empty-state";
  emptyMsg.style.display = "none";
  emptyMsg.innerHTML = `<span>No matching updates for the selected filter. Try clearing the search or choosing "All".</span>`;
  listNode.appendChild(emptyMsg);

  const applyFilter = () => {
    const q = input.value.trim().toLowerCase();
    let visible = 0;

    items.forEach((li) => {
      const text = li.dataset.searchText || li.textContent.toLowerCase();
      const group = li.dataset.statusGroup || "other";
      const matchText = !q || text.includes(q);
      const matchStatus = currentStatus === "all" || group === currentStatus;
      const show = matchText && matchStatus;
      li.style.display = show ? "" : "none";
      if (show) visible++;
    });

    emptyMsg.style.display = visible === 0 ? "" : "none";
    countNode.textContent = `${visible} ${visible === 1 ? "update" : "updates"}`;
  };

  input.addEventListener("input", applyFilter);
  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      chips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      currentStatus = chip.dataset.filter || "all";
      applyFilter();
    });
  });
}

function renderCategoryLists() {
  const posts = getSortedPosts();
  const blocks = document.querySelectorAll("[data-post-category], [data-post-state]");

  blocks.forEach((block) => {
    const category = block.getAttribute("data-post-category") || "";
    const stateFilter = block.getAttribute("data-post-state") || "";
    const max = Number(block.getAttribute("data-max")) || 8;
    const filtered = posts
      .filter((post) => {
        const catOk = !category || matchesCategory(post, category);
        const stateOk = !stateFilter || stateFilter.split(",").map((s) => s.trim().toLowerCase()).includes(String(post.state || "Bihar").toLowerCase());
        return catOk && stateOk;
      })
      .slice(0, max);

    if (!filtered.length) {
      block.innerHTML = `<li><span>Official update will be added after announcement.</span></li>`;
      return;
    }

    const isCompactPanel = block.classList.contains("category-panel-list") || block.classList.contains("latest-result-blink-list");
    if (isCompactPanel) {
      block.innerHTML = filtered
        .map((post) => {
          const href = escapeHtml(resolveSiteUrl(post.url));
          const isUrgent = isUrgentLastDate(post);
          const isFeatured = isFeaturedHighlight(post);
          const liClass = isUrgent ? ' class="urgent-last-date"' : (isFeatured ? ' class="featured-highlight"' : "");
          const linkAttrs = isUrgent
            ? ' class="urgent-last-date-link" style="color:#dc2626;font-weight:700;"'
            : (isFeatured ? ' class="featured-highlight-link"' : "");
          const badgeClass = isUrgent
            ? "status-badge status-urgent-last-date"
            : (isFeatured ? "status-badge status-featured-live" : `status-badge ${statusClass(post.status)}`);
          const badgeStyle = isUrgent ? ' style="background:#dc2626;color:#ffffff;border:1px solid #b91c1c;font-weight:700;"' : "";
          const rawBadge = String(post.badge || post.status || "").replace(/^[🔴⚠️🔥★\s]+/, "").trim();
          const stateClean = String(post.state || "").trim();
          const dedupedBadge = stateClean && rawBadge.toLowerCase().startsWith(stateClean.toLowerCase() + " ")
            ? rawBadge.slice(stateClean.length).replace(/^[\s•—-]+/, "").trim()
            : rawBadge;
          const shortBadge = dedupedBadge.length > 26 ? dedupedBadge.split(/[•—|]/)[0].trim().slice(0, 26) : dedupedBadge;
          const status = shortBadge ? `<span class="${badgeClass}"${badgeStyle}>${escapeHtml(shortBadge)}</span>` : "";
          const stateTag = stateClean ? `<span class="state-pill">${escapeHtml(stateClean)}</span>` : "";
          const hotPrefix = isFeatured ? "★ " : (!isUrgent && Number(post.trendingRank || 0) >= 98 && !isClosedStatus(post.status) ? "🔥 " : "");
          return `
            <li${liClass}>
              <a href="${href}"${linkAttrs}>${hotPrefix}${escapeHtml(post.title)}</a>
              <div class="meta-row meta-row-compact">
                ${stateTag}
                ${status}
              </div>
            </li>
          `;
        })
        .join("");
      return;
    }

    block.innerHTML = filtered.map((post) => renderRichUpdateItem(post, true, true)).join("");
    setupListingFilters(block);
  });
}

function renderDynamicImportantLinks() {
  const node = document.getElementById("important-links-dynamic");
  if (!node) return;

  const posts = getSortedPosts().filter((post) => post.priority).slice(0, 8);
  node.innerHTML = posts
    .map(
      (post) => `<a href="${escapeHtml(resolveSiteUrl(post.url))}"><span>${escapeHtml(post.title)}</span><span class="status-badge ${statusClass(post.status)}">${escapeHtml(post.status)}</span></a>`
    )
    .join("");
}

function scorePostMatch(post, tokens, fullQuery) {
  const title = String(post.title || "").toLowerCase();
  const org = String(post.organization || "").toLowerCase();
  const shortName = String(post.shortName || "").toLowerCase();
  const category = String(post.category || "").toLowerCase();
  const state = String(post.state || "bihar").toLowerCase();
  const status = String(post.status || "").toLowerCase();
  const keywords = Array.isArray(post.keywords) ? post.keywords.join(" ").toLowerCase() : "";
  const desc = String(post.description || "").toLowerCase();
  const haystack = `${title} ${org} ${shortName} ${category} ${state} ${status} ${keywords} ${desc}`;

  if (!tokens.every((t) => haystack.includes(t))) return 0;

  let score = 1;
  if (title.includes(fullQuery)) score += 12;
  if (shortName === fullQuery) score += 10;
  tokens.forEach((t) => {
    if (title.includes(t)) score += 5;
    if (shortName.includes(t) || org.includes(t)) score += 3;
    if (keywords.includes(t)) score += 2;
    if (category.includes(t) || state.includes(t)) score += 2;
    if (desc.includes(t)) score += 1;
  });
  if (post.priority) score += 1;
  return score;
}

function searchPosts(posts, rawQuery) {
  const query = String(rawQuery || "").trim().toLowerCase();
  if (!query) return [];
  const tokens = query.split(/\s+/).filter(Boolean);
  return posts
    .map((post) => ({ post, score: scorePostMatch(post, tokens, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.post);
}

function setupSearch() {
  const posts = getSortedPosts();
  const searchInput = document.getElementById("search-input");
  const resultsNode = document.getElementById("search-results");
  if (!searchInput || !resultsNode) return;

  let activeIdx = -1;

  const updateActiveItem = (links) => {
    links.forEach((a, i) => {
      a.classList.toggle("kbd-active", i === activeIdx);
      if (i === activeIdx) a.scrollIntoView({ block: "nearest" });
    });
  };

  const runSearch = () => {
    activeIdx = -1;
    const raw = searchInput.value.trim();
    if (!raw) {
      resultsNode.classList.remove("active");
      resultsNode.innerHTML = "";
      return;
    }

    const matches = searchPosts(posts, raw);
    const searchPageUrl = resolveSiteUrl(`search.html?q=${encodeURIComponent(raw)}`);

    if (!matches.length) {
      resultsNode.classList.add("active");
      resultsNode.innerHTML = `<p style="padding:0.85rem;margin:0;color:#475569;">No update found for "<strong>${escapeHtml(raw)}</strong>". Try SSC, RRB, BPSC, NEET, Bihar Board, or Admit Card. <a href="${escapeHtml(searchPageUrl)}">Open Smart Search &rarr;</a></p>`;
      return;
    }

    resultsNode.classList.add("active");
    const shown = matches.slice(0, 10);
    resultsNode.innerHTML = `
      <div class="search-results-head">
        <span>${matches.length} ${matches.length === 1 ? "result" : "results"} found</span>
        <a href="${escapeHtml(searchPageUrl)}" class="search-all-link">Filter all &rarr;</a>
      </div>
      <ul>${shown
        .map(
          (post) => `
          <li>
            <a href="${escapeHtml(resolveSiteUrl(post.url))}">
              <strong>${escapeHtml(post.title)}</strong>
              ${(post.hindiDescription || post.description) ? `<p class="update-hindi-desc" lang="hi" style="margin:0.2rem 0 0.22rem;font-size:0.79rem;">${escapeHtml(post.hindiDescription || post.description)}</p>` : ""}
              <div class="search-result-meta">
                <span>${escapeHtml(post.state || "India")}</span>
                <span>&bull;</span>
                <span>${escapeHtml(post.category)}</span>
                <span>&bull;</span>
                <span>${escapeHtml(post.shortName || post.organization || "Official Update")}</span>
                <span class="status-badge ${statusClass(post.status)}">${escapeHtml(post.status)}</span>
              </div>
            </a>
          </li>`
        )
        .join("")}</ul>
    `;
  };

  searchInput.addEventListener("input", runSearch);
  searchInput.addEventListener("keydown", (event) => {
    const links = Array.from(resultsNode.querySelectorAll("ul a"));
    if (event.key === "Escape") {
      resultsNode.classList.remove("active");
      searchInput.blur();
    } else if (event.key === "ArrowDown" && links.length) {
      event.preventDefault();
      activeIdx = (activeIdx + 1) % links.length;
      updateActiveItem(links);
    } else if (event.key === "ArrowUp" && links.length) {
      event.preventDefault();
      activeIdx = (activeIdx - 1 + links.length) % links.length;
      updateActiveItem(links);
    } else if (event.key === "Enter") {
      if (activeIdx >= 0 && links[activeIdx]) {
        event.preventDefault();
        window.location.href = links[activeIdx].href;
      } else if (searchInput.value.trim()) {
        event.preventDefault();
        window.location.href = resolveSiteUrl(`search.html?q=${encodeURIComponent(searchInput.value.trim())}`);
      }
    }
  });

  const heroForm = document.getElementById("hero-search-form");
  const heroInput = document.getElementById("hero-search-input");
  if (heroForm && heroInput) {
    heroForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const q = heroInput.value.trim();
      window.location.href = resolveSiteUrl(q ? `search.html?q=${encodeURIComponent(q)}` : "search.html");
    });
  }

  const initialQuery = new URLSearchParams(window.location.search).get("q");
  if (initialQuery && initialQuery.trim() && !document.getElementById("full-search-input")) {
    searchInput.value = initialQuery.trim();
    runSearch();
  }

  document.addEventListener("click", (event) => {
    if (!resultsNode.contains(event.target) && event.target !== searchInput) {
      resultsNode.classList.remove("active");
    }
  });
}

function setupFullSearchPage() {
  const input = document.getElementById("full-search-input");
  const catSelect = document.getElementById("search-filter-category");
  const stateSelect = document.getElementById("search-filter-state");
  const statusSelect = document.getElementById("search-filter-status");
  const sortSelect = document.getElementById("search-filter-sort");
  const listNode = document.getElementById("full-search-results");
  const countNode = document.getElementById("full-search-count");
  if (!input || !listNode) return;

  const posts = getSortedPosts();
  const params = new URLSearchParams(window.location.search);
  if (params.get("q")) input.value = params.get("q");
  if (params.get("category") && catSelect) catSelect.value = params.get("category");
  if (params.get("state") && stateSelect) stateSelect.value = params.get("state");

  const render = () => {
    const q = input.value.trim();
    const cat = catSelect ? catSelect.value : "";
    const st = stateSelect ? stateSelect.value : "";
    const status = statusSelect ? statusSelect.value : "all";
    const sortBy = sortSelect ? sortSelect.value : "updated";

    let results = q ? searchPosts(posts, q) : posts.slice();
    if (cat) results = results.filter((p) => matchesCategory(p, cat));
    if (st) results = results.filter((p) => String(p.state || "Bihar").toLowerCase() === st.toLowerCase());
    if (status && status !== "all") results = results.filter((p) => statusGroup(p.status) === status);

    if (!q || sortBy !== "updated") {
      if (sortBy === "published-desc") {
        results.sort((a, b) => parseDate(b.date) - parseDate(a.date));
      } else if (sortBy === "published-asc") {
        results.sort((a, b) => parseDate(a.date) - parseDate(b.date));
      }
    }

    if (countNode) {
      countNode.textContent = `${results.length} ${results.length === 1 ? "update" : "updates"} found`;
    }

    if (!results.length) {
      listNode.innerHTML = `<li class="filter-empty-state"><span>No matching updates found. Try broadening your search terms or clearing a filter.</span></li>`;
      return;
    }

    listNode.innerHTML = results.map((p) => renderRichUpdateItem(p, true, true)).join("");
  };

  [input, catSelect, stateSelect, statusSelect, sortSelect].forEach((el) => {
    if (el) el.addEventListener(el.tagName === "INPUT" ? "input" : "change", render);
  });

  document.querySelectorAll("[data-quick-search]").forEach((btn) => {
    btn.addEventListener("click", () => {
      input.value = btn.getAttribute("data-quick-search") || "";
      render();
      input.focus();
    });
  });

  render();
}

function setupActiveNavigation() {
  const links = document.querySelectorAll("#main-menu a");
  if (!links.length) return;

  const path = window.location.pathname.toLowerCase();
  let targetSection = "index.html";

  if (path.includes("bihar-updates")) targetSection = "bihar-updates.html";
  else if (path.includes("latest-result") || path.includes("/posts/results/")) targetSection = "latest-result.html";
  else if (path.includes("admit-card") || path.includes("/posts/admit-card/") || path.includes("ignou-hall-ticket")) targetSection = "admit-card.html";
  else if (path.includes("latest-jobs") || path.includes("/posts/jobs/")) targetSection = "latest-jobs.html";
  else if (path.includes("answer-key") || path.includes("/posts/answer-key/")) targetSection = "answer-key.html";
  else if (path.includes("syllabus") || path.includes("/posts/syllabus/")) targetSection = "syllabus.html";
  else if (path.includes("university") || path.includes("/posts/university/")) targetSection = "university.html";
  else if (path.includes("bihar-board") || path.includes("scrutiny-result")) targetSection = "bihar-board.html";
  else if (path.includes("central-jobs")) targetSection = "central-jobs.html";
  else if (path.includes("entrance-exams")) targetSection = "entrance-exams.html";
  else if (path.includes("scholarships")) targetSection = "scholarships.html";
  else if (path.includes("state-exams")) targetSection = "state-exams.html";
  else if (path.includes("admission") || path.includes("/posts/admission/")) targetSection = "admission.html";
  else if (path.includes("contact")) targetSection = "contact.html";

  links.forEach((link) => {
    const href = (link.getAttribute("href") || "").toLowerCase();
    if (href.endsWith(targetSection)) {
      link.classList.add("active");
      link.setAttribute("aria-current", "page");
    }
  });
}

function setupArticleEnhancements() {
  const article = document.querySelector("main article.post-header");
  if (!article) return;

  const main = article.closest("main");
  if (!main) return;

  // Create 2-column article layout + sidebar if not already present
  let layout = main.querySelector(".article-layout");
  let sidebar = main.querySelector(".article-sidebar");

  if (!layout) {
    layout = document.createElement("div");
    layout.className = "article-layout";

    const mainCol = document.createElement("div");
    mainCol.className = "article-main";

    sidebar = document.createElement("aside");
    sidebar.className = "article-sidebar";
    sidebar.setAttribute("aria-label", "Article navigation and related updates");

    article.parentNode.insertBefore(layout, article);
    mainCol.appendChild(article);
    layout.appendChild(mainCol);
    layout.appendChild(sidebar);
  }

  // Build Table of Contents + Mobile Horizontal Quick-Jump Pill Bar for easy phone navigation
  const headings = Array.from(article.querySelectorAll("h2"));
  if (headings.length >= 2) {
    headings.forEach((h, idx) => {
      if (!h.id) {
        h.id = slugify(h.textContent) || `section-${idx + 1}`;
      }
    });

    if (!article.querySelector(".post-quick-nav")) {
      const shortPillLabel = (txt) => {
        const s = txt.trim();
        if (/important links|useful|official links/i.test(s)) return "⚡ Direct Links";
        if (/vacancy|breakdown|post details/i.test(s)) return "📋 Vacancy";
        if (/important dates|schedule|timetable|routine|time table|timeline/i.test(s)) return "📅 Dates & Schedule";
        if (/fee|age|pay|salary/i.test(s)) return "💰 Fee, Age & Pay";
        if (/qualifying|passing|cut[- ]?off|normalization|marking/i.test(s)) return "🎯 Passing Marks";
        if (/selection|pattern|syllabus/i.test(s)) return "📚 Pattern & Syllabus";
        if (/how to|apply|download|check|steps/i.test(s)) return "📝 How to Apply";
        if (/guideline|instruction|document|hall/i.test(s)) return "✅ Guidelines";
        if (/faq|question/i.test(s)) return "❓ FAQs";
        if (/related/i.test(s)) return "🔗 Related";
        if (/highlight|overview|summary|status|eligibility/i.test(s)) return "📌 Overview";
        return s.length > 16 ? s.slice(0, 15).trim() + "…" : s;
      };
      const seenPillLabels = new Set();
      const pillHtml = headings
        .map((h) => {
          const lbl = shortPillLabel(h.textContent);
          if (seenPillLabels.has(lbl)) return "";
          seenPillLabels.add(lbl);
          const isLinks = /important links|useful|official links/i.test(h.textContent);
          return `<a class="qnav-pill${isLinks ? " qnav-pill-primary" : ""}" href="#${escapeHtml(h.id)}">${escapeHtml(lbl)}</a>`;
        })
        .filter(Boolean)
        .slice(0, 7)
        .join("");
      const qnav = document.createElement("nav");
      qnav.className = "post-quick-nav";
      qnav.setAttribute("aria-label", "Quick jump to post sections");
      qnav.innerHTML = pillHtml;
      const metaP = article.querySelector("p:first-of-type");
      if (metaP && metaP.parentNode) {
        metaP.parentNode.insertBefore(qnav, metaP.nextSibling);
      } else {
        const h1Node = article.querySelector("h1");
        if (h1Node && h1Node.parentNode) h1Node.parentNode.insertBefore(qnav, h1Node.nextSibling);
      }
    }

    if (headings.length >= 3 && sidebar && !sidebar.querySelector(".toc-card")) {
      const tocItems = headings.map((h) => `<li><a href="#${escapeHtml(h.id)}">${escapeHtml(h.textContent.trim())}</a></li>`);
      const tocCard = document.createElement("section");
      tocCard.className = "sidebar-card toc-card";
      tocCard.innerHTML = `<h2>On This Page</h2><ul class="toc-list">${tocItems.join("")}</ul>`;
      sidebar.appendChild(tocCard);
    }
  }

  // Populate Related / Latest Updates in Sidebar + Prev/Next links
  const posts = getSortedPosts();
  const currentPath = window.location.pathname.toLowerCase();
  const currentIndex = posts.findIndex((p) => currentPath.endsWith(p.url.toLowerCase()));
  const currentPost = currentIndex >= 0 ? posts[currentIndex] : null;

  if (sidebar && !sidebar.querySelector(".sidebar-updates-card") && posts.length) {
    const related = posts
      .filter((p, idx) => idx !== currentIndex && (!currentPost || matchesCategory(p, currentPost.category)))
      .slice(0, 5);
    const fallback = related.length ? related : posts.filter((_, idx) => idx !== currentIndex).slice(0, 5);

    const relCard = document.createElement("section");
    relCard.className = "sidebar-card sidebar-updates-card";
    relCard.innerHTML = `
      <h2>Latest Updates</h2>
      <ul class="sidebar-list">
        ${fallback
          .map((p) => {
            const urgent = isUrgentLastDate(p);
            const cls = urgent ? ' class="urgent-last-date"' : "";
            const linkStyle = urgent ? ' class="urgent-last-date-link" style="color:#dc2626;font-weight:700;"' : "";
            return `
          <li${cls}>
            <a href="${escapeHtml(resolveSiteUrl(p.url))}"${linkStyle}>${escapeHtml(p.title)}</a>
            <small>${escapeHtml(p.shortName || p.organization || "BiharResult.Live")} &bull; ${escapeHtml(formatDate(p.lastUpdated || p.date))}</small>
          </li>`;
          })
          .join("")}
      </ul>
    `;
    sidebar.appendChild(relCard);
  }

  // Inject mobile-friendly Instant Alert Retention Strip (WhatsApp / Telegram / Android App)
  if (!article.querySelector(".alert-retention-strip")) {
    const strip = document.createElement("section");
    strip.className = "alert-retention-strip";
    strip.setAttribute("aria-label", "Instant Exam Alerts");
    strip.innerHTML = `
      <div class="alert-retention-text">
        <strong>Never Miss a Last Date, Admit Card or Result!</strong>
        <span>रोज़ाना सत्यापित सरकारी नौकरी, एडमिट कार्ड और रिजल्ट अलर्ट तुरंत पाने के लिए जुड़ें:</span>
      </div>
      <div class="alert-retention-actions">
        <a class="ret-btn ret-wa" href="https://whatsapp.com/channel/0029Vb9gUBXGE56kppWg8C40" target="_blank" rel="noopener noreferrer">Join WhatsApp</a>
        <a class="ret-btn ret-tg" href="https://t.me/biharresultlive" target="_blank" rel="noopener noreferrer">Join Telegram</a>
        <a class="ret-btn ret-app" href="${escapeHtml(resolveSiteUrl("download-app.html"))}">Android App</a>
      </div>
    `;
    const disclaimer = article.querySelector(".disclaimer-box");
    if (disclaimer && disclaimer.parentNode) {
      disclaimer.parentNode.insertBefore(strip, disclaimer);
    } else {
      article.appendChild(strip);
    }
  }

  setupArticleAgeCalculator(article, currentPost);

  if (currentIndex >= 0 && !article.querySelector(".important-links-table")) {
    const p = currentPost;
    const cat = String(p.category || "").toLowerCase();
    const orgLabel = p.shortName || p.organization || "Official";
    const officialUrl = p.officialWebsite || "https://biharresult.live/";
    const noteText = p.badge || p.status || "";

    let primaryLabel = "Apply Online";
    let noticeLabel = "Download Official Notification";
    if (cat.includes("admit card")) {
      primaryLabel = "Download Admit Card";
      noticeLabel = "Check Exam Notice / Schedule";
    } else if (cat.includes("answer key")) {
      primaryLabel = "Download Answer Key";
      noticeLabel = "Raise Objection / Official Notice";
    } else if (cat.includes("result") || cat.includes("merit")) {
      primaryLabel = "Check Result / Merit List";
      noticeLabel = "Official Result Notice";
    } else if (cat.includes("admission")) {
      primaryLabel = "Apply Online / Counselling";
      noticeLabel = "Download Admission Notice";
    } else if (cat.includes("syllabus")) {
      primaryLabel = "Download Official Syllabus";
      noticeLabel = "Check Exam Pattern & Notice";
    } else if (cat.includes("university")) {
      primaryLabel = "Check University Result / Notice";
      noticeLabel = "Official Examination Portal";
    }

    const existingOfficialAnchors = Array.from(article.querySelectorAll('a[href^="http"]')).filter(
      (a) => !a.href.includes("biharresult.live") && !a.href.includes("t.me/") && !a.href.includes("whatsapp.com/")
    );
    const portalAnchor =
      existingOfficialAnchors.find((a) => !/\.pdf(?:[?#]|$)/i.test(a.href) && /apply|portal|login|online|register|admit|result|scorecard/i.test(`${a.textContent} ${a.href}`)) ||
      existingOfficialAnchors.find((a) => !/\.pdf(?:[?#]|$)/i.test(a.href));
    const noticeAnchor =
      existingOfficialAnchors.find((a) => /\.pdf(?:[?#]|$)/i.test(a.href) || /notice|advt|notification|schedule|pdf/i.test(a.textContent)) ||
      existingOfficialAnchors[1];
    const primaryHref = (portalAnchor && portalAnchor.href) || officialUrl;
    const secondaryHref = (noticeAnchor && noticeAnchor.href) || officialUrl;

    const section = document.createElement("section");
    section.className = "important-links-section";
    section.setAttribute("aria-label", "Important Official Links");
    section.innerHTML = `
      <h2>Some Useful Important Links</h2>
      <div class="table-wrap">
        <table class="important-links-table">
          <tbody>
            <tr>
              <th>${escapeHtml(primaryLabel)}</th>
              <td>
                <a class="imp-click-link" href="${escapeHtml(primaryHref)}" target="_blank" rel="nofollow noopener noreferrer">Click Here</a>
                ${noteText ? `<span class="imp-link-note">${escapeHtml(noteText)}</span>` : ""}
              </td>
            </tr>
            <tr>
              <th>${escapeHtml(noticeLabel)}</th>
              <td><a class="imp-click-link" href="${escapeHtml(secondaryHref)}" target="_blank" rel="nofollow noopener noreferrer">Click Here</a></td>
            </tr>
            <tr>
              <th>Check Latest Sarkari Result</th>
              <td><a class="imp-click-link" href="${escapeHtml(resolveSiteUrl("latest-result.html"))}">Click Here</a></td>
            </tr>
            <tr>
              <th>${escapeHtml(orgLabel)} Official Website</th>
              <td><a class="imp-click-link" href="${escapeHtml(officialUrl)}" target="_blank" rel="nofollow noopener noreferrer">Click Here</a></td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    const anchorBefore =
      article.querySelector(".notice-box") ||
      article.querySelector(".hindi-summary-box") ||
      article.querySelector(".discover-hero");
    if (anchorBefore && anchorBefore.parentNode) {
      anchorBefore.parentNode.insertBefore(section, anchorBefore.nextSibling);
    } else {
      const disclaimer = article.querySelector(".disclaimer-box");
      if (disclaimer && disclaimer.parentNode) disclaimer.parentNode.insertBefore(section, disclaimer);
      else article.appendChild(section);
    }
  }

  if (currentIndex >= 0 && !article.querySelector(".post-prev-next")) {
    const prevPost = currentIndex > 0 ? posts[currentIndex - 1] : null;
    const nextPost = currentIndex < posts.length - 1 ? posts[currentIndex + 1] : null;
    if (prevPost || nextPost) {
      const navBox = document.createElement("nav");
      navBox.className = "post-prev-next";
      navBox.setAttribute("aria-label", "Adjacent updates");
      navBox.innerHTML = `
        ${prevPost ? `<a href="${escapeHtml(resolveSiteUrl(prevPost.url))}"><span>&larr; Newer Update</span>${escapeHtml(prevPost.title)}</a>` : "<div></div>"}
        ${nextPost ? `<a href="${escapeHtml(resolveSiteUrl(nextPost.url))}"><span>Older Update &rarr;</span>${escapeHtml(nextPost.title)}</a>` : ""}
      `;
      article.appendChild(navBox);
    }
  }
}

function setupMenuToggle() {
  const btn = document.getElementById("menu-toggle");
  const nav = document.getElementById("main-menu");
  if (!btn || !nav) return;

  btn.innerHTML = `<span class="menu-toggle-icon" aria-hidden="true"></span><span class="menu-toggle-text">Menu</span>`;

  btn.addEventListener("click", () => {
    const isOpen = nav.classList.toggle("open");
    btn.setAttribute("aria-expanded", String(isOpen));
  });
}

function setupBrandHomeNavigation() {
  const brand = document.querySelector(".brand-wrap");
  const homeLink = document.querySelector('#main-menu a[href$="index.html"]');
  if (!brand || !homeLink) return;
  if (brand.closest("a")) return;

  const href = homeLink.getAttribute("href");
  if (!href) return;

  brand.classList.add("brand-clickable");
  brand.setAttribute("role", "link");
  brand.setAttribute("tabindex", "0");

  const goHome = () => {
    window.location.href = href;
  };

  brand.addEventListener("click", goHome);
  brand.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      goHome();
    }
  });
}

function setupFaqAccordion() {
  const buttons = document.querySelectorAll(".faq-question");
  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const wrapper = button.closest(".faq-item");
      if (!wrapper) return;
      wrapper.classList.toggle("open");
      const expanded = wrapper.classList.contains("open");
      button.setAttribute("aria-expanded", String(expanded));
    });
  });
}

function setupSeamlessTicker() {
  const ticker = document.querySelector(".ticker-content");
  if (!ticker || ticker.dataset.seamless === "true") return;
  const html = ticker.innerHTML.trim();
  if (!html) return;
  ticker.dataset.seamless = "true";
  ticker.classList.add("is-seamless");
  ticker.innerHTML = `<span class="ticker-track-seg">${html}</span><span class="ticker-track-seg" aria-hidden="true">${html}</span>`;
}

function setupBackToTop() {
  const btn = document.getElementById("back-to-top");
  if (!btn) return;

  let ticking = false;
  let shown = false;

  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const shouldShow = window.scrollY > 350;
        if (shouldShow !== shown) {
          shown = shouldShow;
          btn.classList.toggle("show", shouldShow);
        }
        ticking = false;
      });
    },
    { passive: true }
  );

  btn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function computeExactAge(dobStr, asOnStr) {
  const dob = new Date(`${dobStr}T00:00:00`);
  const ref = new Date(`${asOnStr}T00:00:00`);
  if (Number.isNaN(dob.getTime()) || Number.isNaN(ref.getTime()) || dob > ref) return null;

  let years = ref.getFullYear() - dob.getFullYear();
  let months = ref.getMonth() - dob.getMonth();
  let days = ref.getDate() - dob.getDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(ref.getFullYear(), ref.getMonth(), 0).getDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }
  return { years, months, days };
}

function mountAgeCalculator(container, opts = {}) {
  if (!container) return;
  const minAge = Number(opts.minAge) || 18;
  const maxAge = Number(opts.maxAge) || 37;
  const defaultAsOn = opts.asOnDate || "2026-08-01";
  const showFullLink = Boolean(opts.showFullLink);
  const uid = `ac-${Math.random().toString(36).slice(2, 7)}`;

  container.innerHTML = `
    <div class="age-calc-head">
      <h3>${escapeHtml(opts.heading || "Check Your Age Eligibility")}</h3>
      <span class="age-calc-sub">${opts.hasRange ? `Range: ${minAge}–${maxAge} yrs (General)` : "Exact Years, Months & Days"}</span>
    </div>
    <div class="age-calc-grid">
      <div class="age-calc-field">
        <label for="${uid}-dob">Date of Birth</label>
        <input id="${uid}-dob" type="date" max="2020-12-31">
      </div>
      <div class="age-calc-field">
        <label for="${uid}-ason">Age As On Date</label>
        <input id="${uid}-ason" type="date" value="${escapeHtml(defaultAsOn)}">
      </div>
      <div class="age-calc-field">
        <label for="${uid}-cat">Category (Relaxation)</label>
        <select id="${uid}-cat">
          <option value="0">General / UR (+0 yrs)</option>
          <option value="3">OBC / BC / EBC / Female (+3 yrs)</option>
          <option value="5">SC / ST (+5 yrs)</option>
          <option value="10">PwD (+10 yrs)</option>
        </select>
      </div>
      <div class="age-calc-field">
        <button type="button" class="age-calc-btn" id="${uid}-btn">Calculate Age</button>
      </div>
    </div>
    <div id="${uid}-out" class="age-calc-output" aria-live="polite"></div>
    ${showFullLink ? `<p style="margin:0.55rem 0 0;font-size:0.78rem;color:var(--text-muted);">Note: Verify exact cut-off date &amp; category relaxation in the official PDF. <a href="${escapeHtml(resolveSiteUrl("age-calculator.html"))}">Open Full Exam Age Calculator &rarr;</a></p>` : ""}
  `;

  const dobEl = container.querySelector(`#${uid}-dob`);
  const asOnEl = container.querySelector(`#${uid}-ason`);
  const catEl = container.querySelector(`#${uid}-cat`);
  const btnEl = container.querySelector(`#${uid}-btn`);
  const outEl = container.querySelector(`#${uid}-out`);

  let curMin = minAge;
  let curMax = maxAge;
  let curHasRange = Boolean(opts.hasRange);

  const runCalc = () => {
    const res = computeExactAge(dobEl.value, asOnEl.value);
    if (!res) {
      outEl.className = "age-calc-output show no";
      outEl.innerHTML = "<strong>Please enter a valid Date of Birth</strong> (must be earlier than the As On Date).";
      return;
    }

    const relax = Number(catEl.value) || 0;
    const effMax = curMax + relax;
    const ageLine = `<strong>Your Exact Age:</strong> ${res.years} Years, ${res.months} Months, ${res.days} Days`;

    if (!curHasRange) {
      outEl.className = "age-calc-output show info";
      outEl.innerHTML = `${ageLine} (as on ${escapeHtml(formatDate(asOnEl.value))}).`;
      return;
    }

    const tooYoung = res.years < curMin;
    const tooOld = res.years > effMax || (res.years === effMax && (res.months > 0 || res.days > 0));

    if (!tooYoung && !tooOld) {
      outEl.className = "age-calc-output show ok";
      outEl.innerHTML = `${ageLine}<br><strong>Eligible</strong> for ${curMin}–${effMax} years range${relax ? ` (including +${relax} yrs relaxation)` : ""}. Confirm final rules in official notice.`;
    } else if (tooYoung) {
      outEl.className = "age-calc-output show no";
      outEl.innerHTML = `${ageLine}<br><strong>Below Minimum Age (${curMin} yrs)</strong> as on ${escapeHtml(formatDate(asOnEl.value))}.`;
    } else {
      outEl.className = "age-calc-output show no";
      outEl.innerHTML = `${ageLine}<br><strong>Above Upper Limit (${effMax} yrs)</strong> as on ${escapeHtml(formatDate(asOnEl.value))}. Check official notice for additional relaxation.`;
    }
  };

  btnEl.addEventListener("click", runCalc);
  dobEl.addEventListener("change", () => { if (dobEl.value) runCalc(); });
  asOnEl.addEventListener("change", () => { if (dobEl.value) runCalc(); });
  catEl.addEventListener("change", () => { if (dobEl.value) runCalc(); });

  return {
    setPreset(min, max, asOn, label) {
      curMin = min;
      curMax = max;
      curHasRange = true;
      if (asOn) asOnEl.value = asOn;
      const sub = container.querySelector(".age-calc-sub");
      if (sub) sub.textContent = `${label}: ${min}–${max} yrs (General)`;
      if (dobEl.value) runCalc();
    }
  };
}

function setupArticleAgeCalculator(article, currentPost) {
  if (!article || article.querySelector(".age-calc-card")) return;
  const path = window.location.pathname.toLowerCase();
  const isJobOrAdmission = path.includes("/posts/jobs/") || path.includes("/posts/admission/");
  if (!isJobOrAdmission) return;

  const headings = Array.from(article.querySelectorAll("h2, h3"));
  const ageHeading = headings.find((h) => /age\s*limit|eligibility/i.test(h.textContent));

  const bodyText = article.textContent || "";
  const rangeMatch = bodyText.match(/\b(1[6-9]|2[0-5])\s*(?:to|–|-)\s*(2[5-9]|3[0-9]|4[0-5])\s*years/i);
  const minMatch = bodyText.match(/minimum\s*age[^0-9]{0,20}(\d{2})/i);
  const maxMatch = bodyText.match(/maximum\s*age[^0-9]{0,30}(\d{2})/i);

  let minAge = 18;
  let maxAge = 37;
  let hasRange = false;
  if (rangeMatch) {
    minAge = Number(rangeMatch[1]);
    maxAge = Number(rangeMatch[2]);
    hasRange = true;
  } else if (minMatch && maxMatch) {
    minAge = Number(minMatch[1]);
    maxAge = Number(maxMatch[2]);
    hasRange = true;
  }

  const card = document.createElement("section");
  card.className = "age-calc-card";
  card.setAttribute("aria-label", "Age Eligibility Calculator");

  if (ageHeading) {
    let insertAfter = ageHeading;
    while (insertAfter.nextElementSibling && !/^H[1-3]$/.test(insertAfter.nextElementSibling.tagName) && !insertAfter.nextElementSibling.classList.contains("important-links-section")) {
      insertAfter = insertAfter.nextElementSibling;
    }
    insertAfter.parentNode.insertBefore(card, insertAfter.nextSibling);
  } else {
    const imp = article.querySelector(".important-links-section") || article.querySelector(".disclaimer-box");
    if (imp && imp.parentNode) imp.parentNode.insertBefore(card, imp);
    else article.appendChild(card);
  }

  mountAgeCalculator(card, {
    heading: `Age Calculator — ${(currentPost && currentPost.shortName) || "Check Eligibility"}`,
    minAge,
    maxAge,
    hasRange,
    asOnDate: "2026-08-01",
    showFullLink: true
  });
}

function setupStandaloneAgeCalculator() {
  const node = document.getElementById("standalone-age-calc");
  if (!node) return;
  const api = mountAgeCalculator(node, {
    heading: "Calculate Your Exact Age & Exam Eligibility",
    minAge: 18,
    maxAge: 37,
    hasRange: true,
    asOnDate: "2026-08-01",
    showFullLink: false
  });
  document.querySelectorAll("[data-age-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [min, max, asOn] = (btn.getAttribute("data-age-preset") || "18,37,2026-08-01").split(",");
      api.setPreset(Number(min), Number(max), asOn, btn.textContent.trim());
    });
  });
}

function highlightUrgentNoticeBoxes() {
  document.querySelectorAll(".notice-box").forEach((box) => {
    const text = box.textContent || "";
    if (/last\s*date|अंतिम\s*तिथि|⚠️/i.test(text)) {
      box.classList.add("notice-box-urgent");
      box.style.border = "1px solid #f87171";
      box.style.borderLeft = "5px solid #dc2626";
      box.style.background = "linear-gradient(90deg, #fef2f2 0%, #fee2e2 100%)";
      box.style.color = "#b91c1c";
    }
  });
}

function updateYear() {
  document.querySelectorAll(".current-year").forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });
}

function setupInstantLinkPrefetch() {
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (conn && (conn.saveData || /2g/.test(String(conn.effectiveType || "")))) return;

  const prefetched = new Set();
  const MAX_PREFETCH = 24;
  let hoverTimer = null;

  const prefetchHref = (anchor) => {
    if (!anchor || prefetched.size >= MAX_PREFETCH) return;
    const rawHref = anchor.getAttribute("href");
    if (!rawHref || /^(?:#|mailto:|tel:|javascript:)/i.test(rawHref)) return;
    let url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch (_) {
      return;
    }
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && url.search === window.location.search) return;
    if (!/\.html$|^\/$/.test(url.pathname)) return;
    const key = `${url.pathname}${url.search}`;
    if (prefetched.has(key)) return;
    prefetched.add(key);

    const link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "document";
    link.href = url.href;
    document.head.appendChild(link);
  };

  document.addEventListener(
    "pointerover",
    (event) => {
      if (event.pointerType === "touch") return;
      const anchor = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      if (!anchor) return;
      window.clearTimeout(hoverTimer);
      hoverTimer = window.setTimeout(() => prefetchHref(anchor), 65);
    },
    { passive: true }
  );

  document.addEventListener(
    "touchstart",
    (event) => {
      const anchor = event.target && event.target.closest ? event.target.closest("a[href]") : null;
      if (anchor) prefetchHref(anchor);
    },
    { passive: true }
  );
}

function runWhenIdle(fn, timeout = 1200) {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(fn, { timeout });
  } else {
    window.setTimeout(fn, 0);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  // Critical above-the-fold UI first
  setupActiveNavigation();
  renderLatestUpdates();
  renderPriorityUpdates();
  renderCategoryLists();
  renderDynamicImportantLinks();
  setupArticleEnhancements();
  setupMenuToggle();
  setupBrandHomeNavigation();
  setupSearch();
  setupFullSearchPage();

  // Defer non-critical enhancements to keep main thread responsive
  runWhenIdle(() => {
    highlightUrgentNoticeBoxes();
    setupStandaloneAgeCalculator();
    setupSeamlessTicker();
    setupFaqAccordion();
    setupBackToTop();
    updateYear();
    setupInstantLinkPrefetch();
    unregisterServiceWorkers();
  });
});

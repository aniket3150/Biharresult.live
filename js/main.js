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
  if (!raw || /^(?:https?:|mailto:|tel:|#|\/)/i.test(raw)) return raw;
  return `${getRootPrefix()}${raw}`;
}

function unregisterServiceWorkers() {
  if (!("serviceWorker" in navigator)) return;

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => {
        registrations.forEach((registration) => registration.unregister());
      })
      .catch(() => {
        // Ignore cleanup failures in unsupported/locked-down browsers.
      });
  });
}

function getSortedPosts() {
  const data = Array.isArray(window.postsData) ? window.postsData : [];
  return data.slice().sort((a, b) => {
    const aUpdated = parseDate(a.lastUpdated || a.date);
    const bUpdated = parseDate(b.lastUpdated || b.date);
    if (bUpdated !== aUpdated) return bUpdated - aUpdated;
    const aPublished = parseDate(a.date);
    const bPublished = parseDate(b.date);
    if (bPublished !== aPublished) return bPublished - aPublished;
    return Number(b.id || 0) - Number(a.id || 0);
  });
}

function formatDate(value) {
  if (!value) return "To Be Updated";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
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
    .map((item) => ({
      title: item.title,
      url: item.url,
      updated: item.updated || item.lastUpdated || item.date || "",
      date: item.date || item.published || item.updated || item.lastUpdated || ""
    }))
    .sort((a, b) => parseDate(b.updated || b.date) - parseDate(a.updated || a.date));
}

function slugify(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function statusClass(status) {
  const key = String(status || "").toLowerCase();
  if (key.includes("released") || key.includes("available") || key.includes("out")) return "status-released";
  if (key.includes("open") || key === "new") return "status-new";
  if (key.includes("expected") || key.includes("soon") || key.includes("apply from")) return "status-expected";
  if (key.includes("closed") || key.includes("passed") || key.includes("expired")) return "status-closed";
  if (key.includes("latest update")) return "status-latest-update";
  if (key.includes("to be updated")) return "status-to-be-updated";
  return "status-latest-update";
}

function statusGroup(status) {
  const key = String(status || "").toLowerCase();
  if (key.includes("released")) return "released";
  if (key.includes("open") || key === "new" || key.includes("latest update")) return "active";
  if (key.includes("expected") || key.includes("apply from")) return "upcoming";
  if (key.includes("closed") || key.includes("passed") || key.includes("expired")) return "closed";
  return "other";
}

function findPostByUrl(url) {
  const clean = String(url || "").replace(/^\.\.\//g, "").replace(/^\//, "");
  return getSortedPosts().find((p) => p.url === clean || clean.endsWith(p.url));
}

function renderRichUpdateItem(post, showDetailLink = true) {
  const href = escapeHtml(resolveSiteUrl(post.url));
  const title = escapeHtml(post.title);
  const status = post.status ? `<span class="status-badge ${statusClass(post.status)}">${escapeHtml(post.status)}</span>` : "";
  const org = post.shortName || post.organization ? `<span>${escapeHtml(post.shortName || post.organization)}</span>` : "";
  const updated = escapeHtml(formatUpdateValue(post.lastUpdated || post.updated || post.date));
  const detailLink = showDetailLink ? `<a class="update-detail-link" href="${href}">View Details &rarr;</a>` : "";

  return `
    <li data-status-group="${escapeHtml(statusGroup(post.status))}" data-search-text="${escapeHtml(`${post.title} ${post.organization || ""} ${post.shortName || ""} ${post.category || ""} ${post.status || ""}`.toLowerCase())}">
      <div class="update-item">
        <div class="update-item-top">
          <a class="update-item-title" href="${href}">${title}</a>
          ${status}
        </div>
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
      .slice(0, 8)
      .map((item) => {
        const matched = findPostByUrl(item.url);
        return renderRichUpdateItem(
          {
            title: item.title,
            url: item.url,
            updated: item.updated,
            status: matched ? matched.status : "Latest Update",
            shortName: matched ? matched.shortName || matched.organization : "Official Notice"
          },
          true
        );
      })
      .join("");
    return;
  }

  const posts = getSortedPosts().slice(0, 8);
  latestNode.innerHTML = posts.map((post) => renderRichUpdateItem(post, true)).join("");
}

function renderPriorityUpdates() {
  const node = document.getElementById("priority-updates-list");
  if (!node) return;

  const posts = getSortedPosts()
    .filter((post) => Boolean(post.priority) && statusGroup(post.status) !== "closed")
    .slice(0, 6);

  node.innerHTML = posts
    .map((post) => {
      const href = escapeHtml(resolveSiteUrl(post.url));
      const badge = post.badge || post.status || "Notice";
      return `
        <li>
          <div class="update-item">
            <div class="update-item-top">
              <a class="update-item-title" href="${href}">${escapeHtml(post.title)}</a>
              <span class="status-badge ${statusClass(post.status)}">${escapeHtml(badge)}</span>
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
  const blocks = document.querySelectorAll("[data-post-category]");

  blocks.forEach((block) => {
    const category = block.getAttribute("data-post-category") || "";
    const max = Number(block.getAttribute("data-max")) || 8;
    const filtered = posts.filter((post) => matchesCategory(post, category)).slice(0, max);

    if (!filtered.length) {
      block.innerHTML = `<li><span>Official update will be added after announcement.</span></li>`;
      return;
    }

    const isCompactPanel = block.classList.contains("category-panel-list") || block.classList.contains("latest-result-blink-list");
    if (isCompactPanel) {
      block.innerHTML = filtered
        .map((post) => {
          const href = escapeHtml(resolveSiteUrl(post.url));
          const status = post.status ? `<span class="status-badge ${statusClass(post.status)}">${escapeHtml(post.status)}</span>` : "";
          return `
            <li>
              <a href="${href}">${escapeHtml(post.title)}</a>
              <div class="meta-row">
                <span>${escapeHtml(formatDate(post.lastUpdated || post.date))}</span>
                ${status}
              </div>
            </li>
          `;
        })
        .join("");
      return;
    }

    block.innerHTML = filtered.map((post) => renderRichUpdateItem(post, true)).join("");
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

function setupSearch() {
  const posts = getSortedPosts();
  const searchInput = document.getElementById("search-input");
  const resultsNode = document.getElementById("search-results");
  if (!searchInput || !resultsNode) return;

  const runSearch = () => {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) {
      resultsNode.classList.remove("active");
      resultsNode.innerHTML = "";
      return;
    }

    const matches = posts.filter((post) => {
      const haystack = [
        post.title,
        post.category,
        post.organization,
        post.shortName,
        post.status,
        Array.isArray(post.keywords) ? post.keywords.join(" ") : ""
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });

    if (!matches.length) {
      resultsNode.classList.add("active");
      resultsNode.innerHTML = `<p style="padding:0.85rem;margin:0;color:#475569;">No update found for "<strong>${escapeHtml(searchInput.value.trim())}</strong>". Try searching BPSC, BSSC, Bihar Board, or Admit Card.</p>`;
      return;
    }

    resultsNode.classList.add("active");
    const shown = matches.slice(0, 12);
    resultsNode.innerHTML = `
      <div class="search-results-head">${matches.length} ${matches.length === 1 ? "result" : "results"} found</div>
      <ul>${shown
        .map(
          (post) => `
          <li>
            <a href="${escapeHtml(resolveSiteUrl(post.url))}">
              <strong>${escapeHtml(post.title)}</strong>
              <div class="search-result-meta">
                <span>${escapeHtml(post.category)}</span>
                <span>&bull;</span>
                <span>${escapeHtml(post.shortName || post.organization || "Bihar Update")}</span>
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
    if (event.key === "Escape") {
      resultsNode.classList.remove("active");
      searchInput.blur();
    }
  });

  const initialQuery = new URLSearchParams(window.location.search).get("q");
  if (initialQuery && initialQuery.trim()) {
    searchInput.value = initialQuery.trim();
    runSearch();
  }

  document.addEventListener("click", (event) => {
    if (!resultsNode.contains(event.target) && event.target !== searchInput) {
      resultsNode.classList.remove("active");
    }
  });
}

function setupActiveNavigation() {
  const links = document.querySelectorAll("#main-menu a");
  if (!links.length) return;

  const path = window.location.pathname.toLowerCase();
  let targetSection = "index.html";

  if (path.includes("latest-result") || path.includes("/posts/results/")) targetSection = "latest-result.html";
  else if (path.includes("admit-card") || path.includes("/posts/admit-card/") || path.includes("ignou-hall-ticket")) targetSection = "admit-card.html";
  else if (path.includes("latest-jobs") || path.includes("/posts/jobs/")) targetSection = "latest-jobs.html";
  else if (path.includes("answer-key") || path.includes("/posts/answer-key/")) targetSection = "answer-key.html";
  else if (path.includes("syllabus") || path.includes("/posts/syllabus/")) targetSection = "syllabus.html";
  else if (path.includes("university") || path.includes("/posts/university/")) targetSection = "university.html";
  else if (path.includes("bihar-board") || path.includes("scrutiny-result")) targetSection = "bihar-board.html";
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

  // Build Table of Contents for articles with 3+ headings
  const headings = Array.from(article.querySelectorAll("h2"));
  if (headings.length >= 3 && sidebar && !sidebar.querySelector(".toc-card")) {
    const tocItems = headings.map((h, idx) => {
      if (!h.id) {
        h.id = slugify(h.textContent) || `section-${idx + 1}`;
      }
      return `<li><a href="#${escapeHtml(h.id)}">${escapeHtml(h.textContent.trim())}</a></li>`;
    });

    const tocCard = document.createElement("section");
    tocCard.className = "sidebar-card toc-card";
    tocCard.innerHTML = `<h2>On This Page</h2><ul class="toc-list">${tocItems.join("")}</ul>`;
    sidebar.appendChild(tocCard);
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
          .map(
            (p) => `
          <li>
            <a href="${escapeHtml(resolveSiteUrl(p.url))}">${escapeHtml(p.title)}</a>
            <small>${escapeHtml(p.shortName || p.organization || "BiharResult.Live")} &bull; ${escapeHtml(formatDate(p.lastUpdated || p.date))}</small>
          </li>`
          )
          .join("")}
      </ul>
    `;
    sidebar.appendChild(relCard);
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

function setupBackToTop() {
  const btn = document.getElementById("back-to-top");
  if (!btn) return;

  window.addEventListener(
    "scroll",
    () => {
      if (window.scrollY > 350) {
        btn.classList.add("show");
      } else {
        btn.classList.remove("show");
      }
    },
    { passive: true }
  );

  btn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

function updateYear() {
  document.querySelectorAll(".current-year").forEach((node) => {
    node.textContent = String(new Date().getFullYear());
  });
}

document.addEventListener("DOMContentLoaded", () => {
  unregisterServiceWorkers();
  setupActiveNavigation();
  renderLatestUpdates();
  renderPriorityUpdates();
  renderCategoryLists();
  renderDynamicImportantLinks();
  setupSearch();
  setupArticleEnhancements();
  setupMenuToggle();
  setupBrandHomeNavigation();
  setupFaqAccordion();
  setupBackToTop();
  updateYear();
});

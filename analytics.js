(function () {
  const MEASUREMENT_ID = "G-SY60ETQTXP";
  let oneSignalScheduled = false;

  function ensureGtag() {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function gtag() {
      window.dataLayer.push(arguments);
    };
  }

  function trackEvent(name, params) {
    ensureGtag();
    try {
      window.gtag("event", name, params || {});
    } catch (_) {
      // Ignore analytics transport errors
    }
  }

  function loadAnalytics() {
    if (window.__brAnalyticsLoaded) return;
    window.__brAnalyticsLoaded = true;
    ensureGtag();

    window.gtag("js", new Date());
    window.gtag("config", MEASUREMENT_ID, {
      send_page_view: true,
      transport_type: "beacon"
    });

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
    document.head.appendChild(script);
  }

  function setupConversionTracking() {
    if (window.__brEventsBound) return;
    window.__brEventsBound = true;

    document.addEventListener(
      "click",
      (event) => {
        const link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
        if (!link) return;

        const href = link.getAttribute("href") || "";
        const lowerHref = href.toLowerCase();
        const label = (link.textContent || "").trim().slice(0, 120);
        const pagePath = window.location.pathname;

        // 1. Track WhatsApp / Telegram / Instagram / Android App joins (Key Events for retention)
        if (lowerHref.includes("whatsapp.com/channel")) {
          trackEvent("community_join_click", { channel: "whatsapp", page_path: pagePath, link_text: label });
          return;
        }
        if (lowerHref.includes("t.me/biharresultlive")) {
          trackEvent("community_join_click", { channel: "telegram", page_path: pagePath, link_text: label });
          return;
        }
        if (lowerHref.includes("instagram.com/biharresult.live")) {
          trackEvent("community_join_click", { channel: "instagram", page_path: pagePath, link_text: label });
          return;
        }
        if (lowerHref.includes("download-app.html") || lowerHref.endsWith(".apk")) {
          trackEvent("app_download_click", { page_path: pagePath, link_url: href, link_text: label });
          return;
        }

        // 2. Track Urgent Last-Date Alert clicks
        if (link.classList.contains("urgent-last-date-link") || link.closest(".urgent-last-date")) {
          trackEvent("urgent_last_date_click", { page_path: pagePath, link_url: href, link_text: label });
        }

        // 2b. Track Navigation & Category Hub Engagement
        if (link.closest("#main-menu") || link.closest(".hot-links-strip") || link.closest(".hub-quick-strip") || link.closest(".category-panel-foot")) {
          trackEvent("category_hub_click", {
            page_path: pagePath,
            target_url: href,
            hub_label: label
          });
        }

        // 2c. Track Official PDF / Notice / Document Downloads
        if (/\.pdf(?:[?#]|$)/i.test(lowerHref)) {
          trackEvent("file_download", {
            file_extension: "pdf",
            page_path: pagePath,
            link_url: href,
            link_text: label
          });
        }

        // 3. Track Official Government / Exam Portal outbound clicks
        if (
          link.classList.contains("imp-click-link") ||
          (/^https?:\/\//i.test(href) && !lowerHref.includes("biharresult.live"))
        ) {
          let rowLabel = label;
          const row = link.closest("tr");
          if (row) {
            const th = row.querySelector("th");
            if (th && th.textContent) rowLabel = th.textContent.trim().slice(0, 120);
          }
          trackEvent("official_link_click", {
            page_path: pagePath,
            link_url: href,
            link_label: rowLabel
          });
        }
      },
      { passive: true }
    );

    // 4. Track debounced on-site search queries to discover high-demand exams
    let searchTimer = null;
    document.addEventListener(
      "input",
      (event) => {
        const input = event.target;
        if (!input || input.id !== "search-input") return;
        const term = String(input.value || "").trim();
        window.clearTimeout(searchTimer);
        if (term.length < 3) return;
        searchTimer = window.setTimeout(() => {
          trackEvent("site_search", {
            search_term: term.slice(0, 80),
            page_path: window.location.pathname
          });
        }, 900);
      },
      { passive: true }
    );
    // 5. Track 50% and 90% article scroll depth (passive, zero layout thrash)
    if (window.location.pathname.includes("/posts/")) {
      let sent50 = false;
      let sent90 = false;
      let scrollTicking = false;
      const onScrollDepth = () => {
        if (scrollTicking || (sent50 && sent90)) return;
        scrollTicking = true;
        window.requestAnimationFrame(() => {
          scrollTicking = false;
          const docH = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
          const pct = (window.scrollY / docH) * 100;
          if (!sent50 && pct >= 50) {
            sent50 = true;
            trackEvent("article_scroll_depth", { percent: 50, page_path: window.location.pathname });
          }
          if (!sent90 && pct >= 90) {
            sent90 = true;
            trackEvent("article_scroll_depth", { percent: 90, page_path: window.location.pathname });
            window.removeEventListener("scroll", onScrollDepth);
          }
        });
      };
      window.addEventListener("scroll", onScrollDepth, { passive: true });
    }
  }

  function loadOneSignal() {
    if (window.__brOneSignalLoaded) return;
    if (
      !window.isSecureContext ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      typeof Notification === "undefined" ||
      Notification.permission === "denied" ||
      window.top !== window.self
    ) {
      return;
    }
    window.__brOneSignalLoaded = true;
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async function (OneSignal) {
      try {
        await OneSignal.init({
          appId: "16d3d680-0464-4f0f-8c78-aadd487c6370",
          allowLocalhostAsSecureOrigin: false,
          promptOptions: {
            slidedown: {
              prompts: []
            }
          }
        });
      } catch (_) {
        // Ignore browser push/permission restrictions gracefully
      }
    });
    const osScript = document.createElement("script");
    osScript.defer = true;
    osScript.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
    osScript.onerror = function () {};
    document.head.appendChild(osScript);
  }

  function scheduleOneSignal() {
    if (oneSignalScheduled) return;
    oneSignalScheduled = true;

    // Never interrupt initial mobile/desktop reading; only initialize softly after real engagement
    const activate = () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("click", onClick);
      window.setTimeout(() => {
        if (typeof window.requestIdleCallback === "function") {
          window.requestIdleCallback(loadOneSignal, { timeout: 4000 });
          return;
        }
        loadOneSignal();
      }, 2000);
    };
    const onScroll = () => {
      if (window.scrollY > 420) activate();
    };
    const onClick = () => {
      if (Notification && Notification.permission === "granted") activate();
    };
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      window.addEventListener("load", activate, { once: true, passive: true });
      return;
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("click", onClick, { passive: true });
  }

  // Bind lightweight click/search listeners immediately; defer 182KB gtag.js until after load/idle or first user interaction (0ms LCP/TBT impact)
  function scheduleAnalytics() {
    const trigger = () => {
      loadAnalytics();
      window.removeEventListener("pointerdown", trigger);
      window.removeEventListener("keydown", trigger);
      window.removeEventListener("scroll", trigger);
    };

    window.addEventListener("pointerdown", trigger, { once: true, passive: true });
    window.addEventListener("keydown", trigger, { once: true, passive: true });
    window.addEventListener("scroll", trigger, { once: true, passive: true });

    const afterLoad = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(trigger, { timeout: 2200 });
      } else {
        window.setTimeout(trigger, 1200);
      }
    };

    if (document.readyState === "complete") {
      afterLoad();
    } else {
      window.addEventListener("load", afterLoad, { once: true, passive: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setupConversionTracking, { once: true });
  } else {
    setupConversionTracking();
  }
  scheduleAnalytics();
  scheduleOneSignal();
})();

(function () {
  const MEASUREMENT_ID = "G-SY60ETQTXP";
  let scheduled = false;

  function loadAnalytics() {
    if (window.__brAnalyticsLoaded) return;
    window.__brAnalyticsLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function gtag() {
      window.dataLayer.push(arguments);
    };

    window.gtag("js", new Date());
    window.gtag("config", MEASUREMENT_ID);

    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
    document.head.appendChild(script);
  }

  function loadOneSignal() {
    if (window.__brOneSignalLoaded) return;
    window.__brOneSignalLoaded = true;
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async function (OneSignal) {
      await OneSignal.init({
        appId: "16d3d680-0464-4f0f-8c78-aadd487c6370"
      });
    });
    const osScript = document.createElement("script");
    osScript.defer = true;
    osScript.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
    document.head.appendChild(osScript);
  }

  function scheduleAnalytics() {
    if (scheduled) return;
    scheduled = true;

    const runner = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => {
          loadAnalytics();
          loadOneSignal();
        }, { timeout: 4000 });
        return;
      }
      window.setTimeout(() => {
        loadAnalytics();
        loadOneSignal();
      }, 1200);
    };

    if (document.readyState === "complete") {
      runner();
      return;
    }

    window.addEventListener("load", runner, { once: true, passive: true });
  }

  scheduleAnalytics();
})();

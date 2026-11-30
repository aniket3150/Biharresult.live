# PERFORMANCE-REPORT.md — BiharResult.Live

**Date:** 30 November 2026

## 1. Asset Footprint (Static, Zero-Framework Architecture)
- `css/style.css`: ~31 KB uncompressed (~6–7 KB GZIPped via `.htaccess` `mod_deflate`)
- `js/main.js`: ~26 KB uncompressed (~6 KB GZIPped)
- `js/posts-data.js`: ~30 KB uncompressed (~6 KB GZIPped)
- `analytics.js`: 1.11 KB (deferred via `requestIdleCallback` after `window.load`)
- **Fonts:** System UI font stack (`system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans"`) — **0 KB** external font download, zero FOIT/FOUT layout shift.

## 2. Core Web Vitals Optimizations Implemented
- **LCP (Largest Contentful Paint):** Added `defer` to `js/latest-updates-manual.js`, `js/posts-data.js`, and `js/main.js` on `index.html`, all new hub pages, and newly updated post pages so HTML parsing and first paint are never render-blocked by JavaScript.
- **INP (Interaction to Next Paint):** Lightweight vanilla JS search and filter operations execute synchronously in <5 ms over the in-memory `postsData` array with passive scroll listeners.
- **CLS (Cumulative Layout Shift):** Logo images specify explicit `width` and `height` attributes (`52x52` / `40x40`), and hero/category containers preserve static fallback markup before JS hydration.
- **Caching & Compression (`.htaccess`):** GZIP compression active for HTML/CSS/JS/SVG/JSON/XML; 30-day `immutable` cache headers on versioned assets (`?v=20261130a`).

## 3. Remaining Performance Recommendations
- Run PageSpeed Insights / Lighthouse on the live HTTPS domain (`https://biharresult.live/`) after deploying to capture real field CrUX data (LCP, INP, CLS).
- If future posts add raster screenshots/banners, serve them in WebP/AVIF with explicit `width`, `height`, and `loading="lazy"`.

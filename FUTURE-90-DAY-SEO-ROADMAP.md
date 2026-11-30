# FUTURE-90-DAY-SEO-ROADMAP.md — BiharResult.Live

**Date:** 30 November 2026

## Days 1–30: Foundation, Indexing & Core National Coverage
- **Deploy & Configure Hosting:** Uncomment HTTPS + non-www 301 redirects in `.htaccess`; verify `404.html` returns HTTP 404 status on invalid URLs.
- **Google Search Console:** Submit updated `sitemap.xml` (74 URLs); inspect `index.html`, `central-jobs.html`, `entrance-exams.html`, `scholarships.html`, `state-exams.html`, `editorial-policy.html`, and `correction-policy.html`.
- **Content Publishing (20–30 high-intent Pan-India posts):** Publish original, verified 2026–27 cycle posts for SSC CGL/CHSL/GD, RRB NTPC/Group D, IBPS/SBI, JEE Main 2027, NEET UG 2027, CUET UG 2027, CTET, and major State PSCs (BPSC, UPPSC, RPSC, JPSC).
- **Schema Expansion:** Add `JobPosting` JSON-LD schema strictly on active, open recruitment posts that have confirmed official deadlines (`validThrough`), salaries/pay levels, and hiring organization details.

## Days 31–60: Lifecycle Clusters & Search Console Iteration
- **GSC Query Mining:** Export Search Console queries ranking in positions 5–20 (striking distance) and expand those articles with clearer eligibility tables, official PDFs, and real student FAQs.
- **Lifecycle Internal Linking:** Build complete 5-page clusters (Notification -> Syllabus -> Admit Card -> Answer Key -> Result) for the top 10 highest-traffic exams.
- **Cache-Bust & Script Hygiene:** Roll out `defer` and `?v=...` cache-busting consistently across all legacy category/post pages via `scripts/update-cache-bust.ps1`.

## Days 61–90: Authority, Core Web Vitals & Scale
- **State Expansion:** Add dedicated state sub-hubs only when each state has 10+ verified, unique posts (starting with Uttar Pradesh, Rajasthan, Jharkhand, and Madhya Pradesh).
- **Freshness Workflow:** Establish a weekly review of `posts-data.js` to flip expired `Applications Open` badges to `Closed` and update `lastUpdated` only on genuine official notices.
- **Performance Audit:** Re-test mobile & desktop Core Web Vitals (LCP < 2.0s, INP < 200ms, CLS < 0.05) and monitor CTR improvements across national keywords.

# KEYWORD-OPPORTUNITY-REPORT.md — Real GSC Data Analysis (Phase C)

**Date:** 30 November 2026  
**Data Source:** Google Search Console (`https://biharresult.live/`, Last 3 Months, Web Search)  
**Overall Totals:** 1,234 Clicks | 46,569 Impressions | 2.6% Avg CTR | 7.4 Avg Position | 358 Queries | 34 Pages with Impressions

---

## 1. Key Findings From Live GSC Data

1. **Homepage Drives 91.4% of All Clicks (`1,128 / 1,234`) & 89.4% of Impressions (`41,643 / 46,569`):**
   - Top proven queries are `bihar result` (15,021 imp, pos 8.7, 1.9% CTR), `result bihar` (6,010 imp, pos 7.1, 1.3% CTR), `sarkari result bihar board 12th` (1,928 imp, pos 5.1, 1.7% CTR), `bihar board sarkari result 2026` (1,007 imp, pos 4.7, 3.4% CTR), and `bihar result job` (875 imp, pos 7.8, 0.7% CTR).
   - **Action (P0):** Preserve `"Bihar Result 2026"` + `"Bihar Board"` + `"Sarkari Result"` at the start of the homepage `<title>` while keeping `"Pan-India Govt Jobs & Admit Card"` so we protect 25,000+ proven impressions while expanding nationally.

2. **Striking-Distance Pages (Positions 3.6–9.2) With Immediate CTR Upside:**
   | Page | Impressions | Clicks | CTR | Avg Pos | Opportunity |
   |---|---:|---:|---:|---:|---|
   | `https://biharresult.live/` | 41,643 | 1,128 | 2.7% | 7.3 | Raising CTR from 2.7% → 4.5% adds ~750 clicks/quarter without even gaining rank |
   | `posts/university/patna-university-result-2026.html` | 1,383 | 35 | 2.5% | 6.0 | Already Pos 3.6 for `patna university result 2026` — optimize title/meta & FAQs for Top 3 |
   | `posts/university/ppu-semester-2-admit-card-2026-download-session-2025-29.html` | 606 | 19 | 3.1% | 7.1 | Improve title/meta clarity & link to official PPU exam portal |
   | `posts/jobs/up-tet-2026-online-application-form.html` | 78 | 0 | **0.0%** | 9.2 | **Active open form (deadline 23 Dec 2026)** — optimize title/meta with deadline to unlock clicks |
   | `latest-result.html` | 196 | 4 | 2.0% | 9.8 | Optimize title/meta for `Sarkari Result 2026` & `Bihar Board Result` |
   | `posts/results/bihar-board-12th-result-2026.html` | 97 | 5 | 5.2% | 7.7 | Capture `sarkari result bihar board 12th` (1,928 imp) with stronger internal anchors |

3. **Orphaned / 404 Legacy URL Still Ranking at Position 9.1:**
   - `/sections/latest-jobs/upsc-cisf-ac-exe-ldce-2026-active-update.html` (37 impressions, Pos 9.1, 0 clicks) no longer exists in the repo.
   - **Action (P0):** Add a 301 redirect in `.htaccess` from `/sections/latest-jobs/(.*)` → `/central-jobs.html` (or `/latest-jobs.html`) to preserve crawl equity.

4. **Index Expansion Underway:**
   - Only **34** pages have impressions so far, while GSC just confirmed **71 discovered pages** in `/sitemap.xml` (`Success`, 30 Nov 2026). Expect new impressions from the 5 national posts and 4 Pan-India hubs over the next 7–14 days.

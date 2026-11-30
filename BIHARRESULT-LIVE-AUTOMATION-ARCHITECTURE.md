# BIHARRESULT-LIVE-AUTOMATION-ARCHITECTURE.md

**Date:** 30 November 2026  
**Website:** https://biharresult.live/  
**Repository:** https://github.com/aniket3150/Biharresult.live (Branch: `main`)  
**Hosting:** Hostinger (Static Site — Git Auto-Deploy from `main` already verified live)

---

## 1. Existing Technology Stack & Content Storage

| Layer | Current Implementation (Inspected) |
|---|---|
| **Architecture** | Pure static HTML5 / Vanilla CSS3 / Vanilla JS (zero framework, no `package.json`, no build step) |
| **Post HTML Storage** | `posts/{jobs,results,admit-card,answer-key,admission,university,syllabus}/<slug>.html` |
| **Post Metadata Registry** | `js/posts-data.js` (`const postsData = [...]` with `id`, `title`, `category`, `status`, `date`, `lastUpdated`, `organization`, `shortName`, `state`, `url`, `officialWebsite`, `badge`, `priority`, `keywords`) |
| **Homepage Manual Highlights** | `js/latest-updates-manual.js` (top 8 internal URLs) |
| **Sitemap** | `sitemap.xml` (71 clean indexable URLs) |
| **Existing CI/CD** | None (`.github/` directory does not exist yet) |
| **Live Deployment** | Hostinger Git auto-deployment from `origin/main` is **already active** (verified live within ~2 minutes of pushing `554a449`) |

---

## 2. Recommended Automation Architecture

We will build a **zero-dependency Node.js 20+ automation engine** under `automation/` executed daily in the cloud by **GitHub Actions** (`ubuntu-latest`):

```text
GitHub Actions Cron (0 21 * * * = 02:30 AM IST) + workflow_dispatch (with dry_run toggle)
  ↓
1. Source Discovery (automation/sources.json + automation/lib/discover.mjs)
   • BiharHelp WordPress REST API (public JSON, rate-limited, metadata/facts only)
   • Official RSS/HTML/API feeds: UPSC, SSC, RRB, IBPS, NTA, CBSE, BPSC, BSSC, BPSSC, CSBC, BSEB
  ↓
2. Persistent Deduplication (automation/state/processed.json + existing js/posts-data.js)
   • Checks normalized URL, slug, normalized title similarity, and notification/advt number
  ↓
3. Official Verification Gate (automation/lib/verify.mjs)
   • Matches candidate update to official authority domain (.gov.in / .nic.in / .ac.in / .in)
   • Verifies official URL is reachable (HTTP 200) and extracts verifiable facts
   • Routes uncertain / unverified / conflicting items to NEEDS_REVIEW (automation/review-queue/)
  ↓
4. Original AI Article Generation (automation/lib/generate.mjs)
   • Configurable provider: Gemini API (default, structured JSON) or OpenAI API
   • Strictly factual, original prose; zero verbatim copying; never fabricates dates/fees
  ↓
5. Strict Content & HTML Validation (automation/lib/validate.mjs)
   • Validates required fields, official URL allowlist, JSON-LD syntax, no script injection, no broken internal links
   • Sets state: AUTO_PUBLISH vs NEEDS_REVIEW
  ↓
6. Existing Website Integration (automation/lib/publish.mjs)
   • Renders HTML using the exact existing BiharResult.Live post template (zero UI/CSS changes)
   • Prepends entry to js/posts-data.js (auto-incrementing id)
   • Appends URL to sitemap.xml
   • Never modifies CSS, header/footer design, .htaccess, or workflow files
  ↓
7. Sitewide QA Validation (automation/lib/qa.mjs)
   • Verifies 0 broken internal links, valid JSON-LD across all posts, valid sitemap.xml XML, valid JS syntax
  ↓
8. Git Commit & Push (Built-in GITHUB_TOKEN, contents: write)
   • Stages ONLY posts/, js/posts-data.js, sitemap.xml, automation/state/, automation/reports/
   • Never force-pushes; aborts safely on conflict
  ↓
9. Hostinger Auto-Deploy + Live Website Verification (automation/lib/verify-live.mjs)
   • Waits for Hostinger webhook deploy, then checks HTTP 200 on live sitemap.xml, homepage, and newly published post URLs
  ↓
10. Daily Report (automation/reports/YYYY-MM-DD.md)
```

---

## 3. Required API Keys & GitHub Configuration

### GitHub Actions Secrets (`Settings → Secrets and variables → Actions`)
| Secret Name | Required? | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | **Yes** (if using Gemini — recommended) | Calls Gemini API for structured original article generation |
| `OPENAI_API_KEY` | Optional alternative | Used only if `AI_PROVIDER=openai` |
| `GITHUB_TOKEN` | Automatic (built-in) | Commits and pushes generated posts to `main` (no PAT needed) |

### GitHub Workflow Permissions (Minimum Privilege)
```yaml
permissions:
  contents: write
```
Concurrency lock (`concurrency: { group: daily-content-automation, cancel-in-progress: false }`) prevents overlapping runs.

### Hostinger Configuration
- **Already connected** to `https://github.com/aniket3150/Biharresult.live` (`main` branch, auto-deploy enabled).
- **Verification step:** Confirm in Hostinger hPanel → **Advanced → Git** that Auto-Deployment webhook is active for `main` and Root Directory is `public_html` (no build command needed since site is static HTML).

---

## 4. Estimated Monthly Infrastructure & API Costs

| Component | Estimated Monthly Cost | Notes |
|---|---|---|
| **GitHub Actions** | **\$0 / month** | Public repo = unlimited free minutes; private repo = 2,000 free min/mo (daily run takes ~2 min = ~60 min/mo) |
| **Hostinger Git Auto-Deploy** | **\$0 extra** | Included in existing Hostinger plan |
| **Gemini API (`gemini-2.5-flash`)** | **\$0 – \$2 / month** | Free tier covers small daily batches (2–5 posts/day); paid tier is fractions of a cent per article |
| **Total** | **\$0 – \$2 / month** | Zero extra servers or databases required |

---

## 5. Security Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **Prompt injection from external scraped text** | Strip all HTML/scripts, treat external text strictly as untrusted data inside delimited JSON payloads, validate AI output against a strict JSON schema, and escape all HTML entities before rendering. |
| **Hallucinated dates / fake official links** | Official link must match an allowlisted `.gov.in` / `.nic.in` / `.ac.in` / official domain and return HTTP 200; missing/conflicting facts route automatically to `NEEDS_REVIEW` (never published). |
| **Workflow or site tampering** | Pipeline can only write inside `posts/`, `js/posts-data.js`, `sitemap.xml`, `automation/state/`, `automation/review-queue/`, and `automation/reports/`. `git add` explicitly restricts staged paths. |
| **Secret leakage in logs** | API keys read solely from `process.env`; never logged or written to reports. |
| **Duplicate posts on retries** | `automation/state/processed.json` + live scan of `js/posts-data.js` deduplicates by normalized source URL, slug, title similarity, and advt/notification number. |

---

## 6. Testing Strategy & Implementation Roadmap

1. **Phase 3–5 (Build Core Engine):** Create `automation/` (`sources.json`, `discover.mjs`, `verify.mjs`, `generate.mjs`, `validate.mjs`, `publish.mjs`, `qa.mjs`, `verify-live.mjs`, `run-daily.mjs`).
2. **Phase 6 (GitHub Actions Workflow):** Create `.github/workflows/daily-content-automation.yml` (`0 21 * * *` UTC = 02:30 AM IST + `workflow_dispatch` with `dry_run` and `max_posts` inputs).
3. **Phase 8 (Dry-Run Test):** Execute `node automation/run-daily.mjs --dry-run` locally and via GitHub Actions to verify source discovery, deduplication, official link checking, and report generation **without** modifying live site files.
4. **Phase 9 (Sample Post End-to-End Test):** Run with `max_posts=1` on a verified official notice, confirm commit → push → Hostinger auto-deploy → live HTTP 200 verification.
5. **Phase 10 (Enable Daily Auto-Publish):** Leave scheduled cron active with strict `AUTO_PUBLISH` / `NEEDS_REVIEW` safety gates.

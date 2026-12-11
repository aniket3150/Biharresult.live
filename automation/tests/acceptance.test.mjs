import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { REPO_ROOT, writeJson, readJson } from "../lib/utils.mjs";
import { AutomationDB } from "../lib/db.mjs";
import { runMonitoringCycle } from "../lib/engine.mjs";
import { loadExistingPostsData } from "../lib/verify.mjs";
import { runSiteQa } from "../lib/qa.mjs";
import { createDashboardServer } from "../dashboard/server.mjs";

process.env.ALLOW_LOCALHOST_OFFICIAL = "true";
process.env.AI_PROVIDER = "deterministic";

function createIsolatedWorkspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "biharresult-test-"));
  fs.mkdirSync(path.join(dir, "js"), { recursive: true });
  fs.mkdirSync(path.join(dir, "css"), { recursive: true });
  fs.mkdirSync(path.join(dir, "assets", "logo"), { recursive: true });
  fs.mkdirSync(path.join(dir, "assets", "banners"), { recursive: true });
  fs.mkdirSync(path.join(dir, "posts", "jobs"), { recursive: true });
  fs.mkdirSync(path.join(dir, "posts", "results"), { recursive: true });
  fs.mkdirSync(path.join(dir, "posts", "admit-card"), { recursive: true });
  fs.mkdirSync(path.join(dir, "automation", "state"), { recursive: true });
  fs.mkdirSync(path.join(dir, "automation", "review-queue"), { recursive: true });
  fs.mkdirSync(path.join(dir, "automation", "reports"), { recursive: true });
  fs.mkdirSync(path.join(dir, "automation", "dashboard"), { recursive: true });

  // Copy real root pages references so internal link QA passes 100%
  const rootFiles = [
    "index.html", "bihar-updates.html", "latest-jobs.html", "latest-result.html",
    "admit-card.html", "answer-key.html", "central-jobs.html", "entrance-exams.html",
    "admission.html", "scholarships.html", "state-exams.html", "bihar-board.html",
    "university.html", "syllabus.html", "search.html", "about.html",
    "editorial-policy.html", "correction-policy.html", "contact.html",
    "privacy-policy.html", "disclaimer.html", "terms.html", "analytics.js"
  ];
  for (const f of rootFiles) {
    fs.writeFileSync(path.join(dir, f), "<!doctype html><html><body>stub</body></html>", "utf8");
  }
  fs.writeFileSync(path.join(dir, "css", "style.css"), "body{}", "utf8");
  fs.writeFileSync(path.join(dir, "js", "main.js"), "/* stub */", "utf8");
  fs.writeFileSync(path.join(dir, "assets", "logo", "logo.svg"), "<svg/>", "utf8");
  fs.writeFileSync(path.join(dir, "assets", "banners", "discover-jobs-1200x675.png"), "png", "utf8");
  fs.writeFileSync(path.join(dir, "assets", "banners", "discover-results-1200x675.png"), "png", "utf8");
  fs.writeFileSync(path.join(dir, "assets", "banners", "discover-admit-card-1200x675.png"), "png", "utf8");
  fs.writeFileSync(path.join(dir, "assets", "banners", "discover-default-1200x675.png"), "png", "utf8");

  fs.writeFileSync(
    path.join(dir, "js", "posts-data.js"),
    `const postsData = [\n  {\n    "id": 100,\n    "title": "Existing Seed Post 2026",\n    "category": "Latest Jobs,BPSC",\n    "status": "Active Update",\n    "date": "2026-11-01",\n    "lastUpdated": "2026-11-01",\n    "organization": "Bihar Public Service Commission (BPSC)",\n    "shortName": "BPSC",\n    "state": "Bihar",\n    "url": "posts/jobs/existing-seed-post-2026.html",\n    "officialWebsite": "https://bpsc.bihar.gov.in/",\n    "badge": "Active",\n    "priority": false,\n    "keywords": ["Seed"],\n    "description": "Seed post for isolated testing."\n  }\n];\nwindow.postsData = postsData;\n`,
    "utf8"
  );
  fs.writeFileSync(
    path.join(dir, "posts", "jobs", "existing-seed-post-2026.html"),
    "<!doctype html><html><body><h1>Existing Seed Post 2026</h1></body></html>",
    "utf8"
  );
  fs.writeFileSync(
    path.join(dir, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://biharresult.live/</loc><lastmod>2026-12-01</lastmod></url>\n</urlset>\n`,
    "utf8"
  );
  fs.copyFileSync(
    path.join(REPO_ROOT, "automation", "dashboard", "index.html"),
    path.join(dir, "automation", "dashboard", "index.html")
  );
  return dir;
}

async function startMockServer(handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return {
    server,
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

function makeBaseConfig(baseUrl, sources) {
  const realConfig = readJson(path.join(REPO_ROOT, "automation", "sources.json"));
  return {
    ...realConfig,
    defaultMaxPostsPerRun: 10,
    authorityDirectory: realConfig.authorityDirectory.map((a) => ({ ...a, url: `${baseUrl}/portal/${a.key.toLowerCase()}` })),
    sources
  };
}

test("ACCEPTANCE TESTS 1-10: Complete BiharResult.Live Autonomous Exam Platform", async (t) => {
  const workspace = createIsolatedWorkspace();
  let mockMode = {
    officialItems: [],
    secondary1Items: [],
    secondary2Items: [],
    pdfBytes: Buffer.from("%PDF-1.4 initial official notification v1"),
    failOfficial: false
  };

  const mock = await startMockServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    if (u.pathname === "/api/official") {
      if (mockMode.failOfficial) {
        res.writeHead(503, { "Content-Type": "text/plain" });
        res.end("Service Temporarily Unavailable");
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(mockMode.officialItems));
      return;
    }
    if (u.pathname === "/api/secondary1") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(mockMode.secondary1Items));
      return;
    }
    if (u.pathname === "/api/secondary2") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(mockMode.secondary2Items));
      return;
    }
    if (u.pathname.startsWith("/docs/") && u.pathname.endsWith(".pdf")) {
      res.writeHead(200, {
        "Content-Type": "application/pdf",
        "Content-Length": String(mockMode.pdfBytes.length)
      });
      res.end(mockMode.pdfBytes);
      return;
    }
    if (u.pathname.startsWith("/portal/")) {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end("<html><body>Official Portal OK</body></html>");
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  });

  t.after(async () => {
    await mock.close();
    fs.rmSync(workspace, { recursive: true, force: true });
  });

  const makeSources = () => [
    {
      id: "official-mock",
      name: "Official Mock Govt Portal",
      url: `${mock.baseUrl}/api/official`,
      type: "official-api",
      reliability: "primary-official",
      sourcePriority: 1,
      priorityTier: "high",
      pollIntervalMinutes: 30,
      enabled: true,
      rateLimitMs: 0
    },
    {
      id: "secondary-1",
      name: "Secondary Discovery Portal A",
      url: `${mock.baseUrl}/api/secondary1`,
      type: "wp-json",
      reliability: "secondary-discovery",
      sourcePriority: 4,
      priorityTier: "high",
      pollIntervalMinutes: 30,
      enabled: true,
      rateLimitMs: 0
    },
    {
      id: "secondary-2",
      name: "Secondary Discovery Portal B",
      url: `${mock.baseUrl}/api/secondary2`,
      type: "wp-json",
      reliability: "secondary-discovery",
      sourcePriority: 4,
      priorityTier: "high",
      pollIntervalMinutes: 30,
      enabled: true,
      rateLimitMs: 0
    }
  ];

  // ---------------------------------------------------------------------------
  // TEST 1: New recruitment officially announced -> new post created using existing design
  // ---------------------------------------------------------------------------
  await t.test("TEST 1: Officially announced recruitment creates post with exact existing design", async () => {
    mockMode.officialItems = [
      {
        title: "BPSC Assistant Engineer Recruitment 2026 Online Form (Advt. 31/2026)",
        slug: "bpsc-assistant-engineer-recruitment-2026",
        link: `${mock.baseUrl}/portal/bpsc-ae-2026`,
        officialUrl: `${mock.baseUrl}/docs/bpsc-ae-31-2026.pdf`,
        pdfUrl: `${mock.baseUrl}/docs/bpsc-ae-31-2026.pdf`,
        date: "2026-12-11",
        excerpt: "Bihar Public Service Commission official recruitment notification Advt 31/2026 for 125 Assistant Engineer posts.",
        facts: {
          totalVacancies: "125 Posts",
          importantDates: [
            ["Notification Date", "11 December 2026"],
            ["Application Start Date", "15 December 2026"],
            ["Last Date to Apply", "05 January 2027"]
          ],
          applicationFee: [["General / OBC / EWS", "Rs. 750/-"], ["SC / ST / Female (Bihar)", "Rs. 200/-"]],
          ageLimit: [["Minimum Age", "21 Years"], ["Maximum Age", "37 Years"]],
          eligibility: ["B.E. / B.Tech degree in Civil or Mechanical Engineering from a recognized university."],
          selectionProcess: ["Written Objective Examination", "Document Verification"],
          officialLinks: {
            applyUrl: `${mock.baseUrl}/portal/bpsc-apply`,
            notificationPdfUrl: `${mock.baseUrl}/docs/bpsc-ae-31-2026.pdf`,
            officialWebsiteUrl: `${mock.baseUrl}/portal/bpsc`
          }
        }
      }
    ];
    mockMode.secondary1Items = [];
    mockMode.secondary2Items = [];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    writeJson(path.join(workspace, "automation", "sources.json"), config);

    const { report } = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    assert.equal(report.published.length, 1);
    assert.equal(report.qa.ok, true);
    const relUrl = report.published[0].relUrl;
    const html = fs.readFileSync(path.join(workspace, relUrl), "utf8");
    assert.match(html, /class="site-header"/);
    assert.match(html, /class="important-links-table"/);
    assert.match(html, /125 Posts/);
    assert.match(html, /Bihar Special/);
    assert.match(html, /Update History &amp; Lifecycle Timeline/);
  });

  // ---------------------------------------------------------------------------
  // TEST 2: Credible upcoming announcement -> Coming Soon post with disclaimer
  //         AND unverified rumour is REJECTED to review queue
  // ---------------------------------------------------------------------------
  let comingSoonRelUrl = null;
  let comingSoonPostId = null;

  await t.test("TEST 2: Credible upcoming announcement creates Coming Soon post & rejects rumours", async () => {
    mockMode.officialItems = [
      {
        title: "BSSC 3rd Graduate Level Recruitment 2026 — Expected Notification Coming Soon",
        slug: "bssc-3rd-graduate-level-recruitment-2026",
        link: `${mock.baseUrl}/portal/bssc-upcoming-notice`,
        officialUrl: `${mock.baseUrl}/portal/bssc-upcoming-notice`,
        date: "2026-12-11",
        excerpt: "Official department requisition confirmed; BSSC 3rd Graduate Level Recruitment 2026 notification awaited soon."
      }
    ];
    mockMode.secondary1Items = [
      {
        title: "Viral Rumour 50000 Railway Vacancy 2026 Expected Soon",
        slug: "viral-rumour-railway-vacancy-2026",
        link: `${mock.baseUrl}/portal/rumour-post`,
        date: "2026-12-11",
        excerpt: "Unconfirmed social media claim and viral rumour about upcoming vacancy."
      }
    ];
    mockMode.secondary2Items = [];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const { report } = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    assert.equal(report.comingSoonPublished.length, 1);
    assert.equal(report.needsReview.length, 1); // Rumour blocked!
    comingSoonRelUrl = report.comingSoonPublished[0].relUrl;
    comingSoonPostId = report.comingSoonPublished[0].id;

    const html = fs.readFileSync(path.join(workspace, comingSoonRelUrl), "utf8");
    assert.match(html, /data-coming-soon-banner="true"/);
    assert.match(html, /Expected Update Disclaimer/);
    assert.match(html, /To Be Announced/);
  });

  // ---------------------------------------------------------------------------
  // TEST 3: Official recruitment notification released -> SAME Coming Soon post updated (NOT duplicated)
  // ---------------------------------------------------------------------------
  await t.test("TEST 3: Official notification updates SAME Coming Soon post in place without duplication", async () => {
    const postsBefore = loadExistingPostsData(workspace).length;

    mockMode.officialItems = [
      {
        title: "BSSC 3rd Graduate Level Recruitment 2026 Official Notification (Advt. 09/2026)",
        slug: "bssc-3rd-graduate-level-official-notification-2026",
        link: `${mock.baseUrl}/portal/bssc-advt-09-2026`,
        officialUrl: `${mock.baseUrl}/docs/bssc-09-2026.pdf`,
        pdfUrl: `${mock.baseUrl}/docs/bssc-09-2026.pdf`,
        date: "2026-12-12",
        excerpt: "BSSC has released official Advt. 09/2026 for 2,400 Graduate Level posts.",
        facts: {
          totalVacancies: "2,400 Posts",
          importantDates: [
            ["Notification Date", "12 December 2026"],
            ["Application Start Date", "14 December 2026"],
            ["Last Date to Apply", "14 January 2027"]
          ],
          applicationFee: [["General / BC / EBC", "Rs. 540/-"], ["SC / ST (Bihar)", "Rs. 135/-"]],
          ageLimit: [["Minimum Age", "21 Years"], ["Maximum Age", "37 Years"]],
          eligibility: ["Bachelor degree in any discipline from a recognized university."],
          selectionProcess: ["Prelims Exam", "Mains Exam", "Document Verification"],
          officialLinks: {
            applyUrl: `${mock.baseUrl}/portal/bssc-apply-09-2026`,
            notificationPdfUrl: `${mock.baseUrl}/docs/bssc-09-2026.pdf`,
            officialWebsiteUrl: `${mock.baseUrl}/portal/bssc`
          }
        }
      }
    ];
    mockMode.secondary1Items = [];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const { report } = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    const postsAfter = loadExistingPostsData(workspace);
    assert.equal(postsAfter.length, postsBefore, "Must NOT create a duplicate post");
    assert.equal(report.published.length, 0);
    assert.equal(report.updated.length, 1);
    assert.equal(report.updated[0].relUrl, comingSoonRelUrl);
    assert.equal(report.updated[0].id, comingSoonPostId);
    assert.equal(report.updated[0].action, "COMING_SOON_UPGRADED");

    const html = fs.readFileSync(path.join(workspace, comingSoonRelUrl), "utf8");
    assert.doesNotMatch(html, /data-coming-soon-banner="true"/);
    assert.match(html, /2,400 Posts/);
    assert.match(html, /Official Notification Released/);
    assert.match(html, /bssc-09-2026\.pdf/);
    assert.match(html, /Initial Coming Soon tracker published/); // History preserved!
  });

  // ---------------------------------------------------------------------------
  // TEST 4: Admit card released -> SAME examination post updated accurately
  // ---------------------------------------------------------------------------
  await t.test("TEST 4: Admit card release updates SAME examination post and adds link", async () => {
    const postsBefore = loadExistingPostsData(workspace).length;

    mockMode.officialItems = [
      {
        title: "BSSC 3rd Graduate Level 2026 Admit Card Released",
        slug: "bssc-3rd-graduate-level-2026-admit-card",
        link: `${mock.baseUrl}/portal/bssc-admit-card-2026`,
        officialUrl: `${mock.baseUrl}/portal/bssc-admit-card-2026`,
        date: "2026-12-15",
        excerpt: "BSSC has released the official hall ticket for 3rd Graduate Level Prelims Exam 2026 (Advt. 09/2026).",
        facts: {
          officialLinks: {
            admitCardUrl: `${mock.baseUrl}/portal/bssc-download-admit-card`,
            officialWebsiteUrl: `${mock.baseUrl}/portal/bssc`
          }
        }
      }
    ];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const { report } = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    assert.equal(loadExistingPostsData(workspace).length, postsBefore);
    assert.equal(report.updated.length, 1);
    assert.equal(report.updated[0].relUrl, comingSoonRelUrl);
    assert.equal(report.updated[0].newStage, "ADMIT_CARD_RELEASED");

    const html = fs.readFileSync(path.join(workspace, comingSoonRelUrl), "utf8");
    assert.match(html, /bssc-download-admit-card/);
    assert.match(html, /bssc-09-2026\.pdf/); // Earlier PDF link still preserved!
  });

  // ---------------------------------------------------------------------------
  // TEST 5: Result declared -> SAME relevant post updated with verified result link
  // ---------------------------------------------------------------------------
  await t.test("TEST 5: Exam result declared updates SAME post with verified result link", async () => {
    const postsBefore = loadExistingPostsData(workspace).length;

    mockMode.officialItems = [
      {
        title: "BSSC 3rd Graduate Level 2026 Result Declared",
        slug: "bssc-3rd-graduate-level-2026-result",
        link: `${mock.baseUrl}/portal/bssc-result-2026`,
        officialUrl: `${mock.baseUrl}/docs/bssc-result-2026.pdf`,
        pdfUrl: `${mock.baseUrl}/docs/bssc-result-2026.pdf`,
        date: "2026-12-20",
        excerpt: "BSSC 3rd Graduate Level Prelims Result 2026 officially declared (Advt. 09/2026).",
        facts: {
          officialLinks: {
            resultUrl: `${mock.baseUrl}/docs/bssc-result-2026.pdf`,
            officialWebsiteUrl: `${mock.baseUrl}/portal/bssc`
          }
        }
      }
    ];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const { report } = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    assert.equal(loadExistingPostsData(workspace).length, postsBefore);
    assert.equal(report.updated.length, 1);
    assert.equal(report.updated[0].relUrl, comingSoonRelUrl);
    assert.equal(report.updated[0].newStage, "RESULT_DECLARED");

    const html = fs.readFileSync(path.join(workspace, comingSoonRelUrl), "utf8");
    assert.match(html, /bssc-result-2026\.pdf/);
    assert.match(html, /bssc-download-admit-card/); // Earlier Admit Card link preserved!
    assert.match(html, /Admit Card Released/); // Earlier lifecycle stage preserved!
  });

  // ---------------------------------------------------------------------------
  // TEST 6: Previously published notification corrected + Replacement PDF detected
  // ---------------------------------------------------------------------------
  await t.test("TEST 6: Official corrigendum & replacement PDF updates post while preserving history", async () => {
    // Mutate PDF bytes to simulate official replacement PDF at same URL!
    mockMode.pdfBytes = Buffer.from("%PDF-1.4 REVISED corrigendum v2 with updated 140 vacancies");

    mockMode.officialItems = [
      {
        title: "BPSC Assistant Engineer Recruitment 2026 Corrigendum Revised Vacancy (Advt. 31/2026)",
        slug: "bpsc-ae-corrigendum-2026",
        link: `${mock.baseUrl}/docs/bpsc-ae-31-2026.pdf`,
        officialUrl: `${mock.baseUrl}/docs/bpsc-ae-31-2026.pdf`,
        pdfUrl: `${mock.baseUrl}/docs/bpsc-ae-31-2026.pdf`,
        date: "2026-12-21",
        excerpt: "Official corrigendum revising BPSC Assistant Engineer Advt 31/2026 total vacancies from 125 to 140 posts.",
        facts: {
          totalVacancies: "140 Posts (Revised)",
          officialLinks: {
            notificationPdfUrl: `${mock.baseUrl}/docs/bpsc-ae-31-2026.pdf`,
            officialWebsiteUrl: `${mock.baseUrl}/portal/bpsc`
          }
        }
      }
    ];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const { report } = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    assert.equal(report.updated.length, 1);
    assert.equal(report.updated[0].action, "CORRECTED");

    const db = new AutomationDB(workspace);
    const docs = Object.values(db.loadTable("official-documents").items);
    const aeDoc = docs.find((d) => d.url.includes("bpsc-ae-31-2026.pdf"));
    assert.ok(aeDoc, "PDF must be tracked in official-documents table");
    assert.equal(aeDoc.versionCount, 2, "Replacement PDF must increment versionCount to 2");

    const html = fs.readFileSync(path.join(workspace, report.updated[0].relUrl), "utf8");
    assert.match(html, /140 Posts \(Revised\)/);
    assert.match(html, /Official Corrigendum/);
    assert.match(html, /Initial verified update published/); // Earlier history preserved!
  });

  // ---------------------------------------------------------------------------
  // TEST 7: Same update detected from 3 different websites -> ONLY ONE post created
  // ---------------------------------------------------------------------------
  await t.test("TEST 7: Same update from 3 different websites creates ONLY ONE post", async () => {
    const postsBefore = loadExistingPostsData(workspace).length;

    const sharedFacts = {
      totalVacancies: "3,200 Posts",
      officialLinks: {
        applyUrl: `${mock.baseUrl}/portal/rrb-alp-apply`,
        notificationPdfUrl: `${mock.baseUrl}/docs/rrb-alp-2026.pdf`,
        officialWebsiteUrl: `${mock.baseUrl}/portal/rrb`
      }
    };

    mockMode.officialItems = [
      {
        title: "RRB ALP Technician Recruitment 2026 Official Notification (CEN 08/2026)",
        slug: "rrb-alp-technician-2026-official",
        link: `${mock.baseUrl}/portal/rrb-alp-08-2026`,
        officialUrl: `${mock.baseUrl}/docs/rrb-alp-2026.pdf`,
        date: "2026-12-22",
        excerpt: "Official RRB ALP CEN 08/2026 recruitment for 3,200 posts across India.",
        facts: sharedFacts
      }
    ];
    mockMode.secondary1Items = [
      {
        title: "RRB ALP Technician Recruitment 2026 Online Form CEN 08/2026",
        slug: "rrb-alp-technician-2026-sec1",
        link: `${mock.baseUrl}/portal/sec1-rrb-alp`,
        date: "2026-12-22",
        excerpt: "RRB ALP Technician online form CEN 08/2026.",
        facts: sharedFacts
      }
    ];
    mockMode.secondary2Items = [
      {
        title: "Railway RRB ALP Technician Vacancy 2026 Notification CEN 08/2026",
        slug: "rrb-alp-technician-2026-sec2",
        link: `${mock.baseUrl}/portal/sec2-rrb-alp`,
        date: "2026-12-22",
        excerpt: "Railway RRB ALP Technician CEN 08/2026 notification.",
        facts: sharedFacts
      }
    ];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const { report } = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    assert.equal(report.multiSourceCollapsed, 2, "2 duplicate multi-source sightings must collapse");
    assert.equal(report.published.length, 1, "Only ONE post may be created");
    assert.equal(loadExistingPostsData(workspace).length, postsBefore + 1);
  });

  // ---------------------------------------------------------------------------
  // TEST 8: Official source temporarily unavailable -> logs failure, enqueues retry, recovers cleanly
  // ---------------------------------------------------------------------------
  await t.test("TEST 8: Temporarily unavailable official source logs failure and recovers on retry", async () => {
    mockMode.failOfficial = true;
    mockMode.secondary1Items = [];
    mockMode.secondary2Items = [];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const failRun = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    const failedSrc = failRun.report.sourcesChecked.find((s) => s.id === "official-mock");
    assert.equal(failedSrc.status, "FAILED");
    assert.equal(failRun.report.published.length, 0);

    const dbAfterFail = new AutomationDB(workspace);
    const pendingJobs = dbAfterFail.loadTable("failed-jobs").items.filter((j) => j.status === "PENDING");
    assert.ok(pendingJobs.some((j) => j.payload?.sourceId === "official-mock"), "Failed fetch must be queued for retry");

    // Source recovers!
    mockMode.failOfficial = false;
    mockMode.officialItems = [];
    const recoverRun = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });
    const okSrc = recoverRun.report.sourcesChecked.find((s) => s.id === "official-mock");
    assert.equal(okSrc.status, "OK");

    const dbAfterRecover = new AutomationDB(workspace);
    const stillPending = dbAfterRecover.loadTable("failed-jobs").items.filter(
      (j) => j.payload?.sourceId === "official-mock" && j.status === "PENDING"
    );
    assert.equal(stillPending.length, 0, "Failed job must auto-resolve upon source recovery");
  });

  // ---------------------------------------------------------------------------
  // TEST 9: All-India examination correctly categorized & published (not restricted to Bihar)
  // ---------------------------------------------------------------------------
  await t.test("TEST 9: All-India examination is categorized as All India / Central Jobs", async () => {
    mockMode.officialItems = [
      {
        title: "SSC Combined Graduate Level CGL Examination 2027 Notification",
        slug: "ssc-cgl-examination-2027-notification",
        link: `${mock.baseUrl}/portal/ssc-cgl-2027`,
        officialUrl: `${mock.baseUrl}/docs/ssc-cgl-2027.pdf`,
        date: "2026-12-23",
        excerpt: "Staff Selection Commission All-India SSC CGL 2027 recruitment notification.",
        facts: {
          totalVacancies: "14,500 Posts",
          officialLinks: {
            applyUrl: `${mock.baseUrl}/portal/ssc-apply`,
            notificationPdfUrl: `${mock.baseUrl}/docs/ssc-cgl-2027.pdf`,
            officialWebsiteUrl: `${mock.baseUrl}/portal/ssc`
          }
        }
      }
    ];

    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const { report } = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: true,
      skipRateLimit: true
    });

    assert.equal(report.published.length, 1);
    const posts = loadExistingPostsData(workspace);
    const sscPost = posts.find((p) => p.url === report.published[0].relUrl);
    assert.equal(sscPost.state, "All India");
    assert.match(sscPost.category, /Central Jobs/);
    assert.match(sscPost.category, /SSC/);
  });

  // ---------------------------------------------------------------------------
  // TEST 10: Continuous scheduling, interval gating, sitewide QA & Admin Dashboard security
  // ---------------------------------------------------------------------------
  await t.test("TEST 10: Continuous multi-cycle scheduling, QA, workflow config & secure Admin Dashboard", async () => {
    // 1. Verify interval gating skips sources polled seconds ago when force=false
    const config = makeBaseConfig(mock.baseUrl, makeSources());
    const gatedRun = await runMonitoringCycle({
      repoRoot: workspace,
      configOverride: config,
      force: false,
      skipRateLimit: true
    });
    assert.ok(
      gatedRun.report.sourcesChecked.every((s) => s.status === "SKIPPED"),
      "Sources inside pollIntervalMinutes must be skipped politely without overloading portals"
    );

    // 2. Verify isolated sitewide QA passes 100% after all lifecycle mutations
    const qa = runSiteQa(workspace);
    assert.equal(qa.ok, true, `QA errors: ${qa.errors.join("; ")}`);

    // 3. Verify GitHub Actions 24/7 cron workflows exist & do not depend on user's PC/browser
    const rtWf = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "realtime-monitor.yml"), "utf8");
    const dailyWf = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "daily-content-automation.yml"), "utf8");
    assert.match(rtWf, /cron:\s*"\*\/30 \* \* \* \*"/);
    assert.match(dailyWf, /cron:\s*"15 \*\/4 \* \* \*"/);

    // 4. Verify .htaccess blocks automation/ publicly
    const htaccess = fs.readFileSync(path.join(REPO_ROOT, ".htaccess"), "utf8");
    assert.match(htaccess, /RewriteRule \^\(scripts\|automation\|docs\)/);

    // 5. Verify Admin Dashboard enforces token auth and supports source management
    const testToken = "test-secret-token-xyz";
    const dashServer = createDashboardServer(workspace, testToken);
    await new Promise((resolve) => dashServer.listen(0, "127.0.0.1", resolve));
    const dashPort = dashServer.address().port;
    const dashBase = `http://127.0.0.1:${dashPort}`;
    try {
      const unauth = await fetch(`${dashBase}/api/summary`);
      assert.equal(unauth.status, 401, "Admin API MUST reject unauthenticated requests");

      const authRes = await fetch(`${dashBase}/api/summary`, {
        headers: { Authorization: `Bearer ${testToken}` }
      });
      assert.equal(authRes.status, 200);
      const body = await authRes.json();
      assert.equal(body.ok, true);
      assert.ok(body.summary.metrics.totalSourcesMonitored >= 3);
      assert.ok(body.summary.metrics.existingPostsAutomaticallyUpdated >= 4);
      assert.ok(body.summary.metrics.duplicatePostsPrevented >= 2);

      // Toggle source off & change frequency via Admin API
      const toggleRes = await fetch(`${dashBase}/api/sources/toggle`, {
        method: "POST",
        headers: { Authorization: `Bearer ${testToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId: "secondary-2", enabled: false })
      });
      assert.equal(toggleRes.status, 200);

      const freqRes = await fetch(`${dashBase}/api/sources/frequency`, {
        method: "POST",
        headers: { Authorization: `Bearer ${testToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ sourceId: "official-mock", pollIntervalMinutes: 45, priorityTier: "high" })
      });
      assert.equal(freqRes.status, 200);
    } finally {
      await new Promise((resolve) => dashServer.close(resolve));
    }
  });
});

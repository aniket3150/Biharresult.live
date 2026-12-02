import crypto from "node:crypto";
import path from "node:path";
import { REPO_ROOT, readJson, safeFetch, writeJson } from "./lib/utils.mjs";

const INDEX_PATH = path.join(REPO_ROOT, "api", "app", "v1", "index.json");
const CATEGORIES_PATH = path.join(REPO_ROOT, "api", "app", "v1", "categories.json");
const NOTIFIED_PATH = path.join(REPO_ROOT, "automation", "state", "app-notified.json");

const DRY_RUN = process.argv.includes("--dry-run") || process.env.DRY_RUN === "true";
const MAX_PER_RUN = Number(process.env.MAX_NOTIFICATIONS_PER_RUN || "5");
const MAX_AGE_DAYS = Number(process.env.MAX_POST_AGE_DAYS || "3");

const NOTIFICATION_TITLES = {
  "latest-jobs": "New Government Job Update!",
  "latest-results": "New Exam Result Published!",
  "admit-cards": "New Admit Card Released!",
  "bihar-board": "Bihar Board Update!",
  "admissions": "New Admission Update!",
  "university": "University Update!",
  "answer-keys": "New Answer Key Released!",
  "syllabus": "New Syllabus Update!",
  "scholarships": "New Scholarship Update!",
  "sarkari-yojana": "New Sarkari Yojana Update!"
};

function base64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(
    JSON.stringify({
      iss: serviceAccount.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: serviceAccount.token_uri || "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = signer
    .sign(serviceAccount.private_key, "base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const res = await safeFetch(
    serviceAccount.token_uri || "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${unsigned}.${signature}`
      }).toString()
    },
    2,
    15000
  );
  if (!res.ok) {
    throw new Error(`OAuth token exchange failed: HTTP ${res.status}`);
  }
  const data = await res.json();
  if (!data.access_token) throw new Error("OAuth response missing access_token");
  return data.access_token;
}

function daysOld(isoDate) {
  const ts = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ts)) return 9999;
  return (Date.now() - ts) / (1000 * 60 * 60 * 24);
}

function buildFcmMessage(post, topicMap) {
  const topics = [...new Set(post.categories.map((id) => topicMap.get(id)).filter(Boolean))].slice(0, 5);
  const target =
    topics.length > 1
      ? { condition: topics.map((t) => `'${t}' in topics`).join(" || ") }
      : { topic: topics[0] || "all_updates" };

  const title = NOTIFICATION_TITLES[post.primaryCategory] || "New Update on BiharResult.Live!";
  const body = post.badge ? `${post.title} — ${post.badge}` : post.title;

  return {
    message: {
      ...target,
      notification: {
        title,
        body: body.slice(0, 180)
      },
      data: {
        postId: String(post.id),
        slug: String(post.slug),
        primaryCategory: String(post.primaryCategory),
        title: String(post.title).slice(0, 180),
        canonicalUrl: String(post.canonicalUrl),
        publishedDate: String(post.publishedDate)
      },
      android: {
        priority: "high",
        collapse_key: `post_${post.id}`,
        notification: {
          channel_id: "biharresult_updates",
          tag: `post_${post.id}`,
          click_action: "OPEN_POST_DETAIL"
        }
      }
    }
  };
}

async function main() {
  const indexData = readJson(INDEX_PATH, null);
  const categoriesData = readJson(CATEGORIES_PATH, null);
  const state = readJson(NOTIFIED_PATH, null);

  if (!indexData || !Array.isArray(indexData.posts)) {
    throw new Error("Feed index missing. Run automation/build-app-feed.mjs first.");
  }
  if (!state || !Array.isArray(state.notifiedIds)) {
    throw new Error("Notification ledger missing. Run automation/build-app-feed.mjs --seed-notified first.");
  }

  const topicMap = new Map((categoriesData?.categories || []).map((c) => [c.id, c.topic]));
  const notifiedSet = new Set(state.notifiedIds.map(String));

  const candidates = indexData.posts.filter((p) => {
    if (notifiedSet.has(String(p.id))) return false;
    const age = daysOld(p.publishedDate);
    if (age > MAX_AGE_DAYS) {
      // Mark stale backfilled posts as seen without pushing notifications
      notifiedSet.add(String(p.id));
      return false;
    }
    return true;
  });

  if (!candidates.length) {
    console.log(JSON.stringify({ ok: true, sent: 0, reason: "no-new-fresh-posts", dryRun: DRY_RUN }));
    return;
  }

  const batch = candidates.slice(0, MAX_PER_RUN);
  const payloads = batch.map((post) => ({ post, payload: buildFcmMessage(post, topicMap) }));

  if (DRY_RUN) {
    console.log(
      JSON.stringify(
        {
          ok: true,
          dryRun: true,
          wouldSend: payloads.map(({ post, payload }) => ({
            postId: post.id,
            publishedDate: post.publishedDate,
            target: payload.message.topic || payload.message.condition,
            notification: payload.message.notification,
            data: payload.message.data
          }))
        },
        null,
        2
      )
    );
    return;
  }

  const rawSa = process.env.FCM_SERVICE_ACCOUNT_JSON;
  if (!rawSa) {
    console.log(
      JSON.stringify({
        ok: true,
        sent: 0,
        skipped: batch.length,
        reason: "FCM_SERVICE_ACCOUNT_JSON secret is not configured yet"
      })
    );
    return;
  }

  const serviceAccount = JSON.parse(rawSa);
  if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error("FCM_SERVICE_ACCOUNT_JSON is missing required service account fields");
  }

  const accessToken = await getAccessToken(serviceAccount);
  const endpoint = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;
  const sent = [];

  for (const { post, payload } of payloads) {
    const res = await safeFetch(
      endpoint,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      },
      2,
      15000
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`FCM send failed for post ${post.id}: HTTP ${res.status} ${errText.slice(0, 300)}`);
    }
    const resp = await res.json();
    notifiedSet.add(String(post.id));
    sent.push({
      postId: post.id,
      title: post.title,
      messageId: resp.name || null,
      sentAt: new Date().toISOString()
    });
  }

  state.notifiedIds = [...notifiedSet];
  state.updatedAt = new Date().toISOString();
  state.history = [...sent, ...(state.history || [])].slice(0, 200);
  writeJson(NOTIFIED_PATH, state);

  console.log(JSON.stringify({ ok: true, sent: sent.length, items: sent }, null, 2));
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

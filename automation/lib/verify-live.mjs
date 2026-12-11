import { safeFetch, sleep } from "./utils.mjs";

const CHECK_HEADERS = {
  "User-Agent": "BiharResultLive-HealthCheck/1.0 (+https://biharresult.live/)",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
};

async function probeUrl(url) {
  try {
    const bust = `${url}${url.includes("?") ? "&" : "?"}_verify=${Date.now()}`;
    const res = await safeFetch(bust, { method: "GET", headers: CHECK_HEADERS }, 2, 15000);
    const text = await res.text();
    return {
      url,
      status: res.status,
      ok: res.status === 200 && text.length > 200,
      bytes: text.length
    };
  } catch (err) {
    return { url, status: 0, ok: false, error: String(err.message || err) };
  }
}

export async function verifyLiveDeployment(publishedUrls = [], waitSeconds = 0, maxAttempts = 4) {
  if (waitSeconds > 0) await sleep(waitSeconds * 1000);

  const checks = [
    "https://biharresult.live/",
    "https://biharresult.live/sitemap.xml",
    ...publishedUrls
  ];

  let results = [];
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    results = [];
    for (const url of checks) {
      results.push(await probeUrl(url));
    }
    if (results.every((r) => r.ok)) break;
    if (attempt < maxAttempts) await sleep(20_000);
  }

  return {
    allPassed: results.every((r) => r.ok),
    results
  };
}

if (process.argv[1]?.endsWith("verify-live.mjs")) {
  const urls = process.argv.slice(2).filter((a) => a.startsWith("http"));
  const waitIdx = process.argv.findIndex((a) => a.startsWith("--wait="));
  const waitSec = waitIdx >= 0 ? Number(process.argv[waitIdx].split("=")[1]) || 0 : 0;
  const out = await verifyLiveDeployment(urls, waitSec);
  console.log(JSON.stringify(out, null, 2));
  if (!out.allPassed) process.exit(1);
}

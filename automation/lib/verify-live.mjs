import { safeFetch, sleep } from "./utils.mjs";

export async function verifyLiveDeployment(publishedUrls = [], waitSeconds = 0) {
  if (waitSeconds > 0) await sleep(waitSeconds * 1000);

  const checks = [
    "https://biharresult.live/",
    "https://biharresult.live/sitemap.xml",
    ...publishedUrls
  ];

  const results = [];
  for (const url of checks) {
    try {
      const res = await safeFetch(url, { method: "GET" }, 2, 15000);
      const text = await res.text();
      results.push({
        url,
        status: res.status,
        ok: res.status === 200 && text.length > 200,
        bytes: text.length
      });
    } catch (err) {
      results.push({ url, status: 0, ok: false, error: String(err.message || err) });
    }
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

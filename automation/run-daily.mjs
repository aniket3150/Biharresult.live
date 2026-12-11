import { runMonitoringCycle } from "./lib/engine.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run") || process.env.DRY_RUN === "true";
const force = args.includes("--force") || process.env.FORCE_POLL === "true";
const tierArg = args.find((a) => a.startsWith("--tier="));
const maxArg = args.find((a) => a.startsWith("--max-posts="));

const tier = tierArg ? tierArg.split("=")[1] : process.env.MONITOR_TIER || "all";
const maxPosts = maxArg
  ? Number(maxArg.split("=")[1])
  : process.env.MAX_POSTS
    ? Number(process.env.MAX_POSTS)
    : undefined;

console.log(
  `[BiharResult.Live Monitor] Starting cycle | tier=${tier} | dryRun=${dryRun} | force=${force} | maxPosts=${maxPosts ?? "default"}`
);

const { report, markdown } = await runMonitoringCycle({
  dryRun,
  tier,
  force,
  maxPosts
});

console.log(markdown);
if (!report.qa.ok) {
  console.error("[BiharResult.Live Monitor] Sitewide QA FAILED! Aborting with non-zero status.");
  process.exit(1);
}

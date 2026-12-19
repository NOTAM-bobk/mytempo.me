// Runs the OpenNext build during `bun install` on Cloudflare Workers Builds.
//
// Workers Builds' deploy command (`npx wrangler deploy`) hands off to
// `opennextjs-cloudflare deploy`, which only uploads an existing `.open-next`
// build. When the dashboard Build command is empty, nothing creates that build,
// so this postinstall hook does it. It only runs on Workers Builds
// (WORKERS_CI=1), never on local installs or other hosts such as Vercel.
//
// If the dashboard Build command is set to `npx opennextjs-cloudflare build`,
// set SKIP_WORKERS_CI_BUILD=1 in the build variables to avoid building twice.
import { spawnSync } from "node:child_process";

if (process.env.WORKERS_CI !== "1" || process.env.SKIP_WORKERS_CI_BUILD === "1") {
  process.exit(0);
}

console.log("Workers Builds detected: running `opennextjs-cloudflare build`");
const result = spawnSync("npx", ["opennextjs-cloudflare", "build"], {
  stdio: "inherit",
  env: process.env,
});
process.exit(result.status ?? 1);

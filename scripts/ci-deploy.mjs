#!/usr/bin/env node
/**
 * Deploy the Worker for a Cloudflare build.
 *
 * A production deploy and a branch build are not the same operation:
 *
 * - `main` (or a build with no branch, such as a manual run) runs the full
 *   production chain: the migrations gate, the OpenNext build, the source map
 *   upload, then `wrangler deploy`.
 * - Any other branch builds and uploads a **version** with a preview alias. It
 *   never deploys production.
 *
 * Why branches do not deploy: `wrangler deploy` verifies the Worker's
 * production script tag against the tag the build system expects
 * (`verifyWorkerMatchesCITag`). Every deploy moves that tag, so when several
 * branches build at once the first one to deploy wins and the rest fail within
 * seconds with a message about the name in wrangler.jsonc - which is not what
 * is actually wrong. Uploading a version leaves the production tag alone, so
 * the builds stop racing each other, and the preview alias keeps the branch's
 * own URL: <alias>-<worker>.<account-subdomain>.workers.dev.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";

const app = process.argv[2];
const dryRun = process.argv.includes("--dry-run");

if (app !== "website" && app !== "admin") {
  console.error("usage: ci-deploy.mjs <website|admin> [--dry-run]");
  process.exit(2);
}

const branch = (process.env.WORKERS_CI_BRANCH ?? "").trim();
const isProduction = branch === "" || branch === "main";

/**
 * A preview alias must be a DNS label: branches carry slashes and capitals.
 */
export function previewAlias(branchName) {
  return branchName
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

const repoRoot = path.resolve(import.meta.dirname, "..");
const appDir = path.join(repoRoot, "apps", app);

function run(command, args) {
  console.log(`ci-deploy: ${command} ${args.join(" ")}`);
  if (dryRun) return;
  execFileSync(command, args, { stdio: "inherit", cwd: appDir });
}

if (isProduction) {
  run("node", [
    "../../packages/database/scripts/check-pending-migrations.mjs",
    "--target",
    "production",
  ]);
  run("pnpm", ["exec", "opennextjs-cloudflare", "build"]);
  try {
    run("pnpm", ["sentry:upload-maps"]);
  } catch {
    // Cloudflare uploads its own source maps; this step is a nicety.
    console.log("ci-deploy: sentry upload failed (non-fatal)");
  }
  run("pnpm", ["exec", "opennextjs-cloudflare", "deploy"]);
} else {
  const alias = previewAlias(branch);
  if (!alias) {
    console.error(`ci-deploy: cannot make a preview alias from "${branch}"`);
    process.exit(2);
  }
  console.log(`ci-deploy: branch build for "${branch}", preview alias "${alias}"`);
  run("pnpm", ["exec", "opennextjs-cloudflare", "build"]);
  run("pnpm", [
    "exec",
    "wrangler",
    "versions",
    "upload",
    "--preview-alias",
    alias,
  ]);
}

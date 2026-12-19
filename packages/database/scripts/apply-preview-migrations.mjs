#!/usr/bin/env node
/**
 * Apply the D1 migrations to the Preview database as part of a preview build.
 *
 * Workers Builds previews run this before the Worker is uploaded, so a branch
 * preview always has the schema its code expects. Without it the preview
 * database has no tables and the destination and eligibility pages answer 500.
 *
 * Only preview builds run it: production migrations stay a deliberate,
 * reviewed step, never a side effect of a deploy.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "../../..");
const config = path.join(repoRoot, "packages/database/wrangler.preview.jsonc");

const isWorkersBuild = process.env.WORKERS_CI === "1";
const branch = process.env.WORKERS_CI_BRANCH ?? "";
const isProductionBranch = branch === "main";
const forced = process.env.APPLY_PREVIEW_MIGRATIONS === "1";

if (!forced && (!isWorkersBuild || isProductionBranch)) {
  console.log(
    `preview migrations: skipped (WORKERS_CI=${process.env.WORKERS_CI ?? "unset"}, branch=${branch || "unset"})`
  );
  process.exit(0);
}

if (!process.env.CLOUDFLARE_API_TOKEN) {
  console.log(
    "preview migrations: skipped (CLOUDFLARE_API_TOKEN is not set in this build)"
  );
  process.exit(0);
}

console.log(
  `preview migrations: applying to gtv-app-preview (branch ${branch || "manual"})`
);

execFileSync(
  path.join(repoRoot, "node_modules/.bin/wrangler"),
  [
    "d1",
    "migrations",
    "apply",
    "gtv-app-preview",
    "--remote",
    "--config",
    config,
  ],
  { stdio: "inherit", cwd: repoRoot }
);

console.log("preview migrations: done");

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
// The existing website config: the preview database is the `preview_database_id`
// of the production DB binding, which is what `--preview` targets.
const config = path.join(repoRoot, "apps/website/wrangler.jsonc");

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
  // A preview that deploys without its migrations looks green and serves 500s.
  // Fail the build instead, so the missing token is visible as a red check.
  console.error(
    "preview migrations: CLOUDFLARE_API_TOKEN is not set in this build, so the " +
      "Preview database cannot be migrated. Failing the build rather than " +
      "deploying an unmigrated preview. Add the token to the Workers Builds " +
      "environment for this project."
  );
  process.exit(1);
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
    "DB",
    "--remote",
    "--preview",
    "--config",
    config,
  ],
  { stdio: "inherit", cwd: repoRoot }
);

console.log("preview migrations: done");

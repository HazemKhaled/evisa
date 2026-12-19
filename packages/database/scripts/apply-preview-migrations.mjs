#!/usr/bin/env node
/**
 * Apply the D1 migrations to the preview database as part of a preview build.
 *
 * Workers Builds previews run this before the Worker is uploaded, so a branch
 * preview always has the schema its code expects.
 *
 * The target is an explicit preview config with the preview database at the top
 * level. There is no `--preview` flag and no fallback: if the resolved id equals
 * the production id the build fails rather than migrating production from a
 * branch build.
 */

import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const {
  resolveTarget,
  assertNotProduction,
} = require("./migration-target.cjs");

const repoRoot = path.resolve(import.meta.dirname, "../../..");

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

let target;
try {
  target = assertNotProduction(resolveTarget("preview"));
} catch (error) {
  console.error(`preview migrations: ${error.message}`);
  process.exit(1);
}

if (!process.env.CLOUDFLARE_API_TOKEN) {
  // A preview that deploys without its migrations looks green and serves 500s.
  console.error(
    "preview migrations: CLOUDFLARE_API_TOKEN is not set in this build, so the " +
      "preview database cannot be migrated. Failing the build rather than " +
      "deploying an unmigrated preview."
  );
  process.exit(1);
}

console.log(
  `preview migrations: applying to ${target.databaseName} (${target.databaseId}) via ${target.config} (branch ${branch || "manual"})`
);

execFileSync(
  path.join(repoRoot, "node_modules/.bin/wrangler"),
  [
    "d1",
    "migrations",
    "apply",
    "DB",
    "--remote",
    "--config",
    path.join(repoRoot, target.config),
  ],
  { stdio: "inherit", cwd: repoRoot }
);

console.log("preview migrations: done");

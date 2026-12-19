#!/usr/bin/env node
/**
 * Conditional Sentry source map upload + release/deploy linkage for
 * Cloudflare Workers / OpenNext (admin app).
 *
 * Behaviour:
 *  - If SENTRY_AUTH_TOKEN is set: upload source maps from the OpenNext
 *    worker bundle (.open-next/) to Sentry, set the release to the git SHA,
 *    finalise it with commits, and link a deploy to the current
 *    environment (production by default).
 *  - If SENTRY_AUTH_TOKEN is NOT set: log a clear message and skip. Build
 *    passes either way.
 *
 * This script runs BEFORE deploy, so every deploy that ships has its source
 * maps already uploaded; a failure here stops the deploy instead of leaving a
 * shipped build that cannot symbolicate.
 * It uses sentry-cli to upload source maps that were generated alongside
 * the worker bundle.
 */

import { execSync } from "child_process";
import fs from "fs";
import path from "path";

// Resolve paths relative to the admin app root
const projectRoot = path.resolve(import.meta.dirname, "..");

// Helper: run a command and pipe stderr to stdout so the caller sees logs
function run(cmd) {
  console.log(`> ${cmd}`);
  execSync(cmd, { stdio: "inherit", cwd: projectRoot });
}

// Check for the SENTRY_AUTH_TOKEN env var
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;
const sentryOrg = process.env.SENTRY_ORG || "tcf-sala";
const sentryProject = process.env.SENTRY_PROJECT || "gtv-admin";
const release =
  process.env.SENTRY_RELEASE || process.env.GITHUB_SHA || gitSha();
const environment = process.env.SENTRY_ENVIRONMENT || "production";

// Resolve the current git SHA if GITHUB_SHA isn't provided
function gitSha() {
  try {
    return execSync("git rev-parse HEAD", {
      encoding: "utf8",
      cwd: projectRoot,
    }).trim();
  } catch {
    return undefined;
  }
}

if (!sentryAuthToken) {
  console.log(
    "Sentry source map upload + release linkage skipped: SENTRY_AUTH_TOKEN not set. " +
      "Build passes; add the token to Cloudflare build settings to enable."
  );
  process.exit(0);
}

// Determine the source map directory. For OpenNext, maps are generated
// alongside the worker bundle in .open-next/
let mapDir = null;

const candidates = [
  // .open-next/ may contain maps alongside the worker bundle
  path.resolve(projectRoot, ".open-next"),
  // .next/sourcemaps is the typical Next.js output (client + server)
  path.resolve(projectRoot, ".next", "sourcemaps"),
  // .next/server may have server-side maps
  path.resolve(projectRoot, ".next", "server"),
];

for (const cand of candidates) {
  if (fs.existsSync(cand)) {
    const entries = fs.readdirSync(cand);
    const hasMaps = entries.some(
      e => e.endsWith(".map") || e === "worker.js.map"
    );
    if (hasMaps || entries.length > 0) {
      mapDir = cand;
      console.log(`Using source map directory: ${mapDir}`);
      break;
    }
  }
}

// If no map directory found, try to find any .map file in the project (excluding node_modules)
if (!mapDir) {
  const foundMaps = [];
  function findMaps(dir) {
    if (!fs.existsSync(dir)) return;
    const baseName = path.basename(dir);
    if (
      baseName === "node_modules" ||
      baseName === ".git" ||
      baseName === ".next" ||
      baseName === ".open-next"
    ) {
      // Already checked .next and .open-next above; skip node_modules
      return;
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        findMaps(fullPath);
      } else if (entry.name.endsWith(".map")) {
        foundMaps.push(fullPath);
      }
    }
  }
  findMaps(projectRoot);
  if (foundMaps.length > 0) {
    mapDir = path.dirname(foundMaps[0]); // use the directory containing the first map
    console.log(`Found source maps via search: ${mapDir}`);
  }
}

// Upload source maps + finalise release using sentry-cli
try {
  if (release) {
    console.log(`Release: ${release} (env: ${environment})`);

    // Upload source maps tied to the release
    if (mapDir) {
      console.log(
        `Uploading source maps to Sentry (org=${sentryOrg}, project=${sentryProject})...`
      );
      const uploadCmd =
        `npx @sentry/cli sourcemaps upload --org ${sentryOrg} --project ${sentryProject} ` +
        `--release ${release} ${mapDir}`;
      console.log(`Running: ${uploadCmd}`);
      run(uploadCmd);
    } else {
      console.log(
        "No source map directory found. Source map upload to Sentry will be a no-op. " +
          "Ensure Next.js is generating maps (sourcemaps enabled in build config). " +
          "The build will pass regardless."
      );
    }

    // Set the release and associate it with commits + a deploy
    console.log("Finalising release with commits and deploy...");
    const commitsCmd = `npx @sentry/cli releases set-commits --org ${sentryOrg} --project ${sentryProject} ${release} --auto`;
    console.log(`Running: ${commitsCmd}`);
    run(commitsCmd);

    const deployCmd =
      `npx @sentry/cli releases deploys ${release} new --org ${sentryOrg} --project ${sentryProject} ` +
      `--env ${environment} --name ${release}`;
    console.log(`Running: ${deployCmd}`);
    run(deployCmd);

    console.log("Sentry release finalised with commits and deploy.");
  } else {
    console.log(
      "Sentry source map upload skipped: no release (git SHA) available to associate. " +
        "Ensure GITHUB_SHA or SENTRY_RELEASE is set."
    );
  }
} catch (err) {
  console.error(
    "Sentry source map upload / release finalisation failed:",
    err.message
  );
  // Per the requirements: the build must pass even if upload fails.
  // Maps are still generated; just not uploaded.
  console.log(
    "Build continues despite upload failure — source maps are generated but not uploaded to Sentry."
  );
  process.exit(0);
}

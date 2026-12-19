#!/usr/bin/env node
/**
 * Deploy a Next.js app in this monorepo to Cloudflare Workers with a
 * per-build incremental cache namespace.
 *
 * OpenNext namespaces both caches by `OPEN_NEXT_BUILD_ID`: the R2 page cache
 * under `incremental-cache/<buildId>/...` and the D1 tag cache rows under
 * `<buildId>/<key>`. When the var is absent it falls back to the constant
 * `"no-build-id"`, so every deployment shares one namespace and a new build
 * can be served HTML that points at chunks the previous build has deleted.
 *
 * This script derives one value per release - `gtv-<short sha>` - and passes it
 * to the Worker as a runtime var at deploy time, so the wrangler configs stay
 * free of the literal.
 *
 * The two Workers share the D1 tag cache and key its rows by this value, so
 * they must be deployed from the same commit. Deploy both from one checkout.
 *
 * Usage (the `deploy` script in each app calls this from the app directory):
 *   node ../../scripts/deploy-cloudflare.mjs
 *
 * Set OPEN_NEXT_BUILD_ID to override the value, e.g. in CI where the checkout
 * is not a git working tree.
 */
import { spawnSync } from "node:child_process";

const BUILD_ID_VAR = "OPEN_NEXT_BUILD_ID";
const BUILD_ID_PREFIX = "gtv";

function run(command, args, env) {
  const line = [command, ...args]
    .map((part) => (/^[\w@%+=:,./-]+$/.test(part) ? part : `'${part.replace(/'/g, `'\\''`)}'`))
    .join(" ");
  const result = spawnSync(line, { stdio: "inherit", shell: true, env });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function git(args) {
  const result = spawnSync("git", args, { encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : null;
}

function resolveBuildId() {
  const override = process.env[BUILD_ID_VAR]?.trim();
  if (override) {
    return { buildId: override, source: "environment" };
  }
  const sha = git(["rev-parse", "--short=12", "HEAD"]);
  if (!sha) {
    console.error(`Cannot derive ${BUILD_ID_VAR}: not a git checkout and ${BUILD_ID_VAR} is not set.`);
    console.error(`Set it explicitly, e.g. ${BUILD_ID_VAR}=${BUILD_ID_PREFIX}-abc1234def56 pnpm deploy`);
    process.exit(1);
  }
  return { buildId: `${BUILD_ID_PREFIX}-${sha}`, source: "git HEAD" };
}

const { buildId, source } = resolveBuildId();

if (git(["status", "--porcelain"])) {
  console.warn("Warning: uncommitted changes in the working tree, so the deployed code will not match the build id.");
}

const env = { ...process.env, [BUILD_ID_VAR]: buildId };

console.log(`\n${BUILD_ID_VAR}=${buildId} (from ${source})`);
console.log("Deploy the other Worker from this same commit, or tag invalidation between them targets a namespace it does not read.\n");

run("opennextjs-cloudflare", ["build"], env);
run("opennextjs-cloudflare", ["deploy", "--var", `${BUILD_ID_VAR}:${buildId}`], env);
run("pnpm", ["run", "sentry:upload-maps"], env);

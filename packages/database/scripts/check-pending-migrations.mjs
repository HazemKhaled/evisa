#!/usr/bin/env node
/**
 * Deploy gate: fail the build when the target database has unapplied migrations.
 *
 * It never applies anything. Migrations stay a deliberate step run through
 * wrangler; what was missing tonight was the signal, not the tooling, so a
 * deploy that ships code expecting a column the database does not have stops
 * here instead of reaching production.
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
const args = process.argv.slice(2);
const targetFlagIndex = args.indexOf("--target");
const targetName =
  targetFlagIndex >= 0 ? args[targetFlagIndex + 1] : "production";
const dryRun = args.includes("--dry-run");

let target;
try {
  target = resolveTarget(targetName);
  if (target.name === "preview") assertNotProduction(target);
} catch (error) {
  console.error(`migrations gate: ${error.message}`);
  process.exit(1);
}

if (dryRun) {
  console.log(
    JSON.stringify(
      {
        target: target.name,
        database: target.databaseName,
        config: target.config,
      },
      null,
      2
    )
  );
  process.exit(0);
}

const config = path.join(repoRoot, target.config);
const wrangler = path.join(repoRoot, "node_modules/.bin/wrangler");

let output = "";
try {
  output = execFileSync(
    wrangler,
    ["d1", "migrations", "list", "DB", "--remote", "--config", config],
    { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  );
} catch (error) {
  // A gate that cannot read the migration state must not pass: an unreadable
  // target is exactly the situation that shipped tonight.
  console.error(
    `migrations gate: could not read the migration state of ${target.databaseName}.\n` +
      (error.stdout ?? "") +
      (error.stderr ?? "") +
      "\nRun the gate with a CLOUDFLARE_API_TOKEN that can read this database, or run the migrations manually."
  );
  process.exit(1);
}

const lines = output
  .split("\n")
  .map(line => line.trim())
  .filter(Boolean);
const clean = /no migrations to apply|no migrations to be applied/i.test(
  output
);

if (clean) {
  console.log(`migrations gate: ${target.databaseName} is up to date.`);
  process.exit(0);
}

const pending = lines.filter(line => /\.sql/.test(line));
console.error(
  `migrations gate: ${target.databaseName} has unapplied migrations. ` +
    "This deploy would ship code expecting a schema the database does not have.\n" +
    (pending.length > 0
      ? pending.map(line => `  - ${line}`).join("\n")
      : output) +
    "\nApply them deliberately first: pnpm --filter @repo/database db:migrate:remote " +
    "(production) or db:migrate:preview (preview). Nothing here applies them for you."
);
process.exit(1);

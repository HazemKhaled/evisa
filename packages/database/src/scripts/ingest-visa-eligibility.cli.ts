/**
 * CLI entry for the visa eligibility ingestion.
 *
 * Kept out of `ingest-visa-eligibility.ts` so the Next.js bundle never traces
 * Wrangler. Run with
 * `pnpm --filter @repo/database db:ingest-visa-eligibility --target preview`.
 *
 * There is no default target. This command writes eligibility rows for every
 * destination, so which database it lands in has to be something the operator
 * said out loud - the same class of mistake as a deploy that ships ahead of its
 * migration is a command that writes production because nobody named a target.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import type { D1Database } from "@cloudflare/workers-types";

import { runVisaEligibilityIngest } from "./ingest-visa-eligibility";

interface MigrationTarget {
  name: "production" | "preview";
  databaseName: string;
  databaseId: string;
  config: string;
}

interface MigrationTargetModule {
  TARGETS: Record<string, MigrationTarget>;
  PREVIEW_DATABASE_ID: string;
  resolveTarget: (name: string) => MigrationTarget;
  assertNotProduction: (target: MigrationTarget) => MigrationTarget;
}

interface D1Platform {
  env: { DB?: D1Database };
  dispose: () => Promise<void>;
}

const repoRoot = path.resolve(import.meta.dirname, "../../../..");
const require = createRequire(import.meta.url);
const { TARGETS, PREVIEW_DATABASE_ID, resolveTarget, assertNotProduction } =
  require("../../scripts/migration-target.cjs") as MigrationTargetModule;

const USAGE = `Usage: db:ingest-visa-eligibility --target <${Object.keys(
  TARGETS
).join("|")}>

Targets:
${Object.entries(TARGETS)
  .map(
    ([name, target]) =>
      `  ${name.padEnd(11)} ${target.databaseName} (${target.databaseId}) via ${target.config}`
  )
  .join("\n")}`;

function parseTarget(argv: readonly string[]): string | null {
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--target") {
      return argv[index + 1] ?? "";
    }
    if (arg.startsWith("--target=")) {
      return arg.slice("--target=".length);
    }
  }
  return null;
}

/**
 * The database id the config file actually declares, read from the file rather
 * than assumed from the target table. A config that drifted onto the other
 * database then fails here instead of writing to it.
 */
function configDatabaseId(configPath: string): string {
  const raw = readFileSync(configPath, "utf8");
  const withoutComments = raw
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    // JSONC allows a trailing comma before a closing brace or bracket; JSON
    // does not, and these configs use it.
    .replace(/,\s*([}\]])/g, "$1");
  const parsed = JSON.parse(withoutComments) as {
    d1_databases?: { binding?: string; database_id?: string }[];
  };
  const binding = parsed.d1_databases?.find(entry => entry.binding === "DB");
  if (!binding?.database_id) {
    throw new Error(
      `No DB binding with a database_id in ${configPath}. Refusing to run.`
    );
  }
  return binding.database_id;
}

async function loadD1FromWrangler(
  target: MigrationTarget
): Promise<D1Platform> {
  const { getPlatformProxy } = await import("wrangler");
  const proxy = await getPlatformProxy({
    configPath: path.join(repoRoot, target.config),
    // Remote always: a local D1 is not the database this command exists to
    // write, and silently using one would look like a successful run.
    remoteBindings: true,
  });
  return proxy as D1Platform;
}

function isDirectExecution(): boolean {
  const entryScript = process.argv[1];
  if (!entryScript) {
    return false;
  }
  return (
    entryScript.endsWith("ingest-visa-eligibility.cli.ts") ||
    entryScript.endsWith("ingest-visa-eligibility.cli.js")
  );
}

async function main(): Promise<void> {
  const targetName = parseTarget(process.argv.slice(2));
  if (targetName === null) {
    throw new Error(`No target named.\n\n${USAGE}`);
  }

  const target = resolveTarget(targetName);
  if (target.name === "preview") {
    // The existing rule from the migration scripts: a preview run must never
    // resolve to the production database, with no fallback.
    assertNotProduction(target);
  }

  const declaredId = configDatabaseId(path.join(repoRoot, target.config));
  if (declaredId !== target.databaseId) {
    throw new Error(
      `Refusing to run: ${target.config} declares database ${declaredId}, ` +
        `but target "${target.name}" is ${target.databaseName} (${target.databaseId}). ` +
        (declaredId === PREVIEW_DATABASE_ID
          ? "That is the preview database."
          : "The config and the target disagree.")
    );
  }

  console.info(
    `ingest: target ${target.name} -> ${target.databaseName} (${target.databaseId}) via ${target.config}`
  );

  const platform = await loadD1FromWrangler(target);
  try {
    const binding = platform.env.DB;
    if (!binding) {
      throw new Error(
        `Wrangler config ${target.config} has no DB binding. Refusing to run.`
      );
    }
    const summary = await runVisaEligibilityIngest({ d1: binding });
    console.info("Ingest summary:", JSON.stringify(summary, null, 2));
  } finally {
    await platform.dispose();
  }
}

if (isDirectExecution()) {
  main().catch((error: unknown) => {
    console.error("Failed to ingest visa eligibility:", error);
    process.exitCode = 1;
  });
}

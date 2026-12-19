/**
 * Where a D1 migration command is allowed to point.
 *
 * Tonight's outage was a schema change that reached code without reaching the
 * database, because nothing in either deploy path ever looked. This module is
 * the single place that decides which database a migration command targets, so
 * a preview run cannot resolve to production by accident.
 */

const PRODUCTION_DATABASE_ID = "212c10dd-e3db-4fca-85c5-97b9cdc8f1ec";
const PREVIEW_DATABASE_ID = "82cbd402-8c92-4b26-a824-b8b472deaef4";

const TARGETS = {
  production: {
    name: "production",
    databaseName: "gtv-db",
    databaseId: PRODUCTION_DATABASE_ID,
    config: "packages/database/wrangler.migrations.production.jsonc",
  },
  preview: {
    name: "preview",
    databaseName: "gtv-app-preview",
    databaseId: PREVIEW_DATABASE_ID,
    config: "packages/database/wrangler.migrations.preview.jsonc",
  },
};

function resolveTarget(name) {
  const target = TARGETS[name];
  if (!target) {
    throw new Error(
      `Unknown migration target "${name}". Expected one of: ${Object.keys(TARGETS).join(", ")}.`
    );
  }
  return target;
}

/**
 * A preview command must never point at production. There is no fallback: an
 * unresolvable preview target throws instead of quietly using the production
 * database.
 */
function assertNotProduction(target) {
  if (target.databaseId === PRODUCTION_DATABASE_ID) {
    throw new Error(
      `Refusing to run: target "${target.name}" resolves to the production database (${PRODUCTION_DATABASE_ID}). ` +
        "Preview migrations must target the preview database and nothing else."
    );
  }
  return target;
}

/**
 * Which target a build should use. Production branches and local runs target
 * production only when explicitly asked; everything else that runs in Workers
 * Builds is a preview.
 */
function selectTargetForBranch({ isWorkersBuild, branch, forcedPreview }) {
  if (forcedPreview) return resolveTarget("preview");
  if (isWorkersBuild && branch && branch !== "main")
    return resolveTarget("preview");
  return resolveTarget("production");
}

module.exports = {
  PRODUCTION_DATABASE_ID,
  PREVIEW_DATABASE_ID,
  TARGETS,
  resolveTarget,
  assertNotProduction,
  selectTargetForBranch,
};

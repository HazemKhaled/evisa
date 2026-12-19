/**
 * @jest-environment node
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- the resolver is a CommonJS module so the .mjs scripts and this test share one implementation
const {
  PRODUCTION_DATABASE_ID,
  PREVIEW_DATABASE_ID,
  resolveTarget,
  assertNotProduction,
  selectTargetForBranch,
} = require("../migration-target.cjs") as {
  PRODUCTION_DATABASE_ID: string;
  PREVIEW_DATABASE_ID: string;
  resolveTarget: (name: string) => {
    name: string;
    databaseName: string;
    databaseId: string;
    config: string;
  };
  assertNotProduction: (target: { name: string; databaseId: string }) => {
    name: string;
  };
  selectTargetForBranch: (options: {
    isWorkersBuild?: boolean;
    branch?: string;
    forcedPreview?: boolean;
  }) => { name: string; databaseId: string };
};

describe("migration target", () => {
  it("names the two databases explicitly", () => {
    expect(resolveTarget("production").databaseId).toBe(PRODUCTION_DATABASE_ID);
    expect(resolveTarget("preview").databaseId).toBe(PREVIEW_DATABASE_ID);
    expect(resolveTarget("production").databaseId).not.toBe(
      resolveTarget("preview").databaseId
    );
  });

  it("points each target at its own config file", () => {
    expect(resolveTarget("production").config).toMatch(
      /wrangler\.migrations\.production\.jsonc$/
    );
    expect(resolveTarget("preview").config).toMatch(
      /wrangler\.migrations\.preview\.jsonc$/
    );
  });

  it("refuses an unknown target instead of falling back", () => {
    expect(() => resolveTarget("prod")).toThrow(/Unknown migration target/);
    expect(() => resolveTarget("")).toThrow(/Unknown migration target/);
  });

  it("refuses a preview run that resolves to production", () => {
    expect(() =>
      assertNotProduction({
        name: "preview",
        databaseId: PRODUCTION_DATABASE_ID,
      })
    ).toThrow(/production database/);
  });

  it("selects preview for a branch build and production for main", () => {
    expect(
      selectTargetForBranch({ isWorkersBuild: true, branch: "feat/x" }).name
    ).toBe("preview");
    expect(
      selectTargetForBranch({ isWorkersBuild: true, branch: "main" }).name
    ).toBe("production");
    expect(selectTargetForBranch({ isWorkersBuild: false }).name).toBe(
      "production"
    );
    expect(
      selectTargetForBranch({
        isWorkersBuild: true,
        branch: "main",
        forcedPreview: true,
      }).name
    ).toBe("preview");
  });
});

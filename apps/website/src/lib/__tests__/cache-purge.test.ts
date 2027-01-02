/**
 * @jest-environment node
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { computeCacheKey, regionalCacheUrl } from "@/lib/cache-purge";

describe("computeCacheKey", () => {
  const cachePath = "/en/blog/uae-golden-visa-requirements-2027";
  const buildId = "test-build";

  it("matches the OpenNext R2 key for a full-route cache entry", () => {
    const hash = createHash("sha256").update(cachePath).digest("hex");
    const expected = `incremental-cache/${buildId}/${hash}.cache`;

    expect(computeCacheKey(cachePath, { cacheType: "cache", buildId })).toBe(
      expected
    );
    expect(expected.endsWith(".page")).toBe(false);
  });

  it("defaults to the cache type OpenNext writes, not page", () => {
    const hash = createHash("sha256").update(cachePath).digest("hex");
    expect(computeCacheKey(cachePath, { buildId })).toBe(
      `incremental-cache/${buildId}/${hash}.cache`
    );
  });

  it("tracks the OpenNext helper that writes R2 keys", () => {
    const internalPath = path.resolve(
      __dirname,
      "../../../../../node_modules/@opennextjs/cloudflare/dist/api/overrides/internal.js"
    );
    const source = readFileSync(internalPath, "utf8");
    expect(source).toContain('cacheType = "cache"');
    expect(source).toContain("${prefix}/${buildId}/${hash}.${cacheType}");

    const r2Path = path.join(
      path.dirname(internalPath),
      "incremental-cache/r2-incremental-cache.js"
    );
    const r2Source = readFileSync(r2Path, "utf8");
    expect(r2Source).toContain("computeCacheKey(key");
  });
});

describe("regionalCacheUrl", () => {
  it("matches the Cache API URL OpenNext uses for a path", () => {
    expect(
      regionalCacheUrl(
        "/en/blog/uae-golden-visa-requirements-2027",
        "cache",
        "test-build"
      )
    ).toBe(
      "http://cache.local/test-build/en/blog/uae-golden-visa-requirements-2027.cache"
    );
  });

  it("refuses a key whose path would resolve to a different Cache API URL", () => {
    expect(regionalCacheUrl("/en/../admin", "cache", "test-build")).toBeNull();
  });
});

/**
 * @jest-environment node
 */
import { createHash } from "node:crypto";

import {
  computeCacheKey,
  computeCacheUrlKey,
  DEFAULT_CACHE_TYPE,
  FALLBACK_BUILD_ID,
} from "../cache-purge";

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

describe("incremental cache keys", () => {
  it("defaults to the cache type the runtime writes page and notFound entries under", () => {
    // @opennextjs/cloudflare 1.21.2: `computeCacheKey` defaults cacheType to
    // "cache", and @opennextjs/aws writes `{ type: "notFound" }` and page
    // entries with "cache". Anything else hashes to a key nothing writes.
    expect(DEFAULT_CACHE_TYPE).toBe("cache");
  });

  it("builds the R2 key the runtime writes", () => {
    expect(computeCacheKey("/en/blog/my-post", { buildId: "test-build" })).toBe(
      `incremental-cache/test-build/${sha256("/en/blog/my-post")}.cache`
    );

    expect(
      computeCacheKey("/en/blog/my-post", {
        buildId: "test-build",
        cacheType: "fetch",
      })
    ).toBe(`incremental-cache/test-build/${sha256("/en/blog/my-post")}.fetch`);
  });

  it("falls back to the constant build id the runtime uses", () => {
    expect(computeCacheKey("/en")).toBe(
      `incremental-cache/${FALLBACK_BUILD_ID}/${sha256("/en")}.cache`
    );
  });

  it("builds the Cache API URL of the colo copy", () => {
    expect(
      computeCacheUrlKey("/en/blog/my-post", { buildId: "test-build" })
    ).toBe("http://cache.local/test-build/en/blog/my-post.cache");
  });

  it("encodes each segment the way the regional cache does", () => {
    expect(
      computeCacheUrlKey("/en/blog/my post", { buildId: "test-build" })
    ).toBe("http://cache.local/test-build/en/blog/my%20post.cache");
  });

  it("returns null for a key the URL parser would resolve to another entry", () => {
    expect(
      computeCacheUrlKey("/en/../admin", { buildId: "test-build" })
    ).toBeNull();
  });
});

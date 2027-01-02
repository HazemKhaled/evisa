import { createHash } from "node:crypto";

const FALLBACK_BUILD_ID = "no-build-id";
const DEFAULT_PREFIX = "incremental-cache";

/**
 * The cache type `@opennextjs/cloudflare` writes page and `notFound` entries
 * under. It is the default in the package's own `computeCacheKey`
 * (`dist/api/overrides/internal.js`, 1.21.2) and the value its adapter passes
 * for every page write (`@opennextjs/aws` `adapters/cache.js`: page entries and
 * `{ type: "notFound" }` entries are both `set(key, value, "cache")`; only
 * fetch entries use `"fetch"`).
 *
 * Purging under any other name hashes to a key nothing writes: the delete
 * succeeds, the route reports success, and the stale entry stays. That is what
 * `"page"` did here.
 */
const DEFAULT_CACHE_TYPE = "cache";

/** The named Cache API store the regional cache keeps colo copies in. */
const REGIONAL_CACHE_NAME = "incremental-cache";

/** Origin of the Cache API URLs the regional cache reads and writes. */
const REGIONAL_CACHE_ORIGIN = "http://cache.local";

interface CacheKeyOptions {
  prefix?: string;
  buildId?: string;
  cacheType?: string;
}

function computeCacheKey(key: string, options: CacheKeyOptions = {}): string {
  const {
    cacheType = DEFAULT_CACHE_TYPE,
    prefix = DEFAULT_PREFIX,
    buildId = FALLBACK_BUILD_ID,
  } = options;
  const hash = createHash("sha256").update(key).digest("hex");
  return `${prefix}/${buildId}/${hash}.${cacheType}`.replace(/\/+/g, "/");
}

/**
 * The Cache API URL of an entry's colo copy, mirroring `RegionalCache.getCacheUrlKey`
 * in `@opennextjs/cloudflare` 1.21.2 (including its segment-by-segment encoding,
 * which stops a key from resolving to a different entry's URL).
 *
 * Deleting the R2 object is not enough on its own: a colo that already holds the
 * entry serves it from the Cache API until its `cache-control` age runs out, and
 * the age of an entry with a long `revalidate` (the blog post page uses 2592000)
 * is that revalidate. Returns `null` when the key holds a `.` or `..` segment,
 * which the URL parser would resolve.
 */
function computeCacheUrlKey(
  key: string,
  options: CacheKeyOptions = {}
): string | null {
  const { cacheType = DEFAULT_CACHE_TYPE, buildId = FALLBACK_BUILD_ID } =
    options;
  const segments = `/${buildId}/${key}.${cacheType}`
    .replace(/\/+/g, "/")
    .split("/");
  if (segments.some(segment => segment === "." || segment === "..")) {
    return null;
  }
  return `${REGIONAL_CACHE_ORIGIN}${segments.map(encodeURIComponent).join("/")}`;
}

export {
  computeCacheKey,
  computeCacheUrlKey,
  DEFAULT_CACHE_TYPE,
  DEFAULT_PREFIX,
  FALLBACK_BUILD_ID,
  REGIONAL_CACHE_NAME,
  REGIONAL_CACHE_ORIGIN,
};

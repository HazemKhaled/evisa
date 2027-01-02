import { createHash } from "node:crypto";

const FALLBACK_BUILD_ID = "no-build-id";
const DEFAULT_PREFIX = "incremental-cache";
/** OpenNext stores full-route, app-page and not-found entries under this suffix. */
const DEFAULT_CACHE_TYPE = "cache";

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
 * Cache API URL OpenNext's regional cache uses for `key`.
 *
 * Matches `getCacheUrlKey` in `@opennextjs/cloudflare` regional-cache: each
 * path segment is encoded so a key cannot resolve to a different entry.
 */
function regionalCacheUrl(
  key: string,
  cacheType: string = DEFAULT_CACHE_TYPE,
  buildId: string = FALLBACK_BUILD_ID
): string | null {
  const segments = `/${buildId}/${key}.${cacheType}`
    .replace(/\/+/g, "/")
    .split("/");
  if (segments.some(segment => segment === "." || segment === "..")) {
    return null;
  }
  return `http://cache.local${segments.map(encodeURIComponent).join("/")}`;
}

export {
  computeCacheKey,
  DEFAULT_CACHE_TYPE,
  DEFAULT_PREFIX,
  FALLBACK_BUILD_ID,
  regionalCacheUrl,
};

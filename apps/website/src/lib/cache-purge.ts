import { createHash } from "node:crypto";

const FALLBACK_BUILD_ID = "no-build-id";
const DEFAULT_PREFIX = "incremental-cache";

interface CacheKeyOptions {
  prefix?: string;
  buildId?: string;
  cacheType?: string;
}

function computeCacheKey(key: string, options: CacheKeyOptions = {}): string {
  const {
    cacheType = "page",
    prefix = DEFAULT_PREFIX,
    buildId = FALLBACK_BUILD_ID,
  } = options;
  const hash = createHash("sha256").update(key).digest("hex");
  return `${prefix}/${buildId}/${hash}.${cacheType}`.replace(/\/+/g, "/");
}

export { computeCacheKey, DEFAULT_PREFIX, FALLBACK_BUILD_ID };

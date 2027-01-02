import { timingSafeEqual } from "node:crypto";

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

import { isKnownTag } from "@/lib/cache/keys";
import {
  computeCacheKey,
  computeCacheUrlKey,
  DEFAULT_CACHE_TYPE,
  REGIONAL_CACHE_NAME,
} from "@/lib/cache-purge";

interface PurgeRequestBody {
  paths?: string[];
  path?: string;
  cacheTypes?: string[];
  /**
   * Cache tags to expire in this worker. The admin worker runs a separate Next
   * build, so its own `revalidateTag` calls write tag rows under a different
   * build id and the public site never sees them. Sending the tags here lets
   * this worker invalidate its own `unstable_cache` entries.
   */
  tags?: string[];
}

/** Upper bounds so one authenticated request cannot turn into thousands of R2 deletes. */
const MAX_PATHS = 200;
const MAX_PATH_LENGTH = 2048;
const MAX_TAGS = 50;
const MAX_TAG_LENGTH = 200;

/**
 * Cache kinds this endpoint may delete.
 *
 * `@opennextjs/cloudflare` 1.21.2 writes page and `notFound` entries as
 * `cache`, and fetch entries as `fetch` (see `DEFAULT_CACHE_TYPE` in
 * `@/lib/cache-purge`). Anything else is refused rather than used to build an
 * arbitrary R2 key.
 */
const ALLOWED_CACHE_TYPES = new Set(["cache", "fetch"]);

/**
 * `page` is not a cache type the runtime writes. It is accepted only as a
 * legacy alias for `cache`, so a purge from an admin worker built before this
 * change still deletes the entry that exists instead of reporting success for a
 * key nothing has ever written.
 */
const CACHE_TYPE_ALIASES: Record<string, string> = { page: "cache" };

/**
 * Constant-time bearer check. The secret never reaches the client bundle: it is
 * read from the Worker environment, which must supply it as a secret
 * (`wrangler secret put CACHE_PURGE_SECRET`), not as a plaintext `vars` entry.
 */
function hasValidSecret(request: NextRequest, secret: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const provided = Buffer.from(header, "utf8");
  const expected = Buffer.from(`Bearer ${secret}`, "utf8");

  if (provided.length !== expected.length) {
    return false;
  }

  return timingSafeEqual(provided, expected);
}

function isSafePath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_PATH_LENGTH &&
    value.startsWith("/") &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

/** Tags are plain identifiers such as `blog` or `blog-en`; nothing else is accepted. */
function isSafeTag(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_TAG_LENGTH &&
    /^[A-Za-z0-9._:-]+$/.test(value)
  );
}

/** The cache type to purge for, or `null` when the caller asked for something unknown. */
function resolveCacheType(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const resolved = CACHE_TYPE_ALIASES[value] ?? value;
  return ALLOWED_CACHE_TYPES.has(resolved) ? resolved : null;
}

/**
 * The colo's Cache API store, or `null` where the Cache API is not available
 * (a Node process rather than the Worker). A purge that cannot reach it still
 * deletes the R2 object; it reports the colo copy as not evicted.
 */
async function openRegionalCache(): Promise<Cache | null> {
  try {
    if (typeof caches === "undefined") {
      return null;
    }
    return await caches.open(REGIONAL_CACHE_NAME);
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  // Fail closed: without a configured secret this endpoint mutates shared cache
  // state for anyone who can reach it, so it must refuse to run at all.
  const purgeSecret = process.env.CACHE_PURGE_SECRET?.trim();
  if (!purgeSecret) {
    console.error(
      "Cache purge refused: CACHE_PURGE_SECRET is not configured. Set it with `wrangler secret put CACHE_PURGE_SECRET`."
    );
    return NextResponse.json(
      { error: "Cache purge is not configured" },
      { status: 503 }
    );
  }

  if (!hasValidSecret(request, purgeSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: PurgeRequestBody;
  try {
    body = (await request.json()) as PurgeRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Support both single path (for backward compatibility) and multiple paths
  const rawPaths = body.paths ?? (body.path ? [body.path] : []);
  const rawCacheTypes = body.cacheTypes ?? [DEFAULT_CACHE_TYPE];
  const rawTags = body.tags ?? [];

  if (!Array.isArray(rawPaths) || !rawPaths.every(isSafePath)) {
    return NextResponse.json(
      { error: "paths must be an array of absolute URL paths" },
      { status: 400 }
    );
  }

  if (!Array.isArray(rawTags) || !rawTags.every(isSafeTag)) {
    return NextResponse.json(
      { error: "tags must be an array of cache tag identifiers" },
      { status: 400 }
    );
  }

  if (rawPaths.length === 0 && rawTags.length === 0) {
    return NextResponse.json(
      { error: "At least one path or tag is required" },
      { status: 400 }
    );
  }

  if (rawPaths.length > MAX_PATHS) {
    return NextResponse.json(
      { error: `At most ${MAX_PATHS} paths may be purged in one request` },
      { status: 400 }
    );
  }

  if (rawTags.length > MAX_TAGS) {
    return NextResponse.json(
      { error: `At most ${MAX_TAGS} tags may be expired in one request` },
      { status: 400 }
    );
  }

  const requestedCacheTypes = Array.isArray(rawCacheTypes)
    ? rawCacheTypes.map(resolveCacheType)
    : [];

  if (
    requestedCacheTypes.length === 0 ||
    requestedCacheTypes.some(type => type === null)
  ) {
    return NextResponse.json(
      {
        error: `cacheTypes must be a non-empty array of: ${[...ALLOWED_CACHE_TYPES].join(", ")}`,
      },
      { status: 400 }
    );
  }

  const paths = rawPaths as string[];
  const cacheTypes = requestedCacheTypes as string[];
  const tags = rawTags as string[];

  try {
    // Tags first: they expire the data entries behind the pages, so a page
    // re-rendered below reads fresh rows instead of the previous list.
    const revalidatedTags: Record<string, boolean> = {};
    for (const tag of tags) {
      // A tag nobody builds expires nothing and still reports success, which
      // is how a typo on the sending side costs someone an afternoon. Log it
      // and pass it through: a working purge must not start failing.
      if (!isKnownTag(tag)) {
        console.warn(
          `Cache purge: "${tag}" is not a tag this site builds; it will expire nothing.`
        );
      }

      try {
        revalidateTag(tag, { expire: 0 });
        revalidatedTags[tag] = true;
      } catch (err) {
        console.error(`Failed to revalidate tag ${tag}:`, err);
        revalidatedTags[tag] = false;
      }
    }

    const results: Record<string, Record<string, boolean>> = {};
    const evicted: Record<string, Record<string, boolean>> = {};

    if (paths.length > 0) {
      // Object bindings only exist on the Cloudflare context — they never show
      // up in process.env. Use getCloudflareContext() for R2/D1 env bindings.
      const { env } = getCloudflareContext();
      const r2 = env.NEXT_INC_CACHE_R2_BUCKET;

      if (!r2) {
        return NextResponse.json(
          { error: "R2 bucket not configured" },
          { status: 500 }
        );
      }

      // Same build id the incremental cache writes entries under at runtime.
      const buildId = process.env.OPEN_NEXT_BUILD_ID;
      const regionalCache = await openRegionalCache();

      for (const path of paths) {
        results[path] = {};
        evicted[path] = {};

        for (const cacheType of cacheTypes) {
          const r2Key = computeCacheKey(path, { cacheType, buildId });
          try {
            await r2.delete(r2Key);
            results[path][r2Key] = true;
          } catch (err) {
            console.error(`Failed to purge ${r2Key}:`, err);
            results[path][r2Key] = false;
          }

          // The R2 delete does not reach a colo that already holds the entry in
          // its Cache API store: that copy is served until its own age runs out.
          const urlKey = computeCacheUrlKey(path, { cacheType, buildId });
          if (!urlKey) {
            continue;
          }
          if (!regionalCache) {
            evicted[path][urlKey] = false;
            continue;
          }
          try {
            await regionalCache.delete(urlKey);
            evicted[path][urlKey] = true;
          } catch (err) {
            console.error(`Failed to evict colo copy ${urlKey}:`, err);
            evicted[path][urlKey] = false;
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      results,
      evicted,
      revalidatedTags,
    });
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

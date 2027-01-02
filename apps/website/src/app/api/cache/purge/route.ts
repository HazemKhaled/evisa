import { timingSafeEqual } from "node:crypto";

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

import { isKnownTag } from "@/lib/cache/keys";
import {
  computeCacheKey,
  DEFAULT_CACHE_TYPE,
  FALLBACK_BUILD_ID,
  regionalCacheUrl,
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
 * Cache kinds this endpoint may delete. OpenNext writes full-route and
 * not-found entries as `cache`; `page` is accepted so older callers still
 * succeed, and every path purge also deletes the `cache` entry.
 */
const ALLOWED_CACHE_TYPES = new Set(["page", "cache"]);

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

  if (
    !Array.isArray(rawCacheTypes) ||
    rawCacheTypes.length === 0 ||
    !rawCacheTypes.every(
      type => typeof type === "string" && ALLOWED_CACHE_TYPES.has(type)
    )
  ) {
    return NextResponse.json(
      {
        error: `cacheTypes must be a non-empty array of: ${[...ALLOWED_CACHE_TYPES].join(", ")}`,
      },
      { status: 400 }
    );
  }

  const paths = rawPaths as string[];
  const cacheTypes = rawCacheTypes as string[];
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
      const buildId = process.env.OPEN_NEXT_BUILD_ID ?? FALLBACK_BUILD_ID;
      // Always drop the OpenNext `.cache` object. Callers that still send
      // `page` would otherwise delete a key that was never written.
      const typesToDelete = [...new Set([...cacheTypes, DEFAULT_CACHE_TYPE])];

      for (const path of paths) {
        results[path] = {};
        for (const cacheType of typesToDelete) {
          const r2Key = computeCacheKey(path, { cacheType, buildId });
          try {
            await r2.delete(r2Key);
            await deleteRegionalCacheEntry(path, cacheType, buildId);
            results[path][r2Key] = true;
          } catch (err) {
            console.error(`Failed to purge ${r2Key}:`, err);
            results[path][r2Key] = false;
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      results,
      revalidatedTags,
    });
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * Drop the colo Cache API entry that `withRegionalCache` keeps in front of R2.
 * Deleting only the R2 object leaves a HIT until that regional entry expires.
 */
async function deleteRegionalCacheEntry(
  path: string,
  cacheType: string,
  buildId: string
): Promise<void> {
  if (typeof caches === "undefined") {
    return;
  }
  const urlKey = regionalCacheUrl(path, cacheType, buildId);
  if (urlKey === null) {
    return;
  }
  const cache = await caches.open("incremental-cache");
  await cache.delete(urlKey);
}

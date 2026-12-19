import { timingSafeEqual } from "node:crypto";

import { getCloudflareContext } from "@opennextjs/cloudflare";
import { type NextRequest, NextResponse } from "next/server";

import { computeCacheKey } from "@/lib/cache-purge";

interface PurgeRequestBody {
  paths?: string[];
  path?: string;
  cacheTypes?: string[];
}

/** Upper bounds so one authenticated request cannot turn into thousands of R2 deletes. */
const MAX_PATHS = 200;
const MAX_PATH_LENGTH = 2048;

/**
 * Cache kinds this endpoint may delete. Only `page` entries are written by the
 * publish flow (`purgePublicSiteIncrementalCache`), so anything else is refused
 * rather than used to build an arbitrary R2 key.
 */
const ALLOWED_CACHE_TYPES = new Set(["page"]);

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
  const rawCacheTypes = body.cacheTypes ?? ["page"];

  if (!Array.isArray(rawPaths) || !rawPaths.every(isSafePath)) {
    return NextResponse.json(
      { error: "paths must be an array of absolute URL paths" },
      { status: 400 }
    );
  }

  if (rawPaths.length === 0) {
    return NextResponse.json(
      { error: "At least one path is required" },
      { status: 400 }
    );
  }

  if (rawPaths.length > MAX_PATHS) {
    return NextResponse.json(
      { error: `At most ${MAX_PATHS} paths may be purged in one request` },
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

  try {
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
    const results: Record<string, Record<string, boolean>> = {};

    for (const path of paths) {
      results[path] = {};
      for (const cacheType of cacheTypes) {
        const r2Key = computeCacheKey(path, { cacheType, buildId });
        try {
          await r2.delete(r2Key);
          results[path][r2Key] = true;
        } catch (err) {
          console.error(`Failed to purge ${r2Key}:`, err);
          results[path][r2Key] = false;
        }
      }
    }

    return NextResponse.json({
      success: true,
      results,
    });
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

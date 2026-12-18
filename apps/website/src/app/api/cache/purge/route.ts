import { getCloudflareContext } from "@opennextjs/cloudflare";
import { type NextRequest, NextResponse } from "next/server";

import { computeCacheKey } from "@/lib/cache-purge";

interface PurgeRequestBody {
  paths?: string[];
  path?: string;
  cacheTypes?: string[];
}

export async function POST(request: NextRequest) {
  try {
    const body: PurgeRequestBody = await request.json();
    // Support both single path (for backward compatibility) and multiple paths
    const paths = body.paths || (body.path ? [body.path] : []);
    const cacheTypes = body.cacheTypes || ["page"];

    if (paths.length === 0) {
      return NextResponse.json(
        { error: "At least one path is required" },
        { status: 400 }
      );
    }

    // Verify authorization - only allow from admin or with secret
    const authHeader = request.headers.get("authorization");
    const purgeSecret = process.env.CACHE_PURGE_SECRET;

    if (purgeSecret && authHeader !== `Bearer ${purgeSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
        } catch (_error) {
          console.error(`Failed to purge ${r2Key}:`, _error);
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
import { type NextRequest, NextResponse } from "next/server";

import { computeCacheKey } from "@/lib/cache-purge";

interface CloudflareEnv {
  NEXT_INC_CACHE_R2_BUCKET: R2Bucket;
}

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

    // Get R2 bucket from Cloudflare environment
    const env = process.env as unknown as CloudflareEnv;
    const r2 = env.NEXT_INC_CACHE_R2_BUCKET;

    if (!r2) {
      return NextResponse.json(
        { error: "R2 bucket not configured" },
        { status: 500 }
      );
    }

    const results: Record<string, Record<string, boolean>> = {};

    for (const path of paths) {
      results[path] = {};
      for (const cacheType of cacheTypes) {
        const r2Key = computeCacheKey(path, { cacheType });
        try {
          await r2.delete(r2Key);
          results[path][cacheType] = true;
        } catch (error) {
          console.error(
            `Failed to purge ${cacheType} cache for ${path}:`,
            error
          );
          results[path][cacheType] = false;
        }
      }
    }

    return NextResponse.json({
      success: true,
      results,
    });
  } catch (error) {
    console.error("Cache purge error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

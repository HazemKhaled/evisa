import { timingSafeEqual } from "node:crypto";

import { revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

import { isKnownTag } from "@/lib/cache/keys";
import { pathSoftTag } from "@/lib/cache-purge";

interface PurgeRequestBody {
  /**
   * Page paths to invalidate. Each one is expired as its `_N_T_` soft tag, the
   * tag Next.js puts on the entry it renders for that path - including a
   * cached `notFound` entry, which carries no data tags.
   */
  paths?: string[];
  path?: string;
  /**
   * Cache tags to expire in this worker. The admin worker runs a separate Next
   * build, so its own `revalidateTag` calls write tag rows under a different
   * build id and the public site never sees them. Sending the tags here lets
   * this worker invalidate its own `unstable_cache` entries.
   */
  tags?: string[];
}

/** Upper bounds so one authenticated request cannot turn into thousands of tag writes. */
const MAX_PATHS = 200;
const MAX_PATH_LENGTH = 2048;
const MAX_TAGS = 50;
const MAX_TAG_LENGTH = 200;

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
    !/[\u0000-\u001f\u007f]/.test(value) &&
    !value.split("/").some(segment => segment === "." || segment === "..")
  );
}

/**
 * Tags are plain identifiers such as `blog` or `blog-en`, plus the soft tags
 * Next.js writes for a page (`_N_T_/en/blog/my-post`). Both end up as a row in
 * the tag cache, so anything that is not a plain tag is refused.
 */
function isSafeTag(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_TAG_LENGTH &&
    /^[A-Za-z0-9._:/-]+$/.test(value) &&
    !value.split("/").some(segment => segment === "." || segment === "..")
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

  const paths = rawPaths as string[];
  const tags = rawTags as string[];

  try {
    const revalidatedTags: Record<string, boolean> = {};

    // Data tags first: they expire the `unstable_cache` entries behind the
    // pages, so a page re-rendered below reads fresh rows.
    //
    // A tag nobody builds expires nothing and still reports success, which is
    // how a typo on the sending side costs someone an afternoon. Log it and
    // pass it through: a working purge must not start failing.
    const expireTag = (tag: string) => {
      if (!isKnownTag(tag) && !tag.startsWith("_N_T_")) {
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
    };

    for (const tag of tags) {
      expireTag(tag);
    }

    // Then the page entries themselves. A path is expired as the soft tag
    // Next.js put on the entry it rendered there; that is what marks a cached
    // page - or a cached 404, which carries no data tags - as revalidated.
    for (const path of paths) {
      expireTag(pathSoftTag(path));
    }

    return NextResponse.json({
      success: true,
      results: {},
      revalidatedTags,
    });
  } catch {
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

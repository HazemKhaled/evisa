/**
 * @jest-environment node
 */
import { createHash } from "node:crypto";

import { pathSoftTag, SOFT_TAG_PREFIX } from "../cache-purge";

describe("page cache tags", () => {
  it("names the entry Next.js renders for a path", () => {
    // The tag Next.js puts on the cache entry for a path: `_N_T_` + the path.
    // Verified against a live entry: a cached 404 for /en/blog/zzz-probe-1
    // carries `_N_T_/en/blog/zzz-probe-1` in its x-next-cache-tags header.
    expect(pathSoftTag("/en/blog/my-post")).toBe("_N_T_/en/blog/my-post");
    expect(pathSoftTag("/")).toBe("_N_T_/");
    expect(SOFT_TAG_PREFIX).toBe("_N_T_");
  });

  it("drops a trailing slash, which the site does not serve", () => {
    // `/en/blog/my-post/` is rendered by the entry tagged with the slashless
    // path; expiring the slash-suffixed tag would report success and leave the
    // page, including a cached 404, unchanged.
    expect(pathSoftTag("/en/blog/my-post/")).toBe("_N_T_/en/blog/my-post");
    expect(pathSoftTag("/en/blog/my-post//")).toBe("_N_T_/en/blog/my-post");
    expect(pathSoftTag("/")).toBe("_N_T_/");
  });

  it("is not the key the incremental cache stores the entry under", () => {
    // Why the purge expires the tag instead of deleting a key: Next 16 scopes
    // the incremental cache key by the owning route, so it cannot be rebuilt
    // from the path alone. This is the shape it has (a route cache key), and
    // the R2 object name is its sha256 - not sha256 of the path.
    const appEntry = "/[locale]/blog/[slug]/page";
    const routeCacheKey = `/route-cache/APP_PAGE/${createHash("sha256")
      .update(appEntry)
      .digest("hex")}/$/en/blog/my-post`;

    expect(routeCacheKey).not.toContain("/en/blog/my-post.cache");
    expect(createHash("sha256").update(routeCacheKey).digest("hex")).not.toBe(
      createHash("sha256").update("/en/blog/my-post").digest("hex")
    );
  });
});

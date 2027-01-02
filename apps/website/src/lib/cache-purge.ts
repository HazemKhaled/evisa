/**
 * Cache tags that name a single rendered page, as Next.js writes them.
 *
 * Every page entry's `x-next-cache-tags` header carries one soft tag per route
 * segment plus one for the concrete path, e.g. a cached `/en/blog/my-post`
 * entry is tagged:
 *
 *   _N_T_/layout, _N_T_/[locale]/layout, _N_T_/[locale]/blog/layout,
 *   _N_T_/[locale]/blog/[slug]/layout, _N_T_/[locale]/blog/[slug]/page,
 *   _N_T_/en/blog/my-post
 *
 * Expiring the concrete-path tag in this worker makes the tag cache report the
 * entry as revalidated, which is what the cache adapter acts on: it drops the
 * colo copy of the entry and re-renders on the next request. This is the only
 * handle on a cached `notFound` entry: a 404 written before a post existed
 * carries the `_N_T_` tags only, so expiring the data tags (`blog`, `blog-en`)
 * leaves it in place, and the incremental cache key cannot be rebuilt from the
 * path alone because Next 16 scopes it by route
 * (`/route-cache/APP_PAGE/<sha256 of the app entry>/$<path>`).
 */
const SOFT_TAG_PREFIX = "_N_T_";

/** The tag that names the page rendered at `path`. */
function pathSoftTag(path: string): string {
  // The site does not enable `trailingSlash`, so `/en/blog/my-post/` is served
  // by the entry tagged `_N_T_/en/blog/my-post`. Expiring the slash-suffixed
  // tag would report success and leave that entry in place. `revalidatePath`
  // normalises the same way; `/` is the one path that keeps its slash.
  const normalized = path.length > 1 ? path.replace(/\/+$/, "") : path;
  return `${SOFT_TAG_PREFIX}${normalized}`;
}

export { pathSoftTag, SOFT_TAG_PREFIX };

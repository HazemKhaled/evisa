# Cache invalidation on the public site

**Last Updated**: January 2027

How a published change reaches a visitor, and the one failure this site has hit: a blog page that answered 404 before its post was published keeps answering 404 after it is live.

---

## The layers

| Layer             | Where it lives                                                                  | What it holds                                    | How long it holds it                                               |
| ----------------- | ------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------ |
| Colo cache        | Cloudflare Worker cache, per data centre                                        | A copy of an ISR/SSG entry, read before R2       | Up to 30 minutes (`withRegionalCache`, `mode: "long-lived"`)       |
| Incremental cache | R2 bucket `gtv-cache`, key `incremental-cache/<buildId>/<sha256(path)>.page`    | The rendered page entry and its revalidate stamp | Until the route's `revalidate` window ends, or until it is deleted |
| Tag cache         | D1 `gtv-opennext-cache` (`NEXT_TAG_CACHE_D1`)                                   | Tag to path rows for on-demand revalidation      | Until the tag is expired                                           |
| Data cache        | Inside the worker (`cached()` in `apps/website/src/lib/services/blog/cache.ts`) | Results of the blog queries                      | Per entry tag and revalidate                                       |

The website worker binds its database as `DB` (`gtv-db`) and its cache as `NEXT_INC_CACHE_R2_BUCKET` (`gtv-cache`). The admin worker is a separate Next build with its own build id, so a `revalidateTag` or `revalidatePath` call made there writes tag rows the website never reads.

## The 404 that outlives the draft

`apps/website/src/app/[locale]/blog/[slug]/page.tsx` exports `revalidate = 2592000`, so a rendered blog page entry is good for 30 days. If the page is requested while its post is still a draft, `getBlogPost` returns null and the route calls `notFound()`. That 404 is a rendered page entry like any other, and it is held for the same window.

The guard in `getBlogPostBySlug` ("don't cache null results") stops a null result entering the data cache. It does not stop the page-level entry, and it cannot remove one that already exists.

What it looks like from outside, for a post that is published and correct in the database:

- `HTTP 404`, `cache-control: private, no-cache, no-store, max-age=0, must-revalidate`, `x-opennext-cache: HIT`
- a working page returns `HTTP 200`, `cache-control: s-maxage=..., stale-while-revalidate=2592000`, `x-opennext-cache: HIT`

A redeploy does not clear it: the incremental cache lives in R2, not in the deployment.

## What the publish path already does

`create_blog_post`, `upsert_blog_post_locale`, `publish_blog_post` and `unpublish_blog_post` in `apps/admin/src/lib/mcp/tools.ts` call `purgeBlogPostIncrementalCache(slug)`. That function sends all 8 locale paths of the post, its list pages and the locale roots to `POST /api/cache/purge` on the website, together with the blog tags, and the website deletes the R2 key for each path and expires the tags in its own worker.

Two limits are worth knowing:

1. **A purge that reports success is not proof the page moved.** `r2.delete()` on a key that does not exist succeeds. The endpoint reports `true` per path whether or not an entry was there.
2. **A purge cannot reach the colo copy.** The R2 key is gone, but the entry a data centre already holds is served until its own window ends. A page can therefore keep answering with the old body, or the old 404, for up to 30 minutes after a correct purge.

## Operating rules

- After publishing a post, or after fixing one that has ever answered 404, check the URL once. If it still answers with the old response, the cache is not the suspect any more: wait out the 30-minute colo window, then check once more. Repeated checks keep the entry warm.
- If it still answers 404 after the colo window, stop looking at the cache. The render is failing, and the data path is the place to look: the `DB` binding, the row's `is_published` and `deleted_at`, and the presence of the locale row.
- Purge through the admin MCP tool `revalidate_public_paths` (it holds the website secret) or `POST /api/cache/purge` directly. Do not clear the whole bucket: the keys are per path and the bucket is shared by every page.
- `admin.gettravelvisa.com` blocks some user agents at the edge (Cloudflare error 1010). A script that calls the admin MCP needs a normal browser `User-Agent`; the Python default is refused.

## Diagnosing one URL

```bash
curl -sS -o /dev/null -D - -A "Mozilla/5.0" "https://gettravelvisa.com/en/blog/<slug>" | grep -iE '^(HTTP|x-opennext-cache|cache-control|cf-placement)'
```

`x-opennext-cache: HIT` with `s-maxage` is a cached page. `x-opennext-cache: HIT` with `no-store` and a 404 is a cached not-found entry. `MISS` means the worker rendered it for this request.

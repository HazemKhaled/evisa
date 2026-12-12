/**
 * ISR cache contract for public-site blog content (HAZ-145).
 *
 * Two tiers, named after what the cached artifact asserts:
 *
 * 1. Availability (1 h) — caches whose answer decides whether a URL renders
 *    content or a 404: the `blog/[slug]` and `d/[destination]/blog` route
 *    segments, the per-slug reads behind them (`getBlogPostBySlug`,
 *    `getPublishedLocalesForBlogSlug`), `getBlogPostsByDestination`,
 *    `getLocalesWithDestinationBlogPosts`, and the blog/destination sitemaps
 *    that advertise those URLs. A stale 404 (a "negative cache") self-heals
 *    inside this window.
 *
 * 2. Content (24 h) — listings, related posts, tags, slugs. Admin and MCP
 *    mutations invalidate these on demand through `invalidatePublicBlog()`
 *    (shared `NEXT_TAG_CACHE_D1` tag cache), so the TTL is only the self-heal
 *    bound for writes that bypass that path.
 *
 * Two rules this module exists to enforce:
 *
 * - A route segment that can render a blog 404, and every read that decides
 *   that 404, share the same tier. When the segment regenerates it re-reads
 *   data at least as fresh as itself; otherwise hourly regeneration just
 *   recycles a stale `null`/empty list and re-caches the 404.
 * - `unstable_cache()` without an explicit `revalidate` stores its entry for a
 *   year (`CACHE_ONE_YEAR_SECONDS` in Next.js), not for the route's
 *   `revalidate`. Every blog cache therefore states its tier explicitly.
 *
 * Invariant: a cache that asserts a URL exists must never outlive the caches
 * that decision is derived from, and no public blog cache may live longer than
 * 24 h. The 404 that poisoned the Azerbaijan post was a route segment cached
 * for 30 days (`revalidate = 2592000`) while the sitemaps advertising it
 * refreshed daily — a negative response only the next deploy could clear.
 *
 * Cost of the availability tier: those route segments regenerate hourly.
 * Regeneration is on-demand (per stale entry, not a crawl) and reads the same
 * indexed queries, so the added database load is small; in exchange a stale
 * 404 clears in an hour instead of a month.
 *
 * Database writes that skip admin/MCP (direct SQL seeding,
 * `packages/database/data-seeds/*.sql`) invalidate nothing; they self-heal
 * within the availability tier.
 */

/** Caches that decide whether a blog URL exists — i.e. may render a 404. */
export const BLOG_AVAILABILITY_REVALIDATE_SECONDS = 3600;

/** Blog content and listings, invalidated on demand by `invalidatePublicBlog()`. */
export const BLOG_CONTENT_REVALIDATE_SECONDS = 86400;

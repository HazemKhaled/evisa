import { revalidatePath, revalidateTag } from "next/cache";

/**
 * On-demand invalidation of the public site (`gtv`) from the admin worker
 * (`gtv-admin`).
 *
 * The two workers run separate Next builds, so `revalidatePath` called here
 * only reaches the public site's cache if both use the same tag cache. They do:
 * `apps/admin/wrangler.jsonc` and `apps/website/wrangler.jsonc` bind the same
 * `gtv-opennext-cache` D1 database as `NEXT_TAG_CACHE_D1`, and OpenNext keys tag
 * rows by build id, which is the constant `no-build-id` unless
 * `OPEN_NEXT_BUILD_ID` is set in the worker's environment.
 *
 * Tags are declared by the public site's `unstable_cache` calls in
 * `apps/website/src/lib/services/*`. Route paths are the public site's app
 * routes; passing one of the `[locale]` patterns with the `"page"` type
 * invalidates that route for every locale in a single call.
 */

/** Supported locales for the travel visa platform */
const LOCALES = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"] as const;

/** Present on every entry `apps/website/src/lib/services/blog-service.ts` caches. */
const PUBLIC_SITE_BLOG_TAGS = [
  "blog",
  "blog-tags",
  "blog-featured",
  "blog-destinations",
];

/** Locale-specific blog tags */
const PUBLIC_SITE_BLOG_LOCALE_TAGS = LOCALES.flatMap(locale => [
  `blog-${locale}`,
]);

/** Destination data is cached under both umbrellas. */
const PUBLIC_SITE_DESTINATION_TAGS = [
  "countries",
  "destinations",
  "continents",
];

/** Present on every entry `apps/website/src/lib/services/visa-service.ts` caches. */
const PUBLIC_SITE_VISA_TAGS = ["visas", "sitemap-visas"];

/** Sitemaps depend on blog, destination, and visa data. */
const PUBLIC_SITE_SITEMAP_TAGS = [
  "blog",
  "countries",
  "destinations",
  "visas",
  "continents",
];

const PUBLIC_SITE_BLOG_ROUTES = [
  "/[locale]",
  "/[locale]/blog",
  "/[locale]/blog/[slug]",
  "/[locale]/blog/t/[tag]",
  "/[locale]/d/[destination]/blog",
];

const PUBLIC_SITE_DESTINATION_ROUTES = [
  "/[locale]",
  "/[locale]/d",
  "/[locale]/d/[destination]",
  "/[locale]/d/[destination]/blog",
];

const PUBLIC_SITE_VISA_ROUTES = [
  "/[locale]",
  "/[locale]/d/[destination]",
  "/[locale]/d/[destination]/v/[visaType]",
  "/[locale]/d/sitemap.xml",
];

const PUBLIC_SITE_SITEMAP_ROUTES = [
  "/sitemap.xml",
  "/sitemap-index.xml",
  "/[locale]/blog/sitemap.xml",
  "/[locale]/d/sitemap.xml",
];

/**
 * `revalidateTag` requires a profile on Next 16. `{ expire: 0 }` is the form
 * OpenNext treats as immediate expiration; a named cache-life profile such as
 * `"max"` would instead write a future expiry that the public site's tag cache
 * reads as "not revalidated yet".
 *
 * For revalidatePath: use "page" type only for route patterns with dynamic segments
 * ([locale], [slug], [destination], [visaType]). For concrete URLs, omit the type.
 */
function invalidate(tags: readonly string[], routes: readonly string[]): void {
  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 });
  }
  for (const route of routes) {
    // Only use "page" type for route patterns with dynamic segments;
    // for concrete URLs, omit the type so OpenNext applies its default behavior.
    const isDynamicRoute =
      route.includes("[locale]") ||
      route.includes("[slug]") ||
      route.includes("[destination]") ||
      route.includes("[visaType]");
    revalidatePath(route, isDynamicRoute ? "page" : undefined);
  }
}

/**
 * Call after creating, updating or deleting a blog post.
 */
export function invalidatePublicBlog(): void {
  invalidate(
    [
      ...PUBLIC_SITE_BLOG_TAGS,
      ...PUBLIC_SITE_BLOG_LOCALE_TAGS,
      ...PUBLIC_SITE_SITEMAP_TAGS,
    ],
    [...PUBLIC_SITE_BLOG_ROUTES, ...PUBLIC_SITE_SITEMAP_ROUTES]
  );
}

/**
 * Call after creating, updating or deleting a country.
 */
export function invalidatePublicDestinations(): void {
  invalidate(
    [...PUBLIC_SITE_DESTINATION_TAGS, ...PUBLIC_SITE_SITEMAP_TAGS],
    [...PUBLIC_SITE_DESTINATION_ROUTES, ...PUBLIC_SITE_SITEMAP_ROUTES]
  );
}

/**
 * Call after creating, updating or deleting a visa type.
 */
export function invalidatePublicVisaTypes(): void {
  invalidate(
    [...PUBLIC_SITE_VISA_TAGS, ...PUBLIC_SITE_SITEMAP_TAGS],
    [...PUBLIC_SITE_VISA_ROUTES, ...PUBLIC_SITE_SITEMAP_ROUTES]
  );
}

/**
 * Purge the OpenNext incremental cache (R2) for a specific path on the public website.
 * This is needed because the incremental cache stores full page responses (including 404s)
 * separately from the tag cache. When a page is published, we need to purge any stale
 * 404 entry from the incremental cache so the next request gets fresh content.
 *
 * @param paths - Array of paths to purge (e.g., ["/en/blog/my-post", "/es/blog/mi-post"])
 * @param cacheTypes - Cache types to purge (default: ["cache"], the type
 *   `@opennextjs/cloudflare` writes page and `notFound` entries under)
 */
export interface CachePurgeResult {
  success: boolean;
  results: Record<string, Record<string, boolean>>;
  /**
   * What the website reported for the colo copy of each entry, keyed by path
   * and then by its Cache API URL. The website deletes the R2 object and the
   * copy in the colo that served the request; other colos keep their copy
   * until its own age runs out.
   */
  evicted?: Record<string, Record<string, boolean>>;
  /**
   * What the website reported for each tag it was asked to expire, keyed by
   * tag. Empty when the call sent no tags. A `false` here means the website
   * accepted the request but the tag did not expire, which is worth telling
   * the caller: the page will re-render from the previous data entries.
   */
  revalidatedTags?: Record<string, boolean>;
  /**
   * Set when the purge did not happen. The write itself succeeded, so the
   * caller still reports success; this is the part that says the public site
   * may keep serving the previous page until a later purge lands.
   */
  error?: string;
}

/**
 * A purge that fails once is retried before it is reported: the endpoint is a
 * single worker call, and the cost of a second attempt is far below the cost of
 * telling a caller its change is not visible when it could have been.
 */
const PURGE_ATTEMPTS = 2;

export async function purgePublicSiteIncrementalCache(
  paths: string[],
  cacheTypes: string[] = ["cache"],
  tags: string[] = []
): Promise<CachePurgeResult> {
  const websiteUrl = process.env.NEXT_PUBLIC_WEBSITE_URL;
  const purgeSecret = process.env.CACHE_PURGE_SECRET;

  if (!websiteUrl || !purgeSecret) {
    const error =
      "cache purge is not configured: missing NEXT_PUBLIC_WEBSITE_URL or CACHE_PURGE_SECRET";
    console.warn(error);
    return { success: false, results: {}, error };
  }

  let lastError = "cache purge failed";

  for (let attempt = 1; attempt <= PURGE_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(`${websiteUrl}/api/cache/purge`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${purgeSecret}`,
        },
        body: JSON.stringify({ paths, cacheTypes, tags }),
      });

      if (!response.ok) {
        const body = (await response
          .json()
          .catch(() => ({ error: "Unknown error" }))) as { error?: unknown };
        lastError =
          typeof body.error === "string"
            ? body.error
            : `cache purge returned ${response.status}`;
        console.warn(
          `Cache purge attempt ${attempt} of ${PURGE_ATTEMPTS} failed:`,
          lastError
        );
        continue;
      }

      const data = (await response.json()) as {
        results?: Record<string, Record<string, boolean>>;
        evicted?: Record<string, Record<string, boolean>>;
        revalidatedTags?: Record<string, boolean>;
      };
      return {
        success: true,
        results: data.results || {},
        evicted: data.evicted || {},
        revalidatedTags: data.revalidatedTags || {},
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      console.warn(
        `Cache purge attempt ${attempt} of ${PURGE_ATTEMPTS} failed:`,
        lastError
      );
    }
  }

  console.error("Cache purge failed:", lastError);
  return { success: false, results: {}, error: lastError };
}

/**
 * Purge the incremental cache for a specific blog post across all its published locales,
 * together with the list pages that show it, and expire the public site's blog tags.
 *
 * The tag expiry is the part that matters for the list pages: `revalidateTag` called in
 * this worker only writes tag rows under the admin build id, so the public site keeps
 * serving its previous list entries until their 24h window ends. Sending the tags to
 * `/api/cache/purge` makes the website worker expire them under its own build id.
 *
 * Call this after creating, updating, publishing or unpublishing a blog post.
 */
export async function purgeBlogPostIncrementalCache(
  slug: string,
  locales: readonly string[] = LOCALES
): Promise<CachePurgeResult> {
  const paths = locales.flatMap(locale => [
    `/${locale}/blog/${slug}`,
    `/${locale}/blog`,
    `/${locale}`,
  ]);
  const tags = [...PUBLIC_SITE_BLOG_TAGS, ...PUBLIC_SITE_BLOG_LOCALE_TAGS];
  return purgePublicSiteIncrementalCache(paths, ["cache"], tags);
}

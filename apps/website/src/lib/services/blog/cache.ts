/**
 * The cached blog readers.
 *
 * Every function here wraps its loader in `cached(...)`: same key, same tags,
 * same revalidate, same catch, moved unchanged from `blog-service.ts`.
 */

import {
  and,
  blogPosts,
  blogPostsI18n,
  blogPostTags,
  blogTags,
  blogTagsI18n,
  count,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  isNull,
  like,
  sql,
} from "@repo/database";

import { languages } from "@/app/i18n/settings";
import { cached } from "@/lib/cache/cached";
import { cacheEntry } from "@/lib/cache/keys";
import { MIN_INDEXABLE_TAG_POSTS } from "@/lib/seo-metadata";

import type { BlogPostData, BlogTagRef } from "../../types/blog";
import { convertDbToBlogPostData, mergeRelatedPosts } from "./mappers";
import {
  chunkRelatedPostFilters,
  getTagsForPostIds,
  selectRelatedPosts,
} from "./queries";

/**
 * Get recent blog post slugs limited to N posts per language for SSG prerendering
 * This prevents build time explosion by only prerendering recent posts
 * Used for generateStaticParams to limit static page generation
 * Cached for 24 hours to prevent repeated database queries during builds
 */
export async function getAllBlogPostSlugsLimited(
  postsPerLanguage = 10
): Promise<{ locale: string; slug: string }[]> {
  const cachedFn = cached(
    async (): Promise<{ locale: string; slug: string }[]> => {
      try {
        const db = getDb();

        // Fetch recent N posts for each supported locale
        const allResults: { locale: string; slug: string }[] = [];

        for (const locale of languages) {
          const results = await db
            .select({
              locale: blogPostsI18n.locale,
              slug: blogPosts.slug,
            })
            .from(blogPosts)
            .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
            .where(
              and(
                eq(blogPostsI18n.locale, locale),
                eq(blogPosts.isPublished, true),
                isNull(blogPosts.deletedAt)
              )
            )
            .orderBy(desc(blogPosts.publishedAt))
            .limit(postsPerLanguage);

          allResults.push(...results);
        }

        return allResults;
      } catch (error) {
        console.error("Error fetching limited blog post slugs:", error);
        throw error;
      }
    },
    ...cacheEntry.blogPostSlugsLimited(postsPerLanguage.toString())
  );

  return cachedFn();
}

/**
 * Get all blog posts for a specific locale with optional limit
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getAllBlogPosts(
  locale: string,
  limit?: number
): Promise<BlogPostData[]> {
  const cachedFn = cached(
    async (): Promise<BlogPostData[]> => {
      try {
        const db = getDb();
        const query = db
          .select({
            post: blogPosts,
            i18n: blogPostsI18n,
          })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(
            and(
              eq(blogPostsI18n.locale, locale),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt)
            )
          )
          .orderBy(desc(blogPosts.publishedAt));

        const results = limit ? await query.limit(limit) : await query;

        const postIds = results.map(r => r.post.id);
        const tagsMap = await getTagsForPostIds(db, postIds, locale);
        return results.map(result =>
          convertDbToBlogPostData(
            result.post,
            result.i18n,
            tagsMap.get(result.post.id) ?? []
          )
        );
      } catch (error) {
        console.error("Error fetching all blog posts:", error);
        throw error;
      }
    },
    ...cacheEntry.allBlogPosts(locale, limit?.toString() || "all")
  );

  return cachedFn();
}

/**
 * Get blog posts filtered by destination
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getBlogPostsByDestination(
  destination: string,
  locale: string,
  limit?: number
): Promise<BlogPostData[]> {
  const cachedFn = cached(
    async (): Promise<BlogPostData[]> => {
      try {
        const db = getDb();
        const query = db
          .select({
            post: blogPosts,
            i18n: blogPostsI18n,
          })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(
            and(
              eq(blogPostsI18n.locale, locale),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt),
              like(blogPosts.destinations, `%${destination}%`)
            )
          )
          .orderBy(desc(blogPosts.publishedAt));

        const results = limit ? await query.limit(limit) : await query;

        const postIds = results.map(r => r.post.id);
        const tagsMap = await getTagsForPostIds(db, postIds, locale);
        return results.map(result =>
          convertDbToBlogPostData(
            result.post,
            result.i18n,
            tagsMap.get(result.post.id) ?? []
          )
        );
      } catch (error) {
        console.error("Error fetching blog posts by destination:", error);
        throw error;
      }
    },
    ...cacheEntry.blogPostsByDestination(
      destination,
      locale,
      limit?.toString() || "unlimited"
    )
  );

  return cachedFn();
}

/**
 * Get blog posts filtered by tag
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getBlogPostsByTag(
  tag: string,
  locale: string,
  limit?: number
): Promise<BlogPostData[]> {
  const cachedFn = cached(
    async (): Promise<BlogPostData[]> => {
      try {
        const db = getDb();
        const query = db
          .select({
            post: blogPosts,
            i18n: blogPostsI18n,
          })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .innerJoin(blogPostTags, eq(blogPosts.id, blogPostTags.postId))
          .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
          .where(
            and(
              eq(blogPostsI18n.locale, locale),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt),
              eq(blogTags.slug, tag)
            )
          )
          .orderBy(desc(blogPosts.publishedAt));

        const results = limit ? await query.limit(limit) : await query;

        const postIds = results.map(r => r.post.id);
        const tagsMap = await getTagsForPostIds(db, postIds, locale);
        return results.map(result =>
          convertDbToBlogPostData(
            result.post,
            result.i18n,
            tagsMap.get(result.post.id) ?? []
          )
        );
      } catch (error) {
        console.error("Error fetching blog posts by tag:", error);
        throw error;
      }
    },
    ...cacheEntry.blogPostsByTag(tag, locale, limit?.toString() || "unlimited")
  );

  return cachedFn();
}

/**
 * Get related blog posts based on destinations AND tags from a specific post (optimized for blog detail pages)
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getRelatedBlogPostsOptimized(
  currentPostSlug: string,
  destinations: string[],
  tags: string[],
  locale: string,
  limit = 3
): Promise<BlogPostData[]> {
  const cachedFn = cached(
    async (): Promise<BlogPostData[]> => {
      try {
        const db = getDb();

        // If no destinations or tags, fall back to recent posts
        if (
          (!destinations || destinations.length === 0) &&
          (!tags || tags.length === 0)
        ) {
          const results = await db
            .select({
              post: blogPosts,
              i18n: blogPostsI18n,
            })
            .from(blogPosts)
            .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
            .where(
              and(
                eq(blogPostsI18n.locale, locale),
                eq(blogPosts.isPublished, true),
                isNull(blogPosts.deletedAt),
                sql`${blogPosts.slug} != ${currentPostSlug}`
              )
            )
            .orderBy(desc(blogPosts.publishedAt))
            .limit(limit);

          const postIds = results.map(r => r.post.id);
          const tagsMap = await getTagsForPostIds(db, postIds, locale);
          return results.map(result =>
            convertDbToBlogPostData(
              result.post,
              result.i18n,
              tagsMap.get(result.post.id) ?? []
            )
          );
        }

        const groups = chunkRelatedPostFilters(destinations ?? [], tags ?? []);
        const groupedResults = await Promise.all(
          groups.map(group =>
            selectRelatedPosts(
              db,
              locale,
              currentPostSlug,
              group.destinations,
              group.tags,
              limit
            )
          )
        );
        const results = mergeRelatedPosts(groupedResults, limit);

        const postIds = results.map(r => r.post.id);
        const tagsMap = await getTagsForPostIds(db, postIds, locale);
        return results.map(result =>
          convertDbToBlogPostData(
            result.post,
            result.i18n,
            tagsMap.get(result.post.id) ?? []
          )
        );
      } catch (error) {
        console.error("Error fetching optimized related blog posts:", error);
        throw error;
      }
    },
    ...cacheEntry.relatedBlogPostsOptimized(
      currentPostSlug,
      locale,
      destinations.join(","),
      tags.join(","),
      limit?.toString() || "3"
    )
  );

  return cachedFn();
}

/**
 * Get related blog posts for destination page integration
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getRelatedBlogPosts(
  destination: string,
  locale: string,
  limit = 3
): Promise<BlogPostData[]> {
  const cachedFn = cached(
    async (): Promise<BlogPostData[]> => {
      try {
        const db = getDb();
        // First try destination-specific posts
        let results = await db
          .select({
            post: blogPosts,
            i18n: blogPostsI18n,
          })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(
            and(
              eq(blogPostsI18n.locale, locale),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt),
              like(blogPosts.destinations, `%${destination}%`)
            )
          )
          .orderBy(desc(blogPosts.publishedAt))
          .limit(limit);

        // If no destination-specific posts, get general travel posts
        if (results.length === 0) {
          results = await db
            .select({
              post: blogPosts,
              i18n: blogPostsI18n,
            })
            .from(blogPosts)
            .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
            .innerJoin(blogPostTags, eq(blogPosts.id, blogPostTags.postId))
            .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
            .where(
              and(
                eq(blogPostsI18n.locale, locale),
                eq(blogPosts.isPublished, true),
                isNull(blogPosts.deletedAt),
                inArray(blogTags.slug, ["travel", "visa", "guide", "tips"])
              )
            )
            .orderBy(desc(blogPosts.publishedAt))
            .limit(limit);
        }

        const postIds = results.map(r => r.post.id);
        const tagsMap = await getTagsForPostIds(db, postIds, locale);
        return results.map(result =>
          convertDbToBlogPostData(
            result.post,
            result.i18n,
            tagsMap.get(result.post.id) ?? []
          )
        );
      } catch (error) {
        console.error("Error fetching related blog posts:", error);
        throw error;
      }
    },
    ...cacheEntry.relatedBlogPosts(
      destination,
      locale,
      limit?.toString() || "3"
    )
  );

  return cachedFn();
}

/**
 * Get a single blog post by slug
 *
 * NOTE: This function does NOT cache null results. When a slug doesn't exist,
 * it returns null immediately without caching, ensuring 404 responses are
 * not cached for long periods. This allows newly published posts with new
 * slugs to appear immediately without waiting for cache expiration.
 *
 * For found posts: cached for 30 days (2592000 seconds) with ISR revalidation tag.
 */
export async function getBlogPostBySlug(
  slug: string,
  locale: string
): Promise<BlogPostData | null> {
  try {
    const db = getDb();
    const results = await db
      .select({
        post: blogPosts,
        i18n: blogPostsI18n,
      })
      .from(blogPosts)
      .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
      .where(
        and(
          eq(blogPosts.slug, slug),
          eq(blogPostsI18n.locale, locale),
          eq(blogPosts.isPublished, true),
          isNull(blogPosts.deletedAt)
        )
      )
      .limit(1);

    if (results.length === 0) {
      // Don't cache null results - this prevents 404 poisoning
      return null;
    }

    const result = results[0];

    // Get tags for the post
    const postTags = await getDb()
      .select({
        tagSlug: blogTags.slug,
        tagName: blogTags.name,
        localizedTagName: blogTagsI18n.name,
      })
      .from(blogPostTags)
      .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
      .leftJoin(
        blogTagsI18n,
        and(
          eq(blogTagsI18n.tagId, blogTags.id),
          eq(blogTagsI18n.locale, locale)
        )
      )
      .where(eq(blogPostTags.postId, result.post.id));

    const tags: BlogTagRef[] = postTags.map(
      (tag: {
        tagSlug: string;
        tagName: string | null;
        localizedTagName: string | null;
      }) => ({
        slug: tag.tagSlug,
        name: tag.localizedTagName ?? tag.tagName,
      })
    );

    // Cache the found result
    const cachedFn = cached(
      async () => convertDbToBlogPostData(result.post, result.i18n, tags),
      ...cacheEntry.blogPostBySlug(slug, locale)
    );

    return cachedFn();
  } catch (error) {
    console.error("Error fetching blog post by slug:", error);
    throw error;
  }
}

/**
 * Get all unique tags from all blog posts for a locale
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
/**
 * Human name for a tag slug, or null when no row carries that slug.
 *
 * The slug is a URL key ("indian-passport"), not something to show a reader, so
 * titles and headings resolve the stored name instead.
 */
export async function getTagDisplayName(
  slug: string,
  locale: string
): Promise<string | null> {
  const cachedFn = cached(
    async (): Promise<string | null> => {
      try {
        const [row] = await getDb()
          .select({ name: blogTags.name, localizedName: blogTagsI18n.name })
          .from(blogTags)
          .leftJoin(
            blogTagsI18n,
            and(
              eq(blogTagsI18n.tagId, blogTags.id),
              eq(blogTagsI18n.locale, locale)
            )
          )
          .where(eq(blogTags.slug, slug))
          .limit(1);

        return row?.localizedName ?? row?.name ?? null;
      } catch (error) {
        console.error("Error fetching tag name:", error);
        throw error;
      }
    },
    ...cacheEntry.tagName(slug, locale)
  );

  return cachedFn();
}

export async function getAllTagsForLocale(locale: string): Promise<string[]> {
  const cachedFn = cached(
    async (): Promise<string[]> => {
      try {
        const results = await getDb()
          .selectDistinct({ tagSlug: blogTags.slug })
          .from(blogTags)
          .innerJoin(blogPostTags, eq(blogTags.id, blogPostTags.tagId))
          .innerJoin(blogPosts, eq(blogPostTags.postId, blogPosts.id))
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(
            and(
              eq(blogPostsI18n.locale, locale),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt)
            )
          )
          .orderBy(blogTags.slug);

        return results.map((result: { tagSlug: string }) => result.tagSlug);
      } catch (error) {
        console.error("Error fetching tags for locale:", error);
        throw error;
      }
    },
    ...cacheEntry.allTagsForLocale(locale)
  );

  return cachedFn();
}

/**
 * Get tag slugs that reach the indexability threshold for a locale.
 * Uses the same post conditions as getBlogPostsByTag, which drives the
 * tag page's noindex decision, so chips and archives never disagree.
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getIndexableTagsForLocale(
  locale: string
): Promise<string[]> {
  const cachedFn = cached(
    async (): Promise<string[]> => {
      try {
        const results = await getDb()
          .select({
            tagSlug: blogTags.slug,
            postCount: count(blogPostTags.postId),
          })
          .from(blogTags)
          .innerJoin(blogPostTags, eq(blogTags.id, blogPostTags.tagId))
          .innerJoin(blogPosts, eq(blogPostTags.postId, blogPosts.id))
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(
            and(
              eq(blogPostsI18n.locale, locale),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt)
            )
          )
          .groupBy(blogTags.slug)
          .having(gte(count(blogPostTags.postId), MIN_INDEXABLE_TAG_POSTS));

        return results.map((result: { tagSlug: string }) => result.tagSlug);
      } catch (error) {
        console.error("Error fetching indexable tags for locale:", error);
        throw error;
      }
    },
    ...cacheEntry.indexableTagsForLocale(locale)
  );

  return cachedFn();
}

/**
 * Get all unique destinations from all blog posts for a locale
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getAllDestinationsForLocale(
  locale: string
): Promise<string[]> {
  const cachedFn = cached(
    async (): Promise<string[]> => {
      try {
        const results = await getDb()
          .selectDistinct({ destinations: blogPosts.destinations })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(
            and(
              eq(blogPostsI18n.locale, locale),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt)
            )
          );

        // Parse comma-separated destinations and flatten
        const allDestinations = results
          .filter(
            (result: { destinations: string | null }) => result.destinations
          )
          .flatMap((result: { destinations: string | null }) =>
            result.destinations ? result.destinations.split(",") : []
          )
          .map((dest: string) => dest.trim())
          .filter((dest: string) => dest.length > 0);

        const uniqueDestinations = [...new Set(allDestinations)];
        return uniqueDestinations.sort();
      } catch (error) {
        console.error("Error fetching destinations for locale:", error);
        throw error;
      }
    },
    ...cacheEntry.allDestinationsForLocale(locale)
  );

  return cachedFn();
}

/**
 * Get featured blog posts (posts marked with featured tag or most popular)
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getFeaturedBlogPosts(
  locale: string,
  limit = 5
): Promise<BlogPostData[]> {
  const cachedFn = cached(
    async (): Promise<BlogPostData[]> => {
      try {
        const db = getDb();
        // First try to get posts with 'featured' tag
        let results = await db
          .select({
            post: blogPosts,
            i18n: blogPostsI18n,
          })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .innerJoin(blogPostTags, eq(blogPosts.id, blogPostTags.postId))
          .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
          .where(
            and(
              eq(blogPostsI18n.locale, locale),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt),
              eq(blogTags.slug, "featured")
            )
          )
          .orderBy(desc(blogPosts.publishedAt))
          .limit(limit);

        // If no featured posts, get most recent posts
        if (results.length === 0) {
          results = await db
            .select({
              post: blogPosts,
              i18n: blogPostsI18n,
            })
            .from(blogPosts)
            .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
            .where(
              and(
                eq(blogPostsI18n.locale, locale),
                eq(blogPosts.isPublished, true),
                isNull(blogPosts.deletedAt)
              )
            )
            .orderBy(desc(blogPosts.publishedAt))
            .limit(limit);
        }

        const postIds = results.map(r => r.post.id);
        const tagsMap = await getTagsForPostIds(db, postIds, locale);
        return results.map(result =>
          convertDbToBlogPostData(
            result.post,
            result.i18n,
            tagsMap.get(result.post.id) ?? []
          )
        );
      } catch (error) {
        console.error("Error fetching featured blog posts:", error);
        throw error;
      }
    },
    ...cacheEntry.featuredBlogPosts(locale)
  );

  return cachedFn();
}

/**
 * Locales that have a published translation for the given blog slug.
 * Used for page hreflang so alternates match sitemap availability.
 */
export async function getPublishedLocalesForBlogSlug(
  slug: string
): Promise<string[]> {
  const cachedFn = cached(
    async (): Promise<string[]> => {
      try {
        const db = getDb();
        const results = await db
          .select({ locale: blogPostsI18n.locale })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(
            and(
              eq(blogPosts.slug, slug),
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt)
            )
          );

        return results.map(row => row.locale);
      } catch (error) {
        console.error("Error fetching locales for blog slug:", error);
        throw error;
      }
    },
    ...cacheEntry.blogPostLocalesBySlug(slug)
  );

  return cachedFn();
}

/**
 * Locales that have ≥1 published post tagged with the destination code.
 * Used for destination-blog page hreflang (aligned with sitemap).
 */
export async function getLocalesWithDestinationBlogPosts(
  destination: string
): Promise<string[]> {
  const cachedFn = cached(
    async (): Promise<string[]> => {
      try {
        const db = getDb();
        const results = await db
          .selectDistinct({ locale: blogPostsI18n.locale })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(
            and(
              eq(blogPosts.isPublished, true),
              isNull(blogPosts.deletedAt),
              like(blogPosts.destinations, `%${destination}%`)
            )
          );

        return results.map(row => row.locale);
      } catch (error) {
        console.error(
          "Error fetching locales for destination blog posts:",
          error
        );
        throw error;
      }
    },
    ...cacheEntry.destinationBlogLocales(destination)
  );

  return cachedFn();
}

/**
 * Get all unique blog tags across all locales for tag page generation
 * Cached for 24 hours to prevent repeated database queries
 * Used by generateStaticParams for tag pages
 */
export async function getAllUniqueTagsAcrossLocales(): Promise<string[]> {
  const cachedFn = cached(
    async (): Promise<string[]> => {
      try {
        const results = await getDb()
          .selectDistinct({ tagSlug: blogTags.slug })
          .from(blogTags)
          .orderBy(blogTags.slug);

        return results.map((result: { tagSlug: string }) => result.tagSlug);
      } catch (error) {
        console.error("Error fetching all unique tags:", error);
        throw error;
      }
    },
    ...cacheEntry.allUniqueTagsAcrossLocales()
  );

  return cachedFn();
}

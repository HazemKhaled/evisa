/**
 * Blog Service Layer
 *
 * Database-Driven Blog Service using Drizzle ORM.
 * Provides blog post data fetching, filtering, and processing for the travel blog system.
 * Replaces MDX-based blog service with database queries using Drizzle ORM.
 */

import {
  and,
  blogPosts,
  blogPostsI18n,
  blogPostTags,
  blogTags,
  blogTagsI18n,
  chunkForD1,
  count,
  D1_SAFE_IN_CHUNK_SIZE,
  desc,
  eq,
  getDb,
  gte,
  inArray,
  isNull,
  like,
  or,
  selectInChunks,
  sql,
} from "@repo/database";
import { unstable_cache } from "next/cache";

import { languages } from "@/app/i18n/settings";
import { MIN_INDEXABLE_TAG_POSTS } from "@/lib/seo-metadata";

import type {
  BlogFilterOptions,
  BlogPostData,
  BlogTagRef,
  PaginatedBlogResponse,
} from "../types/blog";

/**
 * Convert database result to BlogPostData interface
 */
function convertDbToBlogPostData(
  post: unknown,
  i18nContent: unknown,
  tags: BlogTagRef[] = []
): BlogPostData {
  const postRecord = post as Record<string, unknown>;
  const i18nRecord = i18nContent as Record<string, unknown>;

  // The card and article footer print the stored name; the slug stays the URL
  // key only. A tag with no name is left out so renderers can humanize it.
  const tagLabels: Record<string, string> = {};
  for (const tag of tags) {
    const name = tag.name?.trim();
    if (name) {
      tagLabels[tag.slug] = name;
    }
  }

  // Create new flat structure
  const blogPost: BlogPostData = {
    id: postRecord.id ? Number(postRecord.id) : undefined,
    slug: String(postRecord.slug),
    title: String(i18nRecord.title),
    description: String(i18nRecord.description),
    content: String(i18nRecord.content),
    author: String(postRecord.author),
    publishedAt: new Date(
      postRecord.publishedAt as string | Date
    ).toISOString(),
    lastUpdated: postRecord.updatedAt
      ? new Date(postRecord.updatedAt as string | Date).toISOString()
      : undefined,
    image: postRecord.image ? String(postRecord.image) : "",
    destinations: postRecord.destinations
      ? String(postRecord.destinations).split(",")
      : [],
    passports: postRecord.passports
      ? String(postRecord.passports).split(",")
      : undefined,
    tags: tags.map(tag => tag.slug),
    tagLabels,
    related_visas: postRecord.passports
      ? String(postRecord.passports).split(",")
      : [],
    isPublished: postRecord.isPublished
      ? Boolean(postRecord.isPublished)
      : true,
  };

  return blogPost;
}

/**
 * Batch-fetch tags for a list of post IDs — resolves N+1 queries to 1
 */
async function getTagsForPostIds(
  db: ReturnType<typeof getDb>,
  postIds: number[],
  locale: string
): Promise<Map<number, BlogTagRef[]>> {
  if (postIds.length === 0) return new Map();
  const rows = await selectInChunks(postIds, chunk =>
    db
      .select({
        postId: blogPostTags.postId,
        tagSlug: blogTags.slug,
        tagName: blogTags.name,
        localizedTagName: blogTagsI18n.name,
      })
      .from(blogPostTags)
      .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
      // The stored name is the English one; a locale row, when it exists,
      // is what the reader should see.
      .leftJoin(
        blogTagsI18n,
        and(
          eq(blogTagsI18n.tagId, blogTags.id),
          eq(blogTagsI18n.locale, locale)
        )
      )
      .where(inArray(blogPostTags.postId, chunk))
  );
  const map = new Map<number, BlogTagRef[]>();
  for (const row of rows) {
    const existing = map.get(row.postId) ?? [];
    existing.push({
      slug: row.tagSlug,
      name: row.localizedTagName ?? row.tagName,
    });
    map.set(row.postId, existing);
  }
  return map;
}

/**
 * Get all blog post slugs across all locales for generateStaticParams
 */
export async function getAllBlogPostSlugs(): Promise<
  { locale: string; slug: string }[]
> {
  try {
    const db = getDb();
    const results = await db
      .select({
        locale: blogPostsI18n.locale,
        slug: blogPosts.slug,
      })
      .from(blogPosts)
      .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
      .where(and(eq(blogPosts.isPublished, true), isNull(blogPosts.deletedAt)));

    return results;
  } catch (error) {
    console.error("Error fetching blog post slugs:", error);
    throw error;
  }
}

/**
 * Get recent blog post slugs limited to N posts per language for SSG prerendering
 * This prevents build time explosion by only prerendering recent posts
 * Used for generateStaticParams to limit static page generation
 * Cached for 24 hours to prevent repeated database queries during builds
 */
export async function getAllBlogPostSlugsLimited(
  postsPerLanguage = 10
): Promise<{ locale: string; slug: string }[]> {
  const cachedFn = unstable_cache(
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
    ["blog-post-slugs-limited", postsPerLanguage.toString()],
    { tags: ["blog", "blog-slugs"], revalidate: 86400 }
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
  const cachedFn = unstable_cache(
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
    ["all-blog-posts", locale, limit?.toString() || "all"],
    { tags: ["blog", `blog-${locale}`], revalidate: 86400 }
  );

  return cachedFn();
}

/**
 * Get blog posts with advanced filtering and pagination
 */
export async function getBlogPosts(
  options: BlogFilterOptions
): Promise<PaginatedBlogResponse> {
  try {
    const db = getDb();
    const {
      locale,
      limit = 10,
      offset = 0,
      tag,
      destination,
      author,
    } = options;

    const whereConditions = [
      eq(blogPostsI18n.locale, locale),
      eq(blogPosts.isPublished, true),
      isNull(blogPosts.deletedAt),
    ];

    // Add destination filter
    if (destination) {
      whereConditions.push(like(blogPosts.destinations, `%${destination}%`));
    }

    // Add author filter
    if (author) {
      whereConditions.push(like(blogPosts.author, `%${author}%`));
    }

    // Handle tag filtering separately since it requires a join
    let results;
    if (tag) {
      const tagQuery = db
        .select({
          post: blogPosts,
          i18n: blogPostsI18n,
        })
        .from(blogPosts)
        .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
        .innerJoin(blogPostTags, eq(blogPosts.id, blogPostTags.postId))
        .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
        .where(and(...whereConditions, eq(blogTags.slug, tag)));
      results = await tagQuery
        .orderBy(desc(blogPosts.publishedAt))
        .limit(limit || 50)
        .offset(offset || 0);
    } else {
      const baseQuery = db
        .select({
          post: blogPosts,
          i18n: blogPostsI18n,
        })
        .from(blogPosts)
        .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
        .where(and(...whereConditions));
      results = await baseQuery
        .orderBy(desc(blogPosts.publishedAt))
        .limit(limit || 50)
        .offset(offset || 0);
    }

    // Get total count
    const totalQuery = tag
      ? db
          .select({ count: count() })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .innerJoin(blogPostTags, eq(blogPosts.id, blogPostTags.postId))
          .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
          .where(and(...whereConditions, eq(blogTags.slug, tag)))
      : db
          .select({ count: count() })
          .from(blogPosts)
          .innerJoin(blogPostsI18n, eq(blogPosts.id, blogPostsI18n.postId))
          .where(and(...whereConditions));

    const postIds = results.map(r => r.post.id);
    const [totalResults, tagsMap] = await Promise.all([
      totalQuery,
      getTagsForPostIds(db, postIds, locale),
    ]);

    const total = totalResults[0].count;
    const totalPages = Math.ceil(total / limit);
    const currentPage = Math.floor(offset / limit) + 1;
    const hasMore = offset + limit < total;

    const blogPostsWithTags = results.map(result =>
      convertDbToBlogPostData(
        result.post,
        result.i18n,
        tagsMap.get(result.post.id) ?? []
      )
    );

    return {
      posts: blogPostsWithTags,
      total,
      hasMore,
      currentPage,
      totalPages,
    };
  } catch (error) {
    console.error("Error fetching blog posts with filters:", error);
    throw error;
  }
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
  const cachedFn = unstable_cache(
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
    [
      "blog-posts-by-destination",
      destination,
      locale,
      limit?.toString() || "unlimited",
    ],
    { tags: ["blog", "blog-by-destination", `blog-${locale}`] }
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
  const cachedFn = unstable_cache(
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
    ["blog-posts-by-tag", tag, locale, limit?.toString() || "unlimited"],
    { tags: ["blog", "blog-by-tag", `blog-${locale}`] }
  );

  return cachedFn();
}

interface RelatedPostRow {
  post: {
    id: number;
    slug: string;
    publishedAt: Date | string | number;
  };
  i18n: unknown;
}

/**
 * Locale, published flag, and slug exclusion are bound alongside every
 * destination LIKE / tag IN value. Keep each group inside the safe IN budget.
 */
function chunkRelatedPostFilters(
  destinations: string[],
  tags: string[]
): { destinations: string[]; tags: string[] }[] {
  if (destinations.length + tags.length <= D1_SAFE_IN_CHUNK_SIZE) {
    return [{ destinations, tags }];
  }

  return [
    ...chunkForD1(destinations).map(destinationChunk => ({
      destinations: destinationChunk,
      tags: [] as string[],
    })),
    ...chunkForD1(tags).map(tagChunk => ({
      destinations: [] as string[],
      tags: tagChunk,
    })),
  ];
}

function publishedAtTime(value: Date | string | number): number {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Union chunked OR-matches and keep the same top `limit` rows a single
 * `ORDER BY published_at DESC LIMIT` query would return.
 */
function mergeRelatedPosts(
  groups: RelatedPostRow[][],
  limit: number
): RelatedPostRow[] {
  if (groups.length <= 1) {
    return groups[0] ?? [];
  }

  const bySlug = new Map<string, RelatedPostRow>();
  for (const row of groups.flat()) {
    const existing = bySlug.get(row.post.slug);
    if (
      !existing ||
      publishedAtTime(row.post.publishedAt) >
        publishedAtTime(existing.post.publishedAt)
    ) {
      bySlug.set(row.post.slug, row);
    }
  }

  return [...bySlug.values()]
    .sort(
      (left, right) =>
        publishedAtTime(right.post.publishedAt) -
        publishedAtTime(left.post.publishedAt)
    )
    .slice(0, limit);
}

async function selectRelatedPosts(
  db: ReturnType<typeof getDb>,
  locale: string,
  currentPostSlug: string,
  destinations: string[],
  tags: string[],
  limit: number
): Promise<RelatedPostRow[]> {
  const destinationConditions = destinations.map(
    destination =>
      sql`${blogPosts.destinations} LIKE ${"%" + destination + "%"}`
  );
  const tagConditions =
    tags.length > 0
      ? [
          sql`EXISTS (
          SELECT 1 FROM ${blogPostTags}
          INNER JOIN ${blogTags} ON ${blogPostTags.tagId} = ${blogTags.id}
          WHERE ${blogPostTags.postId} = ${blogPosts.id}
          AND ${blogTags.slug} IN (${sql.join(
            tags.map(tag => sql`${tag}`),
            sql`, `
          )})
        )`,
        ]
      : [];
  const matchingConditions = [...destinationConditions, ...tagConditions];
  if (matchingConditions.length === 0) {
    return [];
  }

  return db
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
        sql`${blogPosts.slug} != ${currentPostSlug}`,
        or(...matchingConditions)
      )
    )
    .orderBy(desc(blogPosts.publishedAt))
    .limit(limit);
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
  const cachedFn = unstable_cache(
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
    [
      "related-blog-posts-optimized",
      currentPostSlug,
      locale,
      destinations.join(","),
      tags.join(","),
      limit?.toString() || "3",
    ],
    { tags: ["blog", "blog-related", `blog-${locale}`] }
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
  const cachedFn = unstable_cache(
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
    ["related-blog-posts", destination, locale, limit?.toString() || "3"],
    { tags: ["blog", "blog-related", `blog-${locale}`] }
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
    const cachedFn = unstable_cache(
      async () => convertDbToBlogPostData(result.post, result.i18n, tags),
      ["blog-post-by-slug", slug, locale],
      { tags: ["blog", `blog-${locale}`, `blog-${slug}`], revalidate: 2592000 }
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
  const cachedFn = unstable_cache(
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
    ["tag-name", slug, locale],
    { tags: ["blog", "blog-tags", `blog-${locale}`], revalidate: 86400 }
  );

  return cachedFn();
}

export async function getAllTagsForLocale(locale: string): Promise<string[]> {
  const cachedFn = unstable_cache(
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
    ["all-tags-for-locale", locale],
    { tags: ["blog", "blog-tags", `blog-${locale}`], revalidate: 86400 }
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
  const cachedFn = unstable_cache(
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
    ["indexable-tags-for-locale", locale],
    { tags: ["blog", "blog-tags", `blog-${locale}`], revalidate: 86400 }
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
  const cachedFn = unstable_cache(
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
    ["all-destinations-for-locale", locale],
    { tags: ["blog", "blog-destinations", `blog-${locale}`] }
  );

  return cachedFn();
}

/**
 * Search blog posts by text content (title, description, content)
 */
export async function searchBlogPosts(
  query: string,
  locale: string,
  limit?: number
): Promise<BlogPostData[]> {
  try {
    if (!query || query.trim().length === 0) {
      return [];
    }

    const db = getDb();
    const searchTerm = `%${query.toLowerCase().trim()}%`;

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
          sql`(
            LOWER(${blogPostsI18n.title}) LIKE ${searchTerm} OR
            LOWER(${blogPostsI18n.description}) LIKE ${searchTerm} OR
            LOWER(${blogPostsI18n.content}) LIKE ${searchTerm} OR
            LOWER(${blogPosts.author}) LIKE ${searchTerm}
          )`
        )
      )
      .orderBy(
        // Prioritize title matches first
        sql`CASE
          WHEN LOWER(${blogPostsI18n.title}) LIKE ${searchTerm} THEN 1
          WHEN LOWER(${blogPostsI18n.description}) LIKE ${searchTerm} THEN 2
          ELSE 3
        END`,
        desc(blogPosts.publishedAt)
      )
      .limit(limit || 50);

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
    console.error("Error searching blog posts:", error);
    throw error;
  }
}

/**
 * Get featured blog posts (posts marked with featured tag or most popular)
 * Cached for 24 hours (86400 seconds) with ISR revalidation tag
 */
export async function getFeaturedBlogPosts(
  locale: string,
  limit = 5
): Promise<BlogPostData[]> {
  const cachedFn = unstable_cache(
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
    ["featured-blog-posts", locale],
    { tags: ["blog", "blog-featured", `blog-${locale}`], revalidate: 86400 }
  );

  return cachedFn();
}

/**
 * Get a single blog post by slug and locale (alias for getBlogPostBySlug)
 */
export async function getBlogPost(
  slug: string,
  locale: string
): Promise<BlogPostData | null> {
  return getBlogPostBySlug(slug, locale);
}

/**
 * Locales that have a published translation for the given blog slug.
 * Used for page hreflang so alternates match sitemap availability.
 */
export async function getPublishedLocalesForBlogSlug(
  slug: string
): Promise<string[]> {
  const cachedFn = unstable_cache(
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
    ["blog-post-locales-by-slug", slug],
    { tags: ["blog", `blog-${slug}`], revalidate: 2592000 }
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
  const cachedFn = unstable_cache(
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
    ["destination-blog-locales", destination],
    { tags: ["blog", "blog-by-destination"], revalidate: 86400 }
  );

  return cachedFn();
}

/**
 * Get all blog posts for a specific locale (alias for getAllBlogPosts)
 */
export async function getBlogPostsForLocale(
  locale: string
): Promise<BlogPostData[]> {
  return getAllBlogPosts(locale);
}

/**
 * Get all unique blog tags across all locales for tag page generation
 * Cached for 24 hours to prevent repeated database queries
 * Used by generateStaticParams for tag pages
 */
export async function getAllUniqueTagsAcrossLocales(): Promise<string[]> {
  const cachedFn = unstable_cache(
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
    ["all-unique-tags-across-locales"],
    { tags: ["blog", "blog-tags-all-locales"], revalidate: 86400 }
  );

  return cachedFn();
}

/**
 * Get blog posts for a specific locale (alias for getBlogPostsForLocale for sitemap compatibility)
 */
export async function getBlogDataForLocale(
  locale: string
): Promise<BlogPostData[]> {
  return getBlogPostsForLocale(locale);
}

/**
 * Get blog posts for a specific locale with pagination
 */
export async function getBlogPostsForLocalePaginated(
  locale: string,
  limit: number,
  offset: number
): Promise<PaginatedBlogResponse> {
  return getBlogPosts({
    locale,
    limit,
    offset,
  });
}

/**
 * Get blog posts filtered by tag with pagination
 */
export async function getBlogPostsByTagPaginated(
  tag: string,
  locale: string,
  limit: number,
  offset: number
): Promise<PaginatedBlogResponse> {
  return getBlogPosts({
    locale,
    limit,
    offset,
    tag,
  });
}

/**
 * Get blog posts filtered by destination with pagination
 */
export async function getBlogPostsByDestinationPaginated(
  destination: string,
  locale: string,
  limit: number,
  offset: number
): Promise<PaginatedBlogResponse> {
  return getBlogPosts({
    locale,
    limit,
    offset,
    destination,
  });
}

// Re-export types for convenience
export type {
  BlogFilterOptions,
  BlogPostData,
  PaginatedBlogResponse,
} from "../types/blog";

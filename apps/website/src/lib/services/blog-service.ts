/**
 * Blog Service Layer
 *
 * Database-Driven Blog Service using Drizzle ORM.
 * Provides blog post data fetching, filtering, and processing for the travel blog system.
 * Replaces MDX-based blog service with database queries using Drizzle ORM.
 *
 * The cached readers live in `./blog/cache`, the shaping in
 * `./blog/mappers`, the reads in `./blog/queries`. What stays here is the
 * entry points that are not cached reads.
 */

import {
  and,
  blogPosts,
  blogPostsI18n,
  blogPostTags,
  blogTags,
  count,
  desc,
  eq,
  getDb,
  isNull,
  like,
  sql,
} from "@repo/database";

import type {
  BlogFilterOptions,
  BlogPostData,
  PaginatedBlogResponse,
} from "../types/blog";
import { getAllBlogPosts, getBlogPostBySlug } from "./blog/cache";
import { convertDbToBlogPostData } from "./blog/mappers";
import { getTagsForPostIds } from "./blog/queries";

export * from "./blog/cache";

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
 * Get a single blog post by slug and locale (alias for getBlogPostBySlug)
 */
export async function getBlogPost(
  slug: string,
  locale: string
): Promise<BlogPostData | null> {
  return getBlogPostBySlug(slug, locale);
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

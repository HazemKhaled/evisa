import {
  and,
  blogPosts,
  blogPostsI18n,
  blogPostTags,
  blogTags,
  countries,
  desc,
  eq,
  getDb,
  inArray,
  isNull,
  selectInChunks,
  visaTypes,
} from "@repo/database";
import { unstable_cache } from "next/cache";

import { visaVerifiedSql } from "@/lib/utils/visa-verification-sql";

/** Minimal blog fields needed for sitemap generation (no post body). */
export interface SitemapBlogPost {
  slug: string;
  publishedAt: string;
  lastUpdated?: string;
  destinations: string[];
  tags: string[];
}

/**
 * Blog posts for sitemap generation. Throws on DB errors (Prompt 1 contract).
 * Selects only sitemap fields — never loads post HTML/markdown bodies.
 */
export async function getBlogPostsForSitemap(
  locale: string
): Promise<SitemapBlogPost[]> {
  const cachedFn = unstable_cache(
    async (): Promise<SitemapBlogPost[]> => {
      const db = getDb();
      const results = await db
        .select({
          id: blogPosts.id,
          slug: blogPosts.slug,
          destinations: blogPosts.destinations,
          publishedAt: blogPosts.publishedAt,
          updatedAt: blogPosts.updatedAt,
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

      const postIds = results.map(r => r.id);
      const tagsByPostId = new Map<number, string[]>();

      if (postIds.length > 0) {
        const tagRows = await selectInChunks(postIds, chunk =>
          db
            .select({
              postId: blogPostTags.postId,
              tagSlug: blogTags.slug,
            })
            .from(blogPostTags)
            .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
            .where(inArray(blogPostTags.postId, chunk))
        );

        for (const row of tagRows) {
          const existing = tagsByPostId.get(row.postId) ?? [];
          existing.push(row.tagSlug);
          tagsByPostId.set(row.postId, existing);
        }
      }

      return results.map(row => ({
        slug: row.slug,
        publishedAt: new Date(row.publishedAt).toISOString(),
        lastUpdated: row.updatedAt
          ? new Date(row.updatedAt).toISOString()
          : undefined,
        destinations: row.destinations
          ? String(row.destinations)
              .split(",")
              .map(d => d.trim())
              .filter(Boolean)
          : [],
        tags: tagsByPostId.get(row.id) ?? [],
      }));
    },
    ["sitemap-blog-posts-v2", locale],
    { tags: ["blog", "sitemap-blog", `blog-${locale}`], revalidate: 86400 }
  );

  return cachedFn();
}

export interface SitemapVisaType {
  destinationCode: string;
  type: string;
}

/**
 * All active visa types for destination sitemaps in one query.
 * Throws on DB error — never returns an empty set that masks failure.
 */
export async function getActiveVisaTypesForSitemap(): Promise<
  SitemapVisaType[]
> {
  const cachedFn = unstable_cache(
    async (): Promise<SitemapVisaType[]> => {
      const db = getDb();
      return db
        .select({
          destinationCode: visaTypes.destinationCode,
          type: visaTypes.type,
        })
        .from(visaTypes)
        .innerJoin(countries, eq(visaTypes.destinationCode, countries.code))
        .where(
          and(
            eq(visaTypes.isActive, true),
            isNull(visaTypes.deletedAt),
            eq(countries.isActive, true),
            isNull(countries.deletedAt),
            visaVerifiedSql()
          )
        );
    },
    ["sitemap-verified-visa-types"],
    { tags: ["visas", "sitemap-visas"], revalidate: 86400 }
  );

  return cachedFn();
}

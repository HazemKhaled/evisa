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
  visaTypes,
} from "@repo/database";
import { unstable_cache } from "next/cache";

import type { BlogPostData } from "@/lib/types/blog";

/**
 * Blog posts for sitemap generation. Throws on DB errors (Prompt 1 contract).
 */
export async function getBlogPostsForSitemap(
  locale: string
): Promise<BlogPostData[]> {
  const cachedFn = unstable_cache(
    async (): Promise<BlogPostData[]> => {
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
            eq(blogPostsI18n.locale, locale),
            eq(blogPosts.isPublished, true),
            isNull(blogPosts.deletedAt)
          )
        )
        .orderBy(desc(blogPosts.publishedAt));

      const postIds = results.map(r => r.post.id);
      const tagsByPostId = new Map<number, string[]>();

      if (postIds.length > 0) {
        const tagRows = await db
          .select({
            postId: blogPostTags.postId,
            tagSlug: blogTags.slug,
          })
          .from(blogPostTags)
          .innerJoin(blogTags, eq(blogPostTags.tagId, blogTags.id))
          .where(inArray(blogPostTags.postId, postIds));

        for (const row of tagRows) {
          const existing = tagsByPostId.get(row.postId) ?? [];
          existing.push(row.tagSlug);
          tagsByPostId.set(row.postId, existing);
        }
      }

      return results.map(({ post, i18n }) => {
        const destinations = post.destinations
          ? String(post.destinations)
              .split(",")
              .map(d => d.trim())
              .filter(Boolean)
          : [];
        const passports = post.passports
          ? String(post.passports)
              .split(",")
              .map(d => d.trim())
              .filter(Boolean)
          : undefined;

        return {
          id: post.id,
          slug: post.slug,
          title: i18n.title,
          description: i18n.description,
          content: i18n.content,
          author: post.author,
          publishedAt: new Date(post.publishedAt).toISOString(),
          lastUpdated: post.updatedAt
            ? new Date(post.updatedAt).toISOString()
            : undefined,
          image: post.image ? String(post.image) : "",
          destinations,
          passports,
          tags: tagsByPostId.get(post.id) ?? [],
          related_visas: passports,
          isPublished: post.isPublished,
        } satisfies BlogPostData;
      });
    },
    ["sitemap-blog-posts", locale],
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
            isNull(countries.deletedAt)
          )
        );
    },
    ["sitemap-active-visa-types"],
    { tags: ["visas", "sitemap-visas"], revalidate: 86400 }
  );

  return cachedFn();
}

/**
 * The database reads behind the blog service's cached readers.
 *
 * A function here returns rows and nothing else: no shaping, no caching. The
 * shaping lives in `./mappers`, the caching in `./cache`, which keeps its own
 * catch so an error still falls back the way it always did.
 */

import {
  and,
  blogPosts,
  blogPostsI18n,
  blogPostTags,
  blogTags,
  blogTagsI18n,
  chunkForD1,
  D1_SAFE_IN_CHUNK_SIZE,
  desc,
  eq,
  type getDb,
  inArray,
  isNull,
  or,
  selectInChunks,
  sql,
} from "@repo/database";

import type { BlogTagRef } from "../../types/blog";
import type { RelatedPostRow } from "./mappers";

/**
 * Batch-fetch tags for a list of post IDs — resolves N+1 queries to 1
 */
export async function getTagsForPostIds(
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
 * Locale, published flag, and slug exclusion are bound alongside every
 * destination LIKE / tag IN value. Keep each group inside the safe IN budget.
 */
export function chunkRelatedPostFilters(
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

export async function selectRelatedPosts(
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

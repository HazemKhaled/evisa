/**
 * The shaping behind the blog service.
 *
 * Database rows become `BlogPostData` here, and the related-posts merge turns
 * chunked query results back into the single ordered list a reader expects.
 */

import type { BlogPostData, BlogTagRef } from "../../types/blog";

/**
 * Convert database result to BlogPostData interface
 */
export function convertDbToBlogPostData(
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

export interface RelatedPostRow {
  post: {
    id: number;
    slug: string;
    publishedAt: Date | string | number;
  };
  i18n: unknown;
}

function publishedAtTime(value: Date | string | number): number {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

/**
 * Union chunked OR-matches and keep the same top `limit` rows a single
 * `ORDER BY published_at DESC LIMIT` query would return.
 */
export function mergeRelatedPosts(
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

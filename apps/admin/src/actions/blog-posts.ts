"use server";

import { requireAdminAuth } from "@repo/auth/server";
import {
  and,
  type BlogPost,
  blogPosts,
  blogPostsI18n,
  blogPostTags,
  blogTags,
  count,
  eq,
  forEachChunk,
  getDb,
  isNull,
  like,
  type NewBlogPost,
  type NewBlogPostI18n,
  or,
  rowsPerD1Statement,
} from "@repo/database";
import { type PaginatedResult } from "@repo/utils";
import { revalidatePath } from "next/cache";

import { assertAdminAuth } from "@/lib/auth";
import { type ActionResult, handleActionError } from "@/lib/errors";
import {
  invalidatePublicBlog,
  purgeBlogPostIncrementalCache,
} from "@/lib/public-site-cache";

interface BlogPostI18nData {
  locale: string;
  title: string;
  description: string;
  content: string;
  metaKeywords?: string;
}

interface CreateBlogPostInput {
  slug: string;
  author: string;
  destinations?: string;
  passports?: string;
  image?: string;
  publishedAt: Date;
  isPublished?: boolean;
  i18n: BlogPostI18nData[];
  tagIds?: number[];
}

interface UpdateBlogPostInput extends CreateBlogPostInput {
  id: number;
}

interface GetBlogPostsPaginatedInput {
  page?: number;
  pageSize?: number;
  search?: string;
}

/** Bound placeholders on one `blog_post_tags` insert row (`post_id`, `tag_id`). */
const BLOG_POST_TAG_INSERT_PARAMS = 2;

/**
 * Insert post/tag links in batches that stay under D1's bound-parameter cap.
 */
async function insertBlogPostTags(
  db: ReturnType<typeof getDb>,
  tagRecords: { postId: number; tagId: number }[]
): Promise<void> {
  await forEachChunk(
    tagRecords,
    chunk => db.insert(blogPostTags).values(chunk),
    rowsPerD1Statement(BLOG_POST_TAG_INSERT_PARAMS)
  );
}

export async function getBlogPosts(): Promise<BlogPost[]> {
  await assertAdminAuth();
  const db = getDb();
  const result = await db
    .select()
    .from(blogPosts)
    .where(isNull(blogPosts.deletedAt))
    .orderBy(blogPosts.publishedAt);
  return result;
}

export async function getBlogPostsPaginated(
  input: GetBlogPostsPaginatedInput = {}
): Promise<PaginatedResult<BlogPost>> {
  await assertAdminAuth();
  const { page = 1, pageSize = 10, search = "" } = input;
  const db = getDb();
  const offset = (page - 1) * pageSize;

  const whereConditions = search
    ? and(
        isNull(blogPosts.deletedAt),
        or(
          like(blogPosts.slug, `%${search}%`),
          like(blogPosts.author, `%${search}%`),
          like(blogPosts.destinations, `%${search}%`)
        )
      )
    : isNull(blogPosts.deletedAt);

  const [{ count: totalCount }] = await db
    .select({ count: count() })
    .from(blogPosts)
    .where(whereConditions);

  const result = await db
    .select()
    .from(blogPosts)
    .where(whereConditions)
    .orderBy(blogPosts.publishedAt)
    .limit(pageSize)
    .offset(offset);

  return {
    data: result,
    total: Number(totalCount),
    page,
    pageSize,
    totalPages: Math.ceil(Number(totalCount) / pageSize),
  };
}

export async function getBlogPostWithI18n(id: number): Promise<{
  post: typeof blogPosts.$inferSelect;
  i18n: (typeof blogPostsI18n.$inferSelect)[];
  tagIds: number[];
} | null> {
  await assertAdminAuth();
  const db = getDb();

  const [post] = await db
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.id, id))
    .limit(1);

  if (!post) {
    return null;
  }

  const i18nData = await db
    .select()
    .from(blogPostsI18n)
    .where(eq(blogPostsI18n.postId, id));

  const tags = await db
    .select()
    .from(blogPostTags)
    .where(eq(blogPostTags.postId, id));

  return {
    post,
    i18n: i18nData,
    tagIds: tags.map(t => t.tagId),
  };
}

export async function createBlogPost(
  input: CreateBlogPostInput
): Promise<ActionResult> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success) {
    return authCheck;
  }

  try {
    const db = getDb();

    const newPost: NewBlogPost = {
      slug: input.slug,
      author: input.author,
      destinations: input.destinations ?? null,
      passports: input.passports ?? null,
      image: input.image ?? null,
      publishedAt: input.publishedAt,
      isPublished: input.isPublished ?? false,
    };

    const [created] = await db
      .insert(blogPosts)
      .values(newPost)
      .returning({ id: blogPosts.id });

    if (!created) {
      throw new Error("Failed to create blog post");
    }

    if (input.i18n.length > 0) {
      const i18nRecords: NewBlogPostI18n[] = input.i18n.map(item => ({
        postId: created.id,
        locale: item.locale,
        title: item.title,
        description: item.description,
        content: item.content,
        metaKeywords: item.metaKeywords ?? null,
      }));

      await db.insert(blogPostsI18n).values(i18nRecords);
    }

    if (input.tagIds && input.tagIds.length > 0) {
      const tagRecords = input.tagIds.map(tagId => ({
        postId: created.id,
        tagId,
      }));
      await insertBlogPostTags(db, tagRecords);
    }

    // Purge incremental cache for published locales if the post is published
    if (input.isPublished) {
      const locales = input.i18n.map(item => item.locale);
      await purgeBlogPostIncrementalCache(input.slug, locales);
    }

    revalidatePath("/blog-posts");
    invalidatePublicBlog();
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to create blog post");
  }
}

export async function updateBlogPost(
  input: UpdateBlogPostInput
): Promise<ActionResult> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success) {
    return authCheck;
  }

  try {
    const db = getDb();

    await db
      .update(blogPosts)
      .set({
        slug: input.slug,
        author: input.author,
        destinations: input.destinations ?? null,
        passports: input.passports ?? null,
        image: input.image ?? null,
        publishedAt: input.publishedAt,
        isPublished: input.isPublished ?? false,
        updatedAt: new Date(),
      })
      .where(eq(blogPosts.id, input.id));

    await db.delete(blogPostsI18n).where(eq(blogPostsI18n.postId, input.id));

    if (input.i18n.length > 0) {
      const i18nRecords: NewBlogPostI18n[] = input.i18n.map(item => ({
        postId: input.id,
        locale: item.locale,
        title: item.title,
        description: item.description,
        content: item.content,
        metaKeywords: item.metaKeywords ?? null,
      }));

      await db.insert(blogPostsI18n).values(i18nRecords);
    }

    await db.delete(blogPostTags).where(eq(blogPostTags.postId, input.id));

    if (input.tagIds && input.tagIds.length > 0) {
      const tagRecords = input.tagIds.map(tagId => ({
        postId: input.id,
        tagId,
      }));
      await insertBlogPostTags(db, tagRecords);
    }

    // Purge incremental cache for published locales if the post is published
    if (input.isPublished) {
      const locales = input.i18n.map(item => item.locale);
      await purgeBlogPostIncrementalCache(input.slug, locales);
    }

    revalidatePath("/blog-posts");
    invalidatePublicBlog();
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to update blog post");
  }
}

export async function deleteBlogPost(id: number): Promise<ActionResult> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success) {
    return authCheck;
  }

  try {
    const db = getDb();

    await db
      .update(blogPosts)
      .set({
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(blogPosts.id, id));

    revalidatePath("/blog-posts");
    invalidatePublicBlog();
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to delete blog post");
  }
}

export async function getAllTags(): Promise<(typeof blogTags.$inferSelect)[]> {
  await assertAdminAuth();
  const db = getDb();
  return await db.select().from(blogTags).orderBy(blogTags.name);
}

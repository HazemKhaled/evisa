"use server";

import { requireAdminAuth } from "@repo/auth/server";
import {
  and,
  blogPostPendingRevisions,
  blogPosts,
  blogPostsI18n,
  eq,
  getDb,
  isNull,
} from "@repo/database";
import { revalidatePath } from "next/cache";

import { type ActionResult, handleActionError } from "@/lib/errors";
import { invalidatePublicBlog } from "@/lib/public-site-cache";

export interface PendingDraftItem {
  kind: "draft";
  id: number;
  slug: string;
  author: string;
  publishedAt: Date;
  title?: string;
}

export interface PendingRevisionItem {
  kind: "revision";
  id: number;
  postId: number;
  slug: string;
  locale: string | null;
  fieldDiffs: Record<string, { before: unknown; after: unknown }>;
  authorMachineId: string;
  reason: string | null;
  createdAt: Date;
}

export async function getPendingApprovals(): Promise<{
  drafts: PendingDraftItem[];
  revisions: PendingRevisionItem[];
}> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success) {
    return { drafts: [], revisions: [] };
  }

  const db = getDb();

  const draftPosts = await db
    .select()
    .from(blogPosts)
    .where(and(eq(blogPosts.isPublished, false), isNull(blogPosts.deletedAt)))
    .orderBy(blogPosts.updatedAt);

  const drafts: PendingDraftItem[] = [];
  for (const post of draftPosts) {
    const [en] = await db
      .select()
      .from(blogPostsI18n)
      .where(
        and(eq(blogPostsI18n.postId, post.id), eq(blogPostsI18n.locale, "en"))
      )
      .limit(1);
    drafts.push({
      kind: "draft",
      id: post.id,
      slug: post.slug,
      author: post.author,
      publishedAt: post.publishedAt,
      title: en?.title,
    });
  }

  const revisionRows = await db
    .select()
    .from(blogPostPendingRevisions)
    .where(eq(blogPostPendingRevisions.status, "pending"))
    .orderBy(blogPostPendingRevisions.createdAt);

  const revisions: PendingRevisionItem[] = [];
  for (const row of revisionRows) {
    const [post] = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.id, row.postId))
      .limit(1);

    let fieldDiffs: Record<string, { before: unknown; after: unknown }> = {};
    try {
      fieldDiffs = JSON.parse(row.fieldDiffs) as typeof fieldDiffs;
    } catch {
      fieldDiffs = {};
    }

    revisions.push({
      kind: "revision",
      id: row.id,
      postId: row.postId,
      slug: post?.slug ?? String(row.postId),
      locale: row.locale,
      fieldDiffs,
      authorMachineId: row.authorMachineId,
      reason: row.reason,
      createdAt: row.createdAt,
    });
  }

  return { drafts, revisions };
}

export async function approveDraft(postId: number): Promise<ActionResult> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success) {
    return authCheck;
  }

  try {
    const db = getDb();
    const [post] = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.id, postId))
      .limit(1);

    if (!post || post.deletedAt) {
      return { success: false, error: "Draft not found" };
    }
    if (post.isPublished) {
      return { success: false, error: "Post is already published" };
    }

    await db
      .update(blogPosts)
      .set({ isPublished: true, updatedAt: new Date() })
      .where(eq(blogPosts.id, postId));

    revalidatePath("/approvals");
    revalidatePath("/blog-posts");
    invalidatePublicBlog();
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to approve draft");
  }
}

export async function rejectDraft(postId: number): Promise<ActionResult> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success) {
    return authCheck;
  }

  try {
    const db = getDb();
    const updated = await db
      .update(blogPosts)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(blogPosts.id, postId),
          eq(blogPosts.isPublished, false),
          isNull(blogPosts.deletedAt)
        )
      )
      .returning({ id: blogPosts.id });

    if (updated.length === 0) {
      return {
        success: false,
        error: "Draft not found or already published/deleted",
      };
    }

    revalidatePath("/approvals");
    revalidatePath("/blog-posts");
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to reject draft");
  }
}

export async function approveRevision(
  revisionId: number
): Promise<ActionResult> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success || !authCheck.userId) {
    return authCheck.success
      ? { success: false, error: "Unauthorized" }
      : authCheck;
  }

  try {
    const db = getDb();
    const [revision] = await db
      .select()
      .from(blogPostPendingRevisions)
      .where(eq(blogPostPendingRevisions.id, revisionId))
      .limit(1);

    if (!revision || revision.status !== "pending") {
      return { success: false, error: "Pending revision not found" };
    }

    const diffs = JSON.parse(revision.fieldDiffs) as Record<
      string,
      { before: unknown; after: unknown }
    >;

    const postFields: Record<string, unknown> = {};
    const i18nFields: Record<string, unknown> = {};

    for (const [field, diff] of Object.entries(diffs)) {
      if (
        ["slug", "author", "destinations", "passports", "image"].includes(field)
      ) {
        postFields[field] = diff.after;
      } else if (
        ["title", "description", "content", "metaKeywords"].includes(field)
      ) {
        i18nFields[field] = diff.after;
      }
    }

    if (Object.keys(i18nFields).length > 0 && !revision.locale) {
      return {
        success: false,
        error:
          "Revision has translation fields but no locale; cannot apply safely",
      };
    }

    // Validate i18n required fields before any write (neon-http has no transactions).
    if (Object.keys(i18nFields).length > 0) {
      const title = i18nFields.title;
      const description = i18nFields.description;
      const content = i18nFields.content;
      if (
        (title !== undefined && (title == null || String(title) === "")) ||
        (description !== undefined && description == null) ||
        (content !== undefined && content == null)
      ) {
        return {
          success: false,
          error:
            "Revision translation fields contain null/empty required values",
        };
      }
    }

    if (Object.keys(postFields).length > 0) {
      await db
        .update(blogPosts)
        .set({ ...postFields, updatedAt: new Date() })
        .where(eq(blogPosts.id, revision.postId));
    }

    if (Object.keys(i18nFields).length > 0 && revision.locale) {
      const [existing] = await db
        .select()
        .from(blogPostsI18n)
        .where(
          and(
            eq(blogPostsI18n.postId, revision.postId),
            eq(blogPostsI18n.locale, revision.locale)
          )
        )
        .limit(1);

      if (existing) {
        await db
          .update(blogPostsI18n)
          .set({ ...i18nFields, updatedAt: new Date() })
          .where(eq(blogPostsI18n.id, existing.id));
      } else {
        await db.insert(blogPostsI18n).values({
          postId: revision.postId,
          locale: revision.locale,
          title: String(i18nFields.title ?? ""),
          description: String(i18nFields.description ?? ""),
          content: String(i18nFields.content ?? ""),
          metaKeywords:
            i18nFields.metaKeywords != null
              ? String(i18nFields.metaKeywords)
              : null,
        });
      }
    }

    const marked = await db
      .update(blogPostPendingRevisions)
      .set({
        status: "approved",
        reviewedAt: new Date(),
        reviewedByUserId: authCheck.userId,
      })
      .where(
        and(
          eq(blogPostPendingRevisions.id, revisionId),
          eq(blogPostPendingRevisions.status, "pending")
        )
      )
      .returning({ id: blogPostPendingRevisions.id });

    if (marked.length === 0) {
      return {
        success: false,
        error: "Revision is no longer pending (concurrent decision)",
      };
    }

    revalidatePath("/approvals");
    revalidatePath("/blog-posts");
    invalidatePublicBlog();
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to approve revision");
  }
}

export async function rejectRevision(
  revisionId: number
): Promise<ActionResult> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success || !authCheck.userId) {
    return authCheck.success
      ? { success: false, error: "Unauthorized" }
      : authCheck;
  }

  try {
    const db = getDb();
    const marked = await db
      .update(blogPostPendingRevisions)
      .set({
        status: "rejected",
        reviewedAt: new Date(),
        reviewedByUserId: authCheck.userId,
      })
      .where(
        and(
          eq(blogPostPendingRevisions.id, revisionId),
          eq(blogPostPendingRevisions.status, "pending")
        )
      )
      .returning({ id: blogPostPendingRevisions.id });

    if (marked.length === 0) {
      return {
        success: false,
        error: "Revision is no longer pending (concurrent decision)",
      };
    }

    revalidatePath("/approvals");
    return { success: true };
  } catch (error) {
    return handleActionError(error, "Failed to reject revision");
  }
}

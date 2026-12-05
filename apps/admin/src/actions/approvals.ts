"use server";

import { requireAdminAuth } from "@repo/auth/server";
import {
  and,
  blogPostPendingRevisions,
  blogPosts,
  blogPostsI18n,
  eq,
  getDb,
  inArray,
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

const POST_APPLY_FIELDS = new Set([
  "slug",
  "author",
  "destinations",
  "passports",
  "image",
]);
const I18N_APPLY_FIELDS = new Set([
  "title",
  "description",
  "content",
  "metaKeywords",
]);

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

  const draftIds = draftPosts.map(p => p.id);
  const enTitles =
    draftIds.length === 0
      ? []
      : await db
          .select()
          .from(blogPostsI18n)
          .where(
            and(
              inArray(blogPostsI18n.postId, draftIds),
              eq(blogPostsI18n.locale, "en")
            )
          );
  const titleByPostId = new Map(enTitles.map(r => [r.postId, r.title]));

  const drafts: PendingDraftItem[] = draftPosts.map(post => ({
    kind: "draft" as const,
    id: post.id,
    slug: post.slug,
    author: post.author,
    publishedAt: post.publishedAt,
    title: titleByPostId.get(post.id),
  }));

  const revisionRows = await db
    .select()
    .from(blogPostPendingRevisions)
    .where(eq(blogPostPendingRevisions.status, "pending"))
    .orderBy(blogPostPendingRevisions.createdAt);

  const revisionPostIds = [...new Set(revisionRows.map(r => r.postId))];
  const revisionPosts =
    revisionPostIds.length === 0
      ? []
      : await db
          .select({ id: blogPosts.id, slug: blogPosts.slug })
          .from(blogPosts)
          .where(inArray(blogPosts.id, revisionPostIds));
  const slugByPostId = new Map(revisionPosts.map(p => [p.id, p.slug]));

  const revisions: PendingRevisionItem[] = revisionRows.map(row => {
    let fieldDiffs: Record<string, { before: unknown; after: unknown }> = {};
    try {
      fieldDiffs = JSON.parse(row.fieldDiffs) as typeof fieldDiffs;
    } catch {
      fieldDiffs = {};
    }

    return {
      kind: "revision" as const,
      id: row.id,
      postId: row.postId,
      slug: slugByPostId.get(row.postId) ?? String(row.postId),
      locale: row.locale,
      fieldDiffs,
      authorMachineId: row.authorMachineId,
      reason: row.reason,
      createdAt: row.createdAt,
    };
  });

  return { drafts, revisions };
}

export async function approveDraft(postId: number): Promise<ActionResult> {
  const authCheck = await requireAdminAuth();
  if (!authCheck.success) {
    return authCheck;
  }

  try {
    const db = getDb();
    const updated = await db
      .update(blogPosts)
      .set({ isPublished: true, updatedAt: new Date() })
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
        error: "Draft not found, already published, or deleted",
      };
    }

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

    const [post] = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.id, revision.postId))
      .limit(1);

    if (!post || post.deletedAt) {
      return {
        success: false,
        error: "Cannot approve revision: parent post was deleted",
      };
    }

    const diffs = JSON.parse(revision.fieldDiffs) as Record<
      string,
      { before: unknown; after: unknown }
    >;

    const postFields: Record<string, unknown> = {};
    const i18nFields: Record<string, unknown> = {};
    const unsupported: string[] = [];

    for (const [field, diff] of Object.entries(diffs)) {
      if (field.startsWith("__")) continue;
      if (POST_APPLY_FIELDS.has(field)) {
        postFields[field] = diff.after;
      } else if (I18N_APPLY_FIELDS.has(field)) {
        i18nFields[field] = diff.after;
      } else {
        unsupported.push(field);
      }
    }

    if (unsupported.length > 0) {
      return {
        success: false,
        error: `Revision contains unsupported fields: ${unsupported.join(", ")}`,
      };
    }

    if (Object.keys(i18nFields).length > 0 && !revision.locale) {
      return {
        success: false,
        error:
          "Revision has translation fields but no locale; cannot apply safely",
      };
    }

    // Validate i18n required fields before any write (neon-http has no transactions).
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

      const title = i18nFields.title ?? existing?.title;
      const description = i18nFields.description ?? existing?.description;
      const content = i18nFields.content ?? existing?.content;

      if (
        title == null ||
        String(title) === "" ||
        description == null ||
        String(description) === "" ||
        content == null ||
        String(content) === ""
      ) {
        return {
          success: false,
          error: existing
            ? "Revision translation fields contain null/empty required values"
            : "Creating a translation requires title, description, and content",
        };
      }
    }

    // Claim pending first so a concurrent publisher/rejector wins cleanly.
    const claimed = await db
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

    if (claimed.length === 0) {
      return {
        success: false,
        error: "Revision is no longer pending (concurrent decision)",
      };
    }

    if (Object.keys(postFields).length > 0) {
      await db
        .update(blogPosts)
        .set({ ...postFields, updatedAt: new Date() })
        .where(
          and(eq(blogPosts.id, revision.postId), isNull(blogPosts.deletedAt))
        );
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

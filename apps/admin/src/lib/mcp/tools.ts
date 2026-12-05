import {
  and,
  blogPostPendingRevisions,
  blogPosts,
  blogPostsI18n,
  blogPostTags,
  blogTags,
  countries,
  countriesI18n,
  eq,
  exists,
  getDb,
  inArray,
  isNull,
  like,
  type NewBlogPost,
  type NewBlogPostI18n,
  or,
  visaTypes,
  visaTypesI18n,
} from "@repo/database";

import { invalidatePublicBlog } from "@/lib/public-site-cache";

import { logMcpAudit } from "./audit";
import { type McpToolName } from "./tool-defs";
import {
  createVisaTypeDraft,
  proposeChangeToCountry,
  proposeChangeToVisaType,
  publishCountryRevision,
  publishVisaRevision,
  rollbackCountryRevision,
  rollbackVisaRevision,
} from "./tools-country-visa";

export interface ToolCallContext {
  machineId: string;
}

export interface ToolCallResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

interface I18nInput {
  locale: string;
  title: string;
  description: string;
  content: string;
  metaKeywords?: string;
}

function parseI18nInput(
  value: unknown
): { ok: true; items: I18nInput[] } | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, error: "i18n[] is required" };
  }
  const items: I18nInput[] = [];
  const locales = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: "i18n entries must be objects" };
    }
    const item = raw as Record<string, unknown>;
    const locale = asString(item.locale);
    const title = asString(item.title);
    const description = asString(item.description);
    const content = asString(item.content);
    if (!locale || !title || !description || !content) {
      return {
        ok: false,
        error: "each i18n entry requires locale, title, description, content",
      };
    }
    if (locales.has(locale)) {
      return { ok: false, error: `duplicate i18n locale: ${locale}` };
    }
    locales.add(locale);
    items.push({
      locale,
      title,
      description,
      content,
      metaKeywords: asString(item.metaKeywords),
    });
  }
  return { ok: true, items };
}

const PUBLIC_SITE_BASE =
  process.env.NEXT_PUBLIC_WEBSITE_URL ?? "https://www.gettravelvisa.com";
const ADMIN_SITE_BASE =
  process.env.NEXT_PUBLIC_ADMIN_URL ?? "https://admin.gettravelvisa.com";

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (
    typeof value === "string" &&
    value.trim() &&
    !Number.isNaN(Number(value))
  ) {
    return Number(value);
  }
  return undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  if (typeof value === "boolean") return value;
  return undefined;
}

function audit(
  ctx: ToolCallContext,
  tool: McpToolName,
  targetIds: Record<string, string | number | null | undefined>,
  result: ToolCallResult,
  approvedBy?: string
): ToolCallResult {
  logMcpAudit({
    actor: ctx.machineId,
    tool,
    targetIds,
    result: result.ok ? "ok" : "error",
    error: result.error,
    approvedBy,
  });
  return result;
}

/** Publish/unpublish are restricted to configured Publisher machine id(s). */
function assertPublisherMachine(
  ctx: ToolCallContext,
  tool: McpToolName
): ToolCallResult | null {
  const raw =
    process.env.MCP_PUBLISHER_MACHINE_IDS ??
    process.env.MCP_ALLOWED_MACHINE_IDS ??
    "";
  const publishers = raw
    .split(",")
    .map(id => id.trim())
    .filter(Boolean);

  if (publishers.length === 0) {
    return audit(
      ctx,
      tool,
      {},
      {
        ok: false,
        error:
          "Publisher machine allowlist not configured (set MCP_PUBLISHER_MACHINE_IDS)",
      }
    );
  }

  if (!publishers.includes(ctx.machineId)) {
    return audit(
      ctx,
      tool,
      {},
      {
        ok: false,
        error: "Only the GTV Publisher machine may call this tool",
      }
    );
  }

  return null;
}

const POST_LEVEL_APPLY_FIELDS = new Set([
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

async function validateRevisionPayload(
  revision: typeof blogPostPendingRevisions.$inferSelect,
  diffs: Record<string, { before: unknown; after: unknown }>
): Promise<
  | {
      ok: true;
      postFields: Record<string, unknown>;
      i18nFields: Record<string, unknown>;
      createdTranslation: boolean;
    }
  | { ok: false; error: string }
> {
  const db = getDb();
  const [post] = await db
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.id, revision.postId))
    .limit(1);

  if (!post || post.deletedAt) {
    return {
      ok: false,
      error: "Cannot apply revision: parent post was deleted",
    };
  }

  const postFields: Record<string, unknown> = {};
  const i18nFields: Record<string, unknown> = {};
  const unsupported: string[] = [];

  for (const [field, diff] of Object.entries(diffs)) {
    if (field.startsWith("__")) continue;
    if (POST_LEVEL_APPLY_FIELDS.has(field)) {
      postFields[field] = diff.after;
    } else if (I18N_APPLY_FIELDS.has(field)) {
      i18nFields[field] = diff.after;
    } else {
      unsupported.push(field);
    }
  }

  if (unsupported.length > 0) {
    return {
      ok: false,
      error: `Revision contains unsupported fields: ${unsupported.join(", ")}`,
    };
  }

  if (Object.keys(i18nFields).length > 0 && !revision.locale) {
    return {
      ok: false,
      error: "Revision has translation fields but no locale",
    };
  }

  let createdTranslation = false;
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

    createdTranslation = !existing;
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
        ok: false,
        error: existing
          ? "Revision translation fields contain null/empty required values"
          : "Creating a translation requires title, description, and content",
      };
    }
  }

  return { ok: true, postFields, i18nFields, createdTranslation };
}

/**
 * Apply a pending revision. Claims pending→approved first (neon-http has no
 * interactive transactions), then writes content. Refreshes `before` values to
 * the live values replaced at publication for accurate rollback.
 */
async function applyPendingRevision(
  revision: typeof blogPostPendingRevisions.$inferSelect,
  approvedBy: string,
  machineId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = getDb();
  const diffs = JSON.parse(revision.fieldDiffs) as Record<
    string,
    { before: unknown; after: unknown }
  >;

  const validated = await validateRevisionPayload(revision, diffs);
  if (!validated.ok) {
    return validated;
  }

  const { postFields, i18nFields, createdTranslation } = validated;

  // Refresh publication-time before snapshots from live state
  const refreshed: Record<string, { before: unknown; after: unknown }> = {};
  for (const [field, diff] of Object.entries(diffs)) {
    if (field.startsWith("__")) continue;
    refreshed[field] = { ...diff };
  }

  if (Object.keys(postFields).length > 0) {
    const [live] = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.id, revision.postId))
      .limit(1);
    if (live) {
      for (const field of Object.keys(postFields)) {
        if (refreshed[field]) {
          refreshed[field].before =
            (live as Record<string, unknown>)[field] ?? null;
        }
      }
    }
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
    for (const field of Object.keys(i18nFields)) {
      if (refreshed[field]) {
        refreshed[field].before = existing
          ? ((existing as Record<string, unknown>)[field] ?? null)
          : null;
      }
    }
  }

  const claimed = await db
    .update(blogPostPendingRevisions)
    .set({
      status: "approved",
      reviewedAt: new Date(),
      reviewedByUserId: `mcp:${machineId}:approved_by:${approvedBy}`,
      fieldDiffs: JSON.stringify({
        ...refreshed,
        ...(createdTranslation ? { __meta: { createdTranslation: true } } : {}),
      }),
    })
    .where(
      and(
        eq(blogPostPendingRevisions.id, revision.id),
        eq(blogPostPendingRevisions.status, "pending")
      )
    )
    .returning({ id: blogPostPendingRevisions.id });

  if (claimed.length === 0) {
    return {
      ok: false,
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

  return { ok: true };
}

async function publishPost(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "publish_post");
  if (denied) return denied;

  const id = asNumber(args.id);
  const approvedBy = asString(args.approved_by);
  if (!id || !approvedBy) {
    return audit(
      ctx,
      "publish_post",
      { id },
      { ok: false, error: "id and approved_by are required" }
    );
  }

  const locale = asString(args.locale);
  const revisionId = asNumber(args.revisionId);
  const db = getDb();

  const [post] = await db
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.id, id))
    .limit(1);

  if (!post || post.deletedAt) {
    return audit(
      ctx,
      "publish_post",
      { id },
      { ok: false, error: "Post not found" },
      approvedBy
    );
  }

  // Draft path: set isPublished=true (ignore revisionId only when none supplied)
  if (!post.isPublished) {
    if (revisionId) {
      return audit(
        ctx,
        "publish_post",
        { id, revisionId },
        {
          ok: false,
          error:
            "Post is unpublished; cannot apply revisionId until the post is published, or omit revisionId to publish the draft",
        },
        approvedBy
      );
    }

    const updated = await db
      .update(blogPosts)
      .set({ isPublished: true, updatedAt: new Date() })
      .where(
        and(
          eq(blogPosts.id, id),
          eq(blogPosts.isPublished, false),
          isNull(blogPosts.deletedAt)
        )
      )
      .returning({ id: blogPosts.id });

    if (updated.length === 0) {
      return audit(
        ctx,
        "publish_post",
        { id },
        {
          ok: false,
          error:
            "Draft is no longer eligible to publish (deleted or already live)",
        },
        approvedBy
      );
    }

    invalidatePublicBlog();

    return audit(
      ctx,
      "publish_post",
      { id, slug: post.slug },
      {
        ok: true,
        data: {
          id,
          path: "draft_to_published",
          isPublished: true,
          approvedBy,
          machineId: ctx.machineId,
        },
      },
      approvedBy
    );
  }

  // Published path: apply pending revision(s)
  let revisionRows = await db
    .select()
    .from(blogPostPendingRevisions)
    .where(
      and(
        eq(blogPostPendingRevisions.postId, id),
        eq(blogPostPendingRevisions.status, "pending")
      )
    );

  if (revisionId) {
    revisionRows = revisionRows.filter(r => r.id === revisionId);
  } else if (locale) {
    revisionRows = revisionRows.filter(
      r => r.locale === locale || r.locale == null
    );
  }

  if (revisionRows.length === 0) {
    return audit(
      ctx,
      "publish_post",
      { id, revisionId, locale },
      {
        ok: false,
        error: "No pending revisions to apply for this post",
      },
      approvedBy
    );
  }

  const applied: number[] = [];
  for (const revision of revisionRows) {
    const result = await applyPendingRevision(
      revision,
      approvedBy,
      ctx.machineId
    );
    if (!result.ok) {
      return audit(
        ctx,
        "publish_post",
        { id, revisionId: revision.id },
        { ok: false, error: result.error },
        approvedBy
      );
    }
    applied.push(revision.id);
  }

  invalidatePublicBlog();

  return audit(
    ctx,
    "publish_post",
    { id, revisionIds: applied.join(",") },
    {
      ok: true,
      data: {
        id,
        path: "pending_revision_applied",
        appliedRevisionIds: applied,
        approvedBy,
        machineId: ctx.machineId,
      },
    },
    approvedBy
  );
}

async function unpublishPost(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "unpublish_post");
  if (denied) return denied;

  const id = asNumber(args.id);
  const approvedBy = asString(args.approved_by);
  if (!id || !approvedBy) {
    return audit(
      ctx,
      "unpublish_post",
      { id },
      { ok: false, error: "id and approved_by are required" }
    );
  }

  const db = getDb();
  const [post] = await db
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.id, id))
    .limit(1);

  if (!post || post.deletedAt) {
    return audit(
      ctx,
      "unpublish_post",
      { id },
      { ok: false, error: "Post not found" },
      approvedBy
    );
  }

  if (!post.isPublished) {
    return audit(
      ctx,
      "unpublish_post",
      { id },
      { ok: false, error: "Post is already unpublished" },
      approvedBy
    );
  }

  const updated = await db
    .update(blogPosts)
    .set({ isPublished: false, updatedAt: new Date() })
    .where(
      and(
        eq(blogPosts.id, id),
        eq(blogPosts.isPublished, true),
        isNull(blogPosts.deletedAt)
      )
    )
    .returning({ id: blogPosts.id });

  if (updated.length === 0) {
    return audit(
      ctx,
      "unpublish_post",
      { id },
      {
        ok: false,
        error: "Post is no longer eligible to unpublish",
      },
      approvedBy
    );
  }

  invalidatePublicBlog();

  return audit(
    ctx,
    "unpublish_post",
    { id, slug: post.slug },
    {
      ok: true,
      data: {
        id,
        isPublished: false,
        approvedBy,
        machineId: ctx.machineId,
      },
    },
    approvedBy
  );
}

async function listBlogPosts(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const db = getDb();
  const locale = asString(args.locale);
  const tag = asString(args.tag);
  const published = asBoolean(args.published);
  const search = asString(args.search);
  const limit = Math.min(asNumber(args.limit) ?? 50, 200);

  const conditions = [isNull(blogPosts.deletedAt)];
  if (published !== undefined) {
    conditions.push(eq(blogPosts.isPublished, published));
  }
  if (search) {
    const searchFilter = or(
      like(blogPosts.slug, `%${search}%`),
      like(blogPosts.author, `%${search}%`),
      like(blogPosts.destinations, `%${search}%`)
    );
    if (searchFilter) {
      conditions.push(searchFilter);
    }
  }

  if (locale) {
    conditions.push(
      exists(
        db
          .select({ id: blogPostsI18n.id })
          .from(blogPostsI18n)
          .where(
            and(
              eq(blogPostsI18n.postId, blogPosts.id),
              eq(blogPostsI18n.locale, locale)
            )
          )
      )
    );
  }

  if (tag) {
    const tagRows = await db
      .select({ id: blogTags.id })
      .from(blogTags)
      .where(or(eq(blogTags.slug, tag), eq(blogTags.name, tag)));
    const tagIds = tagRows.map(t => t.id);
    if (tagIds.length === 0) {
      return audit(ctx, "list_blog_posts", {}, { ok: true, data: [] });
    }
    conditions.push(
      exists(
        db
          .select({ postId: blogPostTags.postId })
          .from(blogPostTags)
          .where(
            and(
              eq(blogPostTags.postId, blogPosts.id),
              inArray(blogPostTags.tagId, tagIds)
            )
          )
      )
    );
  }

  const posts = await db
    .select()
    .from(blogPosts)
    .where(and(...conditions))
    .orderBy(blogPosts.publishedAt)
    .limit(limit);

  return audit(
    ctx,
    "list_blog_posts",
    { count: posts.length },
    {
      ok: true,
      data: posts,
    }
  );
}

async function getBlogPost(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const db = getDb();
  const id = asNumber(args.id);
  const slug = asString(args.slug);

  if (!id && !slug) {
    return audit(
      ctx,
      "get_blog_post",
      {},
      {
        ok: false,
        error: "id or slug is required",
      }
    );
  }

  let postRows;
  if (id) {
    postRows = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.id, id))
      .limit(1);
  } else {
    postRows = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.slug, slug ?? ""))
      .limit(1);
  }
  const [post] = postRows;

  if (!post) {
    return audit(
      ctx,
      "get_blog_post",
      { id, slug },
      {
        ok: false,
        error: "Blog post not found",
      }
    );
  }

  const i18n = await db
    .select()
    .from(blogPostsI18n)
    .where(eq(blogPostsI18n.postId, post.id));
  const tags = await db
    .select()
    .from(blogPostTags)
    .where(eq(blogPostTags.postId, post.id));

  return audit(
    ctx,
    "get_blog_post",
    { id: post.id },
    {
      ok: true,
      data: { post, i18n, tagIds: tags.map(t => t.tagId) },
    }
  );
}

async function listTags(ctx: ToolCallContext): Promise<ToolCallResult> {
  const db = getDb();
  const tags = await db.select().from(blogTags).orderBy(blogTags.name);
  return audit(
    ctx,
    "list_tags",
    { count: tags.length },
    {
      ok: true,
      data: tags,
    }
  );
}

async function getCountry(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const code = asString(args.code)?.toUpperCase();
  if (!code) {
    return audit(
      ctx,
      "get_country",
      {},
      {
        ok: false,
        error: "code is required",
      }
    );
  }

  const db = getDb();
  const [country] = await db
    .select()
    .from(countries)
    .where(eq(countries.code, code))
    .limit(1);

  if (!country) {
    return audit(
      ctx,
      "get_country",
      { code },
      {
        ok: false,
        error: "Country not found",
      }
    );
  }

  const i18n = await db
    .select()
    .from(countriesI18n)
    .where(eq(countriesI18n.countryCode, code));

  return audit(
    ctx,
    "get_country",
    { code },
    {
      ok: true,
      data: { country, i18n },
    }
  );
}

async function getVisaType(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(
      ctx,
      "get_visa_type",
      {},
      {
        ok: false,
        error: "id is required",
      }
    );
  }

  const db = getDb();
  const [visaType] = await db
    .select()
    .from(visaTypes)
    .where(eq(visaTypes.id, id))
    .limit(1);

  if (!visaType) {
    return audit(
      ctx,
      "get_visa_type",
      { id },
      {
        ok: false,
        error: "Visa type not found",
      }
    );
  }

  const i18n = await db
    .select()
    .from(visaTypesI18n)
    .where(eq(visaTypesI18n.visaTypeId, id));

  return audit(
    ctx,
    "get_visa_type",
    { id },
    {
      ok: true,
      data: { visaType, i18n },
    }
  );
}

async function createBlogDraft(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const slug = asString(args.slug);
  const author = asString(args.author);
  const i18n = args.i18n;

  if (!slug || !author) {
    return audit(
      ctx,
      "create_blog_draft",
      {},
      {
        ok: false,
        error: "slug, author, and i18n[] are required",
      }
    );
  }

  const parsedI18n = parseI18nInput(i18n);
  if (!parsedI18n.ok) {
    return audit(
      ctx,
      "create_blog_draft",
      {},
      { ok: false, error: parsedI18n.error }
    );
  }

  const tagIds = Array.isArray(args.tagIds)
    ? [
        ...new Set(
          (args.tagIds as unknown[])
            .map(asNumber)
            .filter((n): n is number => !!n)
        ),
      ]
    : [];

  const db = getDb();
  const publishedAtRaw = asString(args.publishedAt);
  const publishedAt = publishedAtRaw ? new Date(publishedAtRaw) : new Date();

  const newPost: NewBlogPost = {
    slug,
    author,
    destinations: asString(args.destinations) ?? null,
    passports: asString(args.passports) ?? null,
    image: asString(args.image) ?? null,
    publishedAt,
    // Force draft — never rely on column default (DEFAULT true).
    isPublished: false,
  };

  // neon-http has no interactive transactions; validate fully before first write.
  const [created] = await db
    .insert(blogPosts)
    .values(newPost)
    .returning({ id: blogPosts.id });

  if (!created) {
    return audit(
      ctx,
      "create_blog_draft",
      { slug },
      {
        ok: false,
        error: "Failed to create draft",
      }
    );
  }

  const i18nRecords: NewBlogPostI18n[] = parsedI18n.items.map(item => ({
    postId: created.id,
    locale: item.locale,
    title: item.title,
    description: item.description,
    content: item.content,
    metaKeywords: item.metaKeywords ?? null,
  }));
  await db.insert(blogPostsI18n).values(i18nRecords);

  if (tagIds.length > 0) {
    await db
      .insert(blogPostTags)
      .values(tagIds.map(tagId => ({ postId: created.id, tagId })));
  }

  return audit(
    ctx,
    "create_blog_draft",
    { id: created.id, slug },
    {
      ok: true,
      data: { id: created.id, slug, isPublished: false },
    }
  );
}

async function updateBlogDraft(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(
      ctx,
      "update_blog_draft",
      {},
      {
        ok: false,
        error: "id is required",
      }
    );
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.id, id))
    .limit(1);

  if (!existing || existing.deletedAt) {
    return audit(
      ctx,
      "update_blog_draft",
      { id },
      {
        ok: false,
        error: "Draft not found",
      }
    );
  }

  if (existing.isPublished) {
    return audit(
      ctx,
      "update_blog_draft",
      { id },
      {
        ok: false,
        error:
          "Post is published. Use propose_change_to_published_post instead.",
      }
    );
  }

  let parsedI18n: { ok: true; items: I18nInput[] } | null = null;
  if (args.i18n !== undefined) {
    const parsed = parseI18nInput(args.i18n);
    if (!parsed.ok) {
      return audit(
        ctx,
        "update_blog_draft",
        { id },
        { ok: false, error: parsed.error }
      );
    }
    parsedI18n = parsed;
  }

  const patch: Record<string, unknown> = {
    isPublished: false,
    updatedAt: new Date(),
  };
  if (args.slug !== undefined)
    patch.slug = asString(args.slug) ?? existing.slug;
  if (args.author !== undefined)
    patch.author = asString(args.author) ?? existing.author;
  if (args.destinations !== undefined)
    patch.destinations = asString(args.destinations) ?? null;
  if (args.passports !== undefined)
    patch.passports = asString(args.passports) ?? null;
  if (args.image !== undefined) patch.image = asString(args.image) ?? null;
  if (args.publishedAt !== undefined) {
    const publishedAtRaw = asString(args.publishedAt);
    patch.publishedAt = publishedAtRaw
      ? new Date(publishedAtRaw)
      : existing.publishedAt;
  }

  const updated = await db
    .update(blogPosts)
    .set(patch)
    .where(
      and(
        eq(blogPosts.id, id),
        eq(blogPosts.isPublished, false),
        isNull(blogPosts.deletedAt)
      )
    )
    .returning({ id: blogPosts.id });

  if (updated.length === 0) {
    return audit(
      ctx,
      "update_blog_draft",
      { id },
      {
        ok: false,
        error:
          "Draft not found or was published concurrently; use propose_change_to_published_post",
      }
    );
  }

  if (parsedI18n) {
    // Validate first; neon-http cannot roll back a committed delete.
    await db.delete(blogPostsI18n).where(eq(blogPostsI18n.postId, id));
    const i18nRecords: NewBlogPostI18n[] = parsedI18n.items.map(item => ({
      postId: id,
      locale: item.locale,
      title: item.title,
      description: item.description,
      content: item.content,
      metaKeywords: item.metaKeywords ?? null,
    }));
    if (i18nRecords.length > 0) {
      await db.insert(blogPostsI18n).values(i18nRecords);
    }
  }

  if (Array.isArray(args.tagIds)) {
    const tagIds = [
      ...new Set(
        (args.tagIds as unknown[]).map(asNumber).filter((n): n is number => !!n)
      ),
    ];
    await db.delete(blogPostTags).where(eq(blogPostTags.postId, id));
    if (tagIds.length > 0) {
      await db
        .insert(blogPostTags)
        .values(tagIds.map(tagId => ({ postId: id, tagId })));
    }
  }

  return audit(
    ctx,
    "update_blog_draft",
    { id },
    {
      ok: true,
      data: { id, isPublished: false },
    }
  );
}

const POST_LEVEL_FIELDS = new Set([
  "slug",
  "author",
  "destinations",
  "passports",
  "image",
]);
const I18N_FIELDS = new Set([
  "title",
  "description",
  "content",
  "metaKeywords",
]);

async function proposeChangeToPublishedPost(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const postId = asNumber(args.postId);
  const changes = args.changes;
  if (!postId || !changes || typeof changes !== "object") {
    return audit(
      ctx,
      "propose_change_to_published_post",
      {},
      {
        ok: false,
        error: "postId and changes are required",
      }
    );
  }

  const db = getDb();
  const [post] = await db
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.id, postId))
    .limit(1);

  if (!post || post.deletedAt) {
    return audit(
      ctx,
      "propose_change_to_published_post",
      { postId },
      {
        ok: false,
        error: "Post not found",
      }
    );
  }

  if (!post.isPublished) {
    return audit(
      ctx,
      "propose_change_to_published_post",
      { postId },
      {
        ok: false,
        error: "Post is a draft. Use update_blog_draft instead.",
      }
    );
  }

  const locale = asString(args.locale);
  const changeEntries = changes as Record<string, unknown>;
  const fieldDiffs: Record<string, { before: unknown; after: unknown }> = {};

  let i18nRow: typeof blogPostsI18n.$inferSelect | undefined;
  if (locale) {
    const rows = await db
      .select()
      .from(blogPostsI18n)
      .where(
        and(eq(blogPostsI18n.postId, postId), eq(blogPostsI18n.locale, locale))
      )
      .limit(1);
    i18nRow = rows[0];
  }

  const postBefore: Record<string, unknown> = {
    slug: post.slug,
    author: post.author,
    destinations: post.destinations,
    passports: post.passports,
    image: post.image,
  };
  const i18nBefore: Record<string, unknown> = i18nRow
    ? {
        title: i18nRow.title,
        description: i18nRow.description,
        content: i18nRow.content,
        metaKeywords: i18nRow.metaKeywords,
      }
    : {};

  const unsupported: string[] = [];
  for (const [field, after] of Object.entries(changeEntries)) {
    if (POST_LEVEL_FIELDS.has(field)) {
      fieldDiffs[field] = {
        before: postBefore[field] ?? null,
        after,
      };
    } else if (I18N_FIELDS.has(field)) {
      fieldDiffs[field] = {
        before: i18nBefore[field] ?? null,
        after,
      };
    } else {
      unsupported.push(field);
    }
  }

  if (unsupported.length > 0) {
    return audit(
      ctx,
      "propose_change_to_published_post",
      { postId },
      {
        ok: false,
        error: `Unsupported change fields: ${unsupported.join(", ")}`,
      }
    );
  }

  if (Object.keys(fieldDiffs).length === 0) {
    return audit(
      ctx,
      "propose_change_to_published_post",
      { postId },
      {
        ok: false,
        error: "No valid changes provided",
      }
    );
  }

  const hasI18nChange = Object.keys(fieldDiffs).some(f => I18N_FIELDS.has(f));
  if (hasI18nChange && !locale) {
    return audit(
      ctx,
      "propose_change_to_published_post",
      { postId },
      {
        ok: false,
        error: "locale is required when proposing translation field changes",
      }
    );
  }

  // New translation rows need complete content at proposal time
  if (hasI18nChange && locale && !i18nRow) {
    const title = fieldDiffs.title?.after;
    const description = fieldDiffs.description?.after;
    const content = fieldDiffs.content?.after;
    if (
      title == null ||
      String(title) === "" ||
      description == null ||
      String(description) === "" ||
      content == null ||
      String(content) === ""
    ) {
      return audit(
        ctx,
        "propose_change_to_published_post",
        { postId, locale },
        {
          ok: false,
          error:
            "Creating a translation requires title, description, and content in changes",
        }
      );
    }
  }

  const [revision] = await db
    .insert(blogPostPendingRevisions)
    .values({
      postId,
      locale: locale ?? null,
      fieldDiffs: JSON.stringify(fieldDiffs),
      authorMachineId: ctx.machineId,
      reason: asString(args.reason) ?? null,
      status: "pending",
    })
    .returning({ id: blogPostPendingRevisions.id });

  return audit(
    ctx,
    "propose_change_to_published_post",
    { postId, revisionId: revision?.id },
    {
      ok: true,
      data: {
        revisionId: revision?.id,
        postId,
        status: "pending",
        liveUnchanged: true,
      },
    }
  );
}

async function getPreviewUrl(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const locale = asString(args.locale) ?? "en";
  const id = asNumber(args.id);
  const slug = asString(args.slug);
  if (!id && !slug) {
    return audit(
      ctx,
      "get_preview_url",
      {},
      {
        ok: false,
        error: "id or slug is required",
      }
    );
  }

  const db = getDb();
  let postRows;
  if (id) {
    postRows = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.id, id))
      .limit(1);
  } else {
    postRows = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.slug, slug ?? ""))
      .limit(1);
  }
  const [post] = postRows;

  if (!post) {
    return audit(
      ctx,
      "get_preview_url",
      { id, slug },
      {
        ok: false,
        error: "Blog post not found",
      }
    );
  }

  return audit(
    ctx,
    "get_preview_url",
    { id: post.id },
    {
      ok: true,
      data: {
        publicUrl: `${PUBLIC_SITE_BASE}/${locale}/blog/${post.slug}`,
        approvalsUrl: `${ADMIN_SITE_BASE}/approvals`,
        adminBlogUrl: `${ADMIN_SITE_BASE}/blog-posts?search=${encodeURIComponent(post.slug)}`,
        isPublished: post.isPublished,
        note: post.isPublished
          ? "Post is live on the public site."
          : "Draft is not public or in sitemaps until a human approves it on /approvals.",
      },
    }
  );
}

export async function callMcpTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolCallContext
): Promise<ToolCallResult> {
  switch (name as McpToolName) {
    case "list_blog_posts":
      return listBlogPosts(ctx, args);
    case "get_blog_post":
      return getBlogPost(ctx, args);
    case "list_tags":
      return listTags(ctx);
    case "get_country":
      return getCountry(ctx, args);
    case "get_visa_type":
      return getVisaType(ctx, args);
    case "create_blog_draft":
      return createBlogDraft(ctx, args);
    case "update_blog_draft":
      return updateBlogDraft(ctx, args);
    case "propose_change_to_published_post":
      return proposeChangeToPublishedPost(ctx, args);
    case "publish_post":
      return publishPost(ctx, args);
    case "unpublish_post":
      return unpublishPost(ctx, args);
    case "propose_change_to_country":
      return proposeChangeToCountry(ctx, args);
    case "propose_change_to_visa_type":
      return proposeChangeToVisaType(ctx, args);
    case "create_visa_type_draft":
      return createVisaTypeDraft(ctx, args);
    case "publish_country_revision":
      return publishCountryRevision(ctx, args);
    case "publish_visa_revision":
      return publishVisaRevision(ctx, args);
    case "rollback_country_revision":
      return rollbackCountryRevision(ctx, args);
    case "rollback_visa_revision":
      return rollbackVisaRevision(ctx, args);
    case "get_preview_url":
      return getPreviewUrl(ctx, args);
    default:
      return { ok: false, error: `Tool '${name}' not found` };
  }
}

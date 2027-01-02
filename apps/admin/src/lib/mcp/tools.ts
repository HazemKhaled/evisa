import {
  and,
  blogPosts,
  blogPostsI18n,
  blogPostTags,
  blogTags,
  blogTagsI18n,
  countries,
  countriesI18n,
  eq,
  forEachChunk,
  getDb,
  inArray,
  isNull,
  like,
  type NewBlogPost,
  type NewBlogPostI18n,
  type NewCountry,
  type NewCountryI18n,
  type NewVisaEligibility,
  type NewVisaEligibilityI18n,
  type NewVisaType,
  type NewVisaTypeI18n,
  or,
  rowsPerD1Statement,
  visaEligibility,
  visaEligibilityI18n,
  visaTypes,
  visaTypesI18n,
} from "@repo/database";

import {
  invalidatePublicBlog,
  invalidatePublicDestinations,
  invalidatePublicVisaTypes,
  purgeBlogPostIncrementalCache,
  purgePublicSiteIncrementalCache,
} from "@/lib/public-site-cache";
import {
  approveProposal,
  getProposalCounts,
  listPendingProposals,
  ProposalError,
  rejectProposal,
} from "@/lib/visa-proposals";

import { logMcpAudit } from "./audit";
import {
  formatViolations,
  lintArticle,
  partitionLocalesByChange,
} from "./content-lint";
import {
  findEnglishSectionHeadings,
  logEnglishSectionHeadings,
} from "./content-warnings";
import { type McpToolName } from "./tool-defs";

/**
 * Purge the public site's page cache and expire its blog tags for one post.
 *
 * Runs on every post mutation: the website caches the blog list for 24h under
 * its own build id, so without this a save leaves the list pages (and the home
 * page strip) showing the previous rows.
 */
interface CachePurgeOutcome {
  ok: boolean;
  error?: string;
}

async function purgeBlogCachesForPost(
  slug: string
): Promise<CachePurgeOutcome> {
  try {
    const result = await purgeBlogPostIncrementalCache(slug);
    if (result && result.success === false) {
      return { ok: false, error: result.error ?? "cache purge failed" };
    }
    return { ok: true };
  } catch (error) {
    console.error("Blog cache purge failed:", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * The write is committed either way, so the result stays `ok: true`; the field
 * tells the calling agent the public site may still serve the previous page.
 * Without it a failed purge is indistinguishable from a successful one, and
 * with a week-long cache the difference is a week of stale visa data.
 */
function cachePurgeField(outcome: CachePurgeOutcome): {
  cachePurgeFailed?: true;
  cachePurgeError?: string;
} {
  return outcome.ok
    ? {}
    : { cachePurgeFailed: true, cachePurgeError: outcome.error };
}

export interface ToolCallContext {
  /** Verified caller identity: the Clerk user id behind the OAuth token. */
  actor: string;
  /**
   * Set only for service-token callers: the tool names that token may call.
   * `undefined` means the caller is not a service token (Clerk) and is not
   * restricted here; an empty array allows nothing.
   */
  allowedTools?: readonly string[];
}

export interface ToolCallResult {
  ok: boolean;
  data?: unknown;
  error?: string;
  /** The caller may not run this tool at all; the route answers 403. */
  forbidden?: boolean;
}

/**
 * One place decides whether a tool may run: the dispatch point below.
 * A Clerk caller carries no `allowedTools` and reaches everything it reached
 * before; a service token is limited to the names in its row.
 */
export function isToolAllowed(
  name: string,
  allowedTools: readonly string[] | undefined
): boolean {
  if (allowedTools === undefined) return true;
  return allowedTools.includes(name);
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function parseSourceUrl(
  value: unknown
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") {
    return { ok: false, error: "sourceUrl must be a string" };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "sourceUrl must be a valid URL" };
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "sourceUrl must be an http or https URL" };
  }
  return { ok: true, value: trimmed };
}

/**
 * Verification date as the caller supplies it - the date the page was read,
 * never the time the tool ran.
 */
function parseVerifiedAt(
  value: unknown
): { ok: true; value: Date | null } | { ok: false; error: string } {
  if (value === undefined || value === null) return { ok: true, value: null };
  if (typeof value !== "string") {
    return { ok: false, error: "lastVerifiedAt must be an ISO date string" };
  }
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: "lastVerifiedAt must be a valid date" };
  }
  return { ok: true, value: parsed };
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

/**
 * A number that may legitimately be unknown. `null` is a value (the column is
 * nullable and HAZ-89 forbids placeholder numbers), so it must survive parsing
 * instead of collapsing into `undefined`, which means "not provided".
 */
interface ParsedNumber {
  ok: boolean;
  value?: number | null;
  error?: string;
}

function parseNullableNumber(value: unknown, field: string): ParsedNumber {
  if (value === null) return { ok: true, value: null };
  const parsed = asNumber(value);
  if (parsed === undefined) {
    return { ok: false, error: `${field} must be a number or null` };
  }
  return { ok: true, value: parsed };
}

interface ParsedTimestamp {
  ok: boolean;
  value?: Date | null;
  error?: string;
}

function parseNullableTimestamp(
  value: unknown,
  field: string
): ParsedTimestamp {
  if (value === null) return { ok: true, value: null };
  const raw = asString(value);
  if (raw === undefined) {
    return { ok: false, error: `${field} must be an ISO date string or null` };
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: `${field} is not a valid date` };
  }
  return { ok: true, value: parsed };
}

interface ParsedUrl {
  ok: boolean;
  value?: string | null;
  error?: string;
}

function parseNullableUrl(value: unknown, field: string): ParsedUrl {
  if (value === null) return { ok: true, value: null };
  const raw = asString(value);
  if (raw === undefined) {
    return { ok: false, error: `${field} must be an http(s) URL or null` };
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, error: `${field} must be an http(s) URL or null` };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: `${field} must be an http(s) URL or null` };
  }
}

function audit(
  ctx: ToolCallContext,
  tool: McpToolName,
  entity: string,
  id: string | number | null | undefined,
  result: ToolCallResult
): ToolCallResult {
  logMcpAudit({
    actor: ctx.actor,
    tool,
    entity,
    id,
    result: result.ok ? "ok" : "error",
    error: result.error,
  });
  return result;
}

/**
 * Records English section headings written into a non-English locale. The write
 * is not changed: this only makes the next run of the caller visible in the
 * audit log, with the tool, the post, the locale and the headings found.
 */
function warnOnEnglishHeadings(
  ctx: ToolCallContext,
  tool: McpToolName,
  postId: number,
  items: { locale: string; content: string }[]
): void {
  for (const item of items) {
    const headings = findEnglishSectionHeadings(item.content, item.locale);
    if (headings.length === 0) continue;
    logEnglishSectionHeadings({
      actor: ctx.actor,
      tool,
      postId,
      locale: item.locale,
      headings,
    });
  }
}

/**
 * Log the content-lint findings for the locales about to be written. A draft is
 * allowed to be messy; `publish_blog_post` is where a violation blocks.
 */
function warnOnContentLint(
  ctx: ToolCallContext,
  tool: McpToolName,
  postId: number,
  items: {
    locale: string;
    title?: string;
    description?: string;
    content: string;
  }[]
): void {
  for (const item of items) {
    const violations = lintArticle({
      locale: item.locale,
      title: item.title,
      description: item.description,
      content: item.content,
    });
    if (violations.length === 0) continue;
    console.warn(
      JSON.stringify({
        type: "mcp_content_lint",
        actor: ctx.actor,
        tool,
        postId,
        locale: item.locale,
        violations,
      })
    );
  }
}

function parseCountryI18n(value: unknown):
  | {
      ok: true;
      items: {
        locale: string;
        name: string;
        name_long?: string;
        about?: string;
      }[];
    }
  | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, error: "i18n[] is required" };
  }
  const items: {
    locale: string;
    name: string;
    name_long?: string;
    about?: string;
  }[] = [];
  const locales = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: "i18n entries must be objects" };
    }
    const item = raw as Record<string, unknown>;
    const locale = asString(item.locale);
    const name = asString(item.name);
    if (!locale || !name) {
      return { ok: false, error: "each i18n entry requires locale and name" };
    }
    if (locales.has(locale)) {
      return { ok: false, error: `duplicate i18n locale: ${locale}` };
    }
    locales.add(locale);
    items.push({
      locale,
      name,
      name_long: asString(item.name_long),
      about: asString(item.about),
    });
  }
  return { ok: true, items };
}

type LocalizedTextWrite =
  | { ok: true; mode: "english"; values: string[] }
  | {
      ok: true;
      mode: "localized";
      values: { locale: string; texts: string[] }[];
    }
  | { ok: false; error: string };

/**
 * `requirements` and `documents` accept either the historical flat string[]
 * (English, written to the base row) or `{ locale, text }` objects, which write
 * one locale's sentences to `visa_types_i18n` and never touch the base row.
 * Mixing the two shapes is rejected rather than guessed at.
 */
function parseLocalizedTextArray(
  value: unknown,
  field: string
): LocalizedTextWrite {
  if (!Array.isArray(value)) {
    return { ok: false, error: `${field} must be an array` };
  }
  const kinds = new Set<string>();
  for (const raw of value) {
    if (typeof raw === "string") kinds.add("string");
    else if (raw && typeof raw === "object") kinds.add("object");
    else
      return {
        ok: false,
        error: `${field} entries must be strings or { locale, text } objects`,
      };
  }
  if (kinds.size > 1) {
    return {
      ok: false,
      error: `${field} cannot mix plain strings and { locale, text } objects`,
    };
  }
  if (kinds.has("string")) {
    const values = value.map(v => asString(v) ?? "");
    if (values.some(v => !v)) {
      return { ok: false, error: `${field} entries must be non-empty strings` };
    }
    return { ok: true, mode: "english", values };
  }
  const byLocale = new Map<string, string[]>();
  for (const raw of value) {
    const item = raw as Record<string, unknown>;
    const locale = asString(item.locale);
    const text = asString(item.text);
    if (!locale || !text) {
      return {
        ok: false,
        error: `each ${field} entry requires locale and text`,
      };
    }
    const valid = validateLocale(locale);
    if (!valid.ok) return { ok: false, error: valid.error };
    const list = byLocale.get(locale) ?? [];
    list.push(text);
    byLocale.set(locale, list);
  }
  return {
    ok: true,
    mode: "localized",
    values: [...byLocale].map(([locale, texts]) => ({ locale, texts })),
  };
}

function parseVisaI18n(value: unknown):
  | {
      ok: true;
      items: { locale: string; name: string; description?: string }[];
    }
  | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, error: "i18n[] is required" };
  }
  const items: { locale: string; name: string; description?: string }[] = [];
  const locales = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: "i18n entries must be objects" };
    }
    const item = raw as Record<string, unknown>;
    const locale = asString(item.locale);
    const name = asString(item.name);
    if (!locale || !name) {
      return { ok: false, error: "each i18n entry requires locale and name" };
    }
    if (locales.has(locale)) {
      return { ok: false, error: `duplicate i18n locale: ${locale}` };
    }
    locales.add(locale);
    items.push({
      locale,
      name,
      description: asString(item.description),
    });
  }
  return { ok: true, items };
}

function parseBlogI18n(value: unknown):
  | {
      ok: true;
      items: {
        locale: string;
        title: string;
        description: string;
        content: string;
        metaKeywords?: string;
      }[];
    }
  | { ok: false; error: string } {
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, error: "i18n[] is required" };
  }
  const items: {
    locale: string;
    title: string;
    description: string;
    content: string;
    metaKeywords?: string;
  }[] = [];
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

function parseEligibilityI18n(
  value: unknown
):
  | { ok: true; items: { locale: string; notes?: string }[] }
  | { ok: false; error: string } {
  if (value === undefined) return { ok: true, items: [] };
  if (!Array.isArray(value)) {
    return { ok: false, error: "i18n must be an array when provided" };
  }
  const items: { locale: string; notes?: string }[] = [];
  const locales = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: "i18n entries must be objects" };
    }
    const item = raw as Record<string, unknown>;
    const locale = asString(item.locale);
    if (!locale) {
      return { ok: false, error: "each i18n entry requires locale" };
    }
    if (locales.has(locale)) {
      return { ok: false, error: `duplicate i18n locale: ${locale}` };
    }
    locales.add(locale);
    items.push({ locale, notes: asString(item.notes) });
  }
  return { ok: true, items };
}

async function listCountries(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const db = getDb();
  const search = asString(args.search);
  const limit = Math.min(asNumber(args.limit) ?? 100, 500);
  const conditions = [isNull(countries.deletedAt)];
  if (search) {
    const filter = or(
      eq(countries.code, search.toUpperCase()),
      eq(countries.continent, search),
      eq(countries.region, search)
    );
    if (filter) conditions.push(filter);
  }
  const rows = await db
    .select()
    .from(countries)
    .where(and(...conditions))
    .orderBy(countries.code)
    .limit(limit);
  return audit(ctx, "list_countries", "country", null, {
    ok: true,
    data: rows,
  });
}

async function getCountry(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const code = asString(args.code)?.toUpperCase();
  if (!code) {
    return audit(ctx, "get_country", "country", null, {
      ok: false,
      error: "code is required",
    });
  }
  const db = getDb();
  const [country] = await db
    .select()
    .from(countries)
    .where(and(eq(countries.code, code), isNull(countries.deletedAt)))
    .limit(1);
  if (!country) {
    return audit(ctx, "get_country", "country", code, {
      ok: false,
      error: "Country not found",
    });
  }
  const i18n = await db
    .select()
    .from(countriesI18n)
    .where(eq(countriesI18n.countryCode, code));
  return audit(ctx, "get_country", "country", code, {
    ok: true,
    data: { country, i18n },
  });
}

async function createCountry(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const code = asString(args.code)?.toUpperCase();
  const continent = asString(args.continent);
  const i18n = parseCountryI18n(args.i18n);
  if (!code || !continent) {
    return audit(ctx, "create_country", "country", code, {
      ok: false,
      error: "code and continent are required",
    });
  }
  if (!i18n.ok) {
    return audit(ctx, "create_country", "country", code, {
      ok: false,
      error: i18n.error,
    });
  }

  const db = getDb();
  const row: NewCountry = {
    code,
    continent,
    region: asString(args.region) ?? null,
    heroImage: asString(args.heroImage) ?? null,
    isActive: asBoolean(args.isActive) ?? true,
  };
  await db.insert(countries).values(row);
  const i18nRecords: NewCountryI18n[] = i18n.items.map(item => ({
    countryCode: code,
    locale: item.locale,
    name: item.name,
    name_long: item.name_long ?? null,
    about: item.about ?? null,
  }));
  await db.insert(countriesI18n).values(i18nRecords);
  invalidatePublicDestinations();
  return audit(ctx, "create_country", "country", code, {
    ok: true,
    data: { code },
  });
}

async function updateCountry(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const code = asString(args.code)?.toUpperCase();
  if (!code) {
    return audit(ctx, "update_country", "country", null, {
      ok: false,
      error: "code is required",
    });
  }
  const db = getDb();
  const [existing] = await db
    .select()
    .from(countries)
    .where(and(eq(countries.code, code), isNull(countries.deletedAt)))
    .limit(1);
  if (!existing) {
    return audit(ctx, "update_country", "country", code, {
      ok: false,
      error: "Country not found",
    });
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (args.continent !== undefined) {
    const continent = asString(args.continent);
    if (!continent) {
      return audit(ctx, "update_country", "country", code, {
        ok: false,
        error: "continent cannot be empty",
      });
    }
    patch.continent = continent;
  }
  if (args.region !== undefined) patch.region = asString(args.region) ?? null;
  if (args.heroImage !== undefined) {
    patch.heroImage = asString(args.heroImage) ?? null;
  }
  if (args.isActive !== undefined) {
    patch.isActive = asBoolean(args.isActive) ?? existing.isActive;
  }

  await db.update(countries).set(patch).where(eq(countries.code, code));

  if (args.i18n !== undefined) {
    const i18n = parseCountryI18n(args.i18n);
    if (!i18n.ok) {
      return audit(ctx, "update_country", "country", code, {
        ok: false,
        error: i18n.error,
      });
    }
    await db.delete(countriesI18n).where(eq(countriesI18n.countryCode, code));
    await db.insert(countriesI18n).values(
      i18n.items.map(item => ({
        countryCode: code,
        locale: item.locale,
        name: item.name,
        name_long: item.name_long ?? null,
        about: item.about ?? null,
      }))
    );
  }

  invalidatePublicDestinations();
  return audit(ctx, "update_country", "country", code, {
    ok: true,
    data: { code },
  });
}

async function deleteCountry(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const code = asString(args.code)?.toUpperCase();
  if (!code) {
    return audit(ctx, "delete_country", "country", null, {
      ok: false,
      error: "code is required",
    });
  }
  const db = getDb();
  const [existing] = await db
    .select()
    .from(countries)
    .where(and(eq(countries.code, code), isNull(countries.deletedAt)))
    .limit(1);
  if (!existing) {
    return audit(ctx, "delete_country", "country", code, {
      ok: false,
      error: "Country not found or already retired",
    });
  }

  const now = new Date();
  await db
    .update(countries)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(countries.code, code));

  invalidatePublicDestinations();
  return audit(ctx, "delete_country", "country", code, {
    ok: true,
    data: { code, deletedAt: now.toISOString() },
  });
}

async function listVisaTypes(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const db = getDb();
  const search = asString(args.search);
  const destinationCode = asString(args.destinationCode)?.toUpperCase();
  const limit = Math.min(asNumber(args.limit) ?? 100, 500);
  const conditions = [isNull(visaTypes.deletedAt)];
  if (destinationCode) {
    conditions.push(eq(visaTypes.destinationCode, destinationCode));
  }
  if (search) {
    const filter = or(
      like(visaTypes.destinationCode, `%${search.toUpperCase()}%`),
      like(visaTypes.type, `%${search}%`)
    );
    if (filter) conditions.push(filter);
  }
  const rows = await db
    .select()
    .from(visaTypes)
    .where(and(...conditions))
    .orderBy(visaTypes.destinationCode, visaTypes.type)
    .limit(limit);
  return audit(ctx, "list_visa_types", "visa_type", null, {
    ok: true,
    data: rows,
  });
}

async function getVisaType(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, "get_visa_type", "visa_type", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const [visaType] = await db
    .select()
    .from(visaTypes)
    .where(and(eq(visaTypes.id, id), isNull(visaTypes.deletedAt)))
    .limit(1);
  if (!visaType) {
    return audit(ctx, "get_visa_type", "visa_type", id, {
      ok: false,
      error: "Visa type not found",
    });
  }
  const i18n = await db
    .select()
    .from(visaTypesI18n)
    .where(eq(visaTypesI18n.visaTypeId, id));
  return audit(ctx, "get_visa_type", "visa_type", id, {
    ok: true,
    data: { visaType, i18n },
  });
}

async function createVisaType(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const destinationCode = asString(args.destinationCode)?.toUpperCase();
  const type = asString(args.type);
  const i18n = parseVisaI18n(args.i18n);
  if (!destinationCode || !type || args.fee === undefined) {
    return audit(ctx, "create_visa_type", "visa_type", null, {
      ok: false,
      error:
        "destinationCode, type, and fee are required (pass null for an unknown value)",
    });
  }
  // Duration and processing time are optional: a record without them is still
  // useful, and the card simply omits the tile. Fee stays required because the
  // "Free" badge and the affiliate gate both read it.
  const duration =
    args.duration === undefined
      ? { ok: true, value: null }
      : parseNullableNumber(args.duration, "duration");
  const processingTime =
    args.processingTime === undefined
      ? { ok: true, value: null }
      : parseNullableNumber(args.processingTime, "processingTime");
  const fee = parseNullableNumber(args.fee, "fee");
  const maxStay: ParsedNumber =
    args.maxStay === undefined
      ? { ok: true, value: null }
      : parseNullableNumber(args.maxStay, "maxStay");
  // Provenance goes through the strict parsers: a blank string means "no
  // provenance recorded" rather than an invalid value, which is what an editor
  // clearing the field sends.
  const sourceUrl = parseSourceUrl(args.sourceUrl);
  if (!sourceUrl.ok) {
    return audit(ctx, "create_visa_type", "visa_type", null, {
      ok: false,
      error: sourceUrl.error,
    });
  }
  const lastVerifiedAt = parseVerifiedAt(args.lastVerifiedAt);
  if (!lastVerifiedAt.ok) {
    return audit(ctx, "create_visa_type", "visa_type", null, {
      ok: false,
      error: lastVerifiedAt.error,
    });
  }
  const isFreeValid =
    args.isFree === undefined || asBoolean(args.isFree) !== undefined;
  const parsed: { ok: boolean; error?: string }[] = [
    duration,
    processingTime,
    fee,
    maxStay,
  ];
  const invalid = parsed.find(entry => !entry.ok);
  if (invalid) {
    return audit(ctx, "create_visa_type", "visa_type", null, {
      ok: false,
      error: invalid.error ?? "Invalid argument",
    });
  }
  if (!isFreeValid) {
    return audit(ctx, "create_visa_type", "visa_type", null, {
      ok: false,
      error: "isFree must be a boolean",
    });
  }
  if (!i18n.ok) {
    return audit(ctx, "create_visa_type", "visa_type", null, {
      ok: false,
      error: i18n.error,
    });
  }

  const db = getDb();
  const row: NewVisaType = {
    destinationCode,
    type,
    duration: duration.value ?? null,
    maxStay: maxStay.value ?? null,
    processingTime: processingTime.value ?? null,
    fee: fee.value ?? null,
    currency: asString(args.currency) ?? "USD",
    isFree: asBoolean(args.isFree) ?? false,
    sourceUrl: sourceUrl.value ?? null,
    lastVerifiedAt: lastVerifiedAt.value ?? null,
    requiresInterview: asBoolean(args.requiresInterview) ?? false,
    isMultiEntry: asBoolean(args.isMultiEntry) ?? false,
    requirements: Array.isArray(args.requirements)
      ? (args.requirements as string[])
      : null,
    documents: Array.isArray(args.documents)
      ? (args.documents as string[])
      : null,
    isActive: asBoolean(args.isActive) ?? true,
  };
  const [created] = await db
    .insert(visaTypes)
    .values(row)
    .returning({ id: visaTypes.id });
  if (!created) {
    return audit(ctx, "create_visa_type", "visa_type", null, {
      ok: false,
      error: "Failed to create visa type",
    });
  }
  const i18nRecords: NewVisaTypeI18n[] = i18n.items.map(item => ({
    visaTypeId: created.id,
    locale: item.locale,
    name: item.name,
    description: item.description ?? null,
  }));
  try {
    await db.insert(visaTypesI18n).values(i18nRecords);
  } catch (error) {
    await db.delete(visaTypes).where(eq(visaTypes.id, created.id));
    return audit(ctx, "create_visa_type", "visa_type", created.id, {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to create visa translations",
    });
  }
  invalidatePublicVisaTypes();
  return audit(ctx, "create_visa_type", "visa_type", created.id, {
    ok: true,
    data: { id: created.id },
  });
}

async function updateVisaType(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, "update_visa_type", "visa_type", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const [existing] = await db
    .select()
    .from(visaTypes)
    .where(and(eq(visaTypes.id, id), isNull(visaTypes.deletedAt)))
    .limit(1);
  if (!existing) {
    return audit(ctx, "update_visa_type", "visa_type", id, {
      ok: false,
      error: "Visa type not found",
    });
  }

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (args.destinationCode !== undefined) {
    const destinationCode = asString(args.destinationCode)?.toUpperCase();
    if (!destinationCode) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: "destinationCode cannot be empty",
      });
    }
    patch.destinationCode = destinationCode;
  }
  if (args.type !== undefined) {
    const type = asString(args.type);
    if (!type) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: "type cannot be empty",
      });
    }
    patch.type = type;
  }
  if (args.duration !== undefined) {
    const parsed = parseNullableNumber(args.duration, "duration");
    if (!parsed.ok) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: parsed.error ?? "Invalid duration",
      });
    }
    patch.duration = parsed.value;
  }
  if (args.maxStay !== undefined) {
    const parsed = parseNullableNumber(args.maxStay, "maxStay");
    if (!parsed.ok) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: parsed.error ?? "Invalid maxStay",
      });
    }
    patch.maxStay = parsed.value;
  }
  if (args.processingTime !== undefined) {
    const parsed = parseNullableNumber(args.processingTime, "processingTime");
    if (!parsed.ok) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: parsed.error ?? "Invalid processingTime",
      });
    }
    patch.processingTime = parsed.value;
  }
  if (args.fee !== undefined) {
    const parsed = parseNullableNumber(args.fee, "fee");
    if (!parsed.ok) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: parsed.error ?? "Invalid fee",
      });
    }
    patch.fee = parsed.value;
  }
  if (args.sourceUrl !== undefined) {
    const parsed = parseNullableUrl(args.sourceUrl, "sourceUrl");
    if (!parsed.ok) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: parsed.error ?? "Invalid sourceUrl",
      });
    }
    patch.sourceUrl = parsed.value;
  }
  if (args.lastVerifiedAt !== undefined) {
    const parsed = parseNullableTimestamp(
      args.lastVerifiedAt,
      "lastVerifiedAt"
    );
    if (!parsed.ok) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: parsed.error ?? "Invalid lastVerifiedAt",
      });
    }
    patch.lastVerifiedAt = parsed.value;
  }
  if (args.isFree !== undefined) {
    const parsed = asBoolean(args.isFree);
    if (parsed === undefined) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: "isFree must be a boolean",
      });
    }
    patch.isFree = parsed;
  }
  if (args.currency !== undefined) {
    patch.currency = asString(args.currency) ?? existing.currency;
  }
  if (args.requiresInterview !== undefined) {
    patch.requiresInterview = asBoolean(args.requiresInterview);
  }
  if (args.isMultiEntry !== undefined) {
    patch.isMultiEntry = asBoolean(args.isMultiEntry);
  }
  const localizedWrites: {
    field: "requirements" | "documents";
    entries: { locale: string; texts: string[] }[];
  }[] = [];
  for (const field of ["requirements", "documents"] as const) {
    if (args[field] === undefined) continue;
    const parsed = parseLocalizedTextArray(args[field], field);
    if (!parsed.ok) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: parsed.error,
      });
    }
    if (parsed.mode === "english") {
      patch[field] = parsed.values;
    } else {
      localizedWrites.push({ field, entries: parsed.values });
    }
  }
  if (args.isActive !== undefined) patch.isActive = asBoolean(args.isActive);

  await db.update(visaTypes).set(patch).where(eq(visaTypes.id, id));

  if (args.i18n !== undefined) {
    const i18n = parseVisaI18n(args.i18n);
    if (!i18n.ok) {
      return audit(ctx, "update_visa_type", "visa_type", id, {
        ok: false,
        error: i18n.error,
      });
    }
    // Replacing i18n must not silently drop localized requirement sentences
    // that this call does not carry.
    const existingRows = await db
      .select()
      .from(visaTypesI18n)
      .where(eq(visaTypesI18n.visaTypeId, id));
    const carried = new Map(
      existingRows.map(row => [
        row.locale,
        { requirements: row.requirements, documents: row.documents },
      ])
    );
    await db.delete(visaTypesI18n).where(eq(visaTypesI18n.visaTypeId, id));
    await db.insert(visaTypesI18n).values(
      i18n.items.map(item => ({
        visaTypeId: id,
        locale: item.locale,
        name: item.name,
        description: item.description ?? null,
        requirements: carried.get(item.locale)?.requirements ?? null,
        documents: carried.get(item.locale)?.documents ?? null,
      }))
    );
  }

  for (const write of localizedWrites) {
    for (const entry of write.entries) {
      const [row] = await db
        .select()
        .from(visaTypesI18n)
        .where(
          and(
            eq(visaTypesI18n.visaTypeId, id),
            eq(visaTypesI18n.locale, entry.locale)
          )
        )
        .limit(1);
      if (!row) {
        return audit(ctx, "update_visa_type", "visa_type", id, {
          ok: false,
          error: `no ${entry.locale} row for this visa type; set its localized name first so the sentences are not attached to an invented one`,
        });
      }
      await db
        .update(visaTypesI18n)
        .set({ [write.field]: entry.texts, updatedAt: new Date() })
        .where(eq(visaTypesI18n.id, row.id));
    }
  }

  invalidatePublicVisaTypes();
  return audit(ctx, "update_visa_type", "visa_type", id, {
    ok: true,
    data: {
      id,
      localized: localizedWrites.flatMap(write =>
        write.entries.map(entry => `${write.field}:${entry.locale}`)
      ),
    },
  });
}

async function deleteVisaType(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, "delete_visa_type", "visa_type", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const [existing] = await db
    .select({ id: visaTypes.id })
    .from(visaTypes)
    .where(and(eq(visaTypes.id, id), isNull(visaTypes.deletedAt)))
    .limit(1);
  if (!existing) {
    return audit(ctx, "delete_visa_type", "visa_type", id, {
      ok: false,
      error: "Visa type not found or already retired",
    });
  }

  const now = new Date();
  await db
    .update(visaTypes)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(visaTypes.id, id));

  invalidatePublicVisaTypes();
  return audit(ctx, "delete_visa_type", "visa_type", id, {
    ok: true,
    data: { id, deletedAt: now.toISOString() },
  });
}

async function listEligibility(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const db = getDb();
  const destinationCode = asString(args.destinationCode)?.toUpperCase();
  const passportCode = asString(args.passportCode)?.toUpperCase();
  const search = asString(args.search);
  const limit = Math.min(asNumber(args.limit) ?? 100, 500);
  const conditions = [isNull(visaEligibility.deletedAt)];
  if (destinationCode) {
    conditions.push(eq(visaEligibility.destinationCode, destinationCode));
  }
  if (passportCode) {
    conditions.push(eq(visaEligibility.passportCode, passportCode));
  }
  if (search) {
    const filter = or(
      like(visaEligibility.destinationCode, `%${search.toUpperCase()}%`),
      like(visaEligibility.passportCode, `%${search.toUpperCase()}%`),
      like(visaEligibility.eligibilityStatus, `%${search}%`)
    );
    if (filter) conditions.push(filter);
  }
  const rows = await db
    .select()
    .from(visaEligibility)
    .where(and(...conditions))
    .orderBy(visaEligibility.destinationCode, visaEligibility.passportCode)
    .limit(limit);
  return audit(ctx, "list_eligibility", "eligibility", null, {
    ok: true,
    data: rows,
  });
}

async function getEligibility(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, "get_eligibility", "eligibility", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const [row] = await db
    .select()
    .from(visaEligibility)
    .where(and(eq(visaEligibility.id, id), isNull(visaEligibility.deletedAt)))
    .limit(1);
  if (!row) {
    return audit(ctx, "get_eligibility", "eligibility", id, {
      ok: false,
      error: "Eligibility rule not found",
    });
  }
  const i18n = await db
    .select()
    .from(visaEligibilityI18n)
    .where(eq(visaEligibilityI18n.visaEligibilityId, id));
  return audit(ctx, "get_eligibility", "eligibility", id, {
    ok: true,
    data: { eligibility: row, i18n },
  });
}

async function createEligibility(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const destinationCode = asString(args.destinationCode)?.toUpperCase();
  const passportCode = asString(args.passportCode)?.toUpperCase();
  const visaTypeId = asNumber(args.visaTypeId);
  const eligibilityStatus = asString(args.eligibilityStatus);
  const i18n = parseEligibilityI18n(args.i18n);
  if (!destinationCode || !passportCode || !visaTypeId || !eligibilityStatus) {
    return audit(ctx, "create_eligibility", "eligibility", null, {
      ok: false,
      error:
        "destinationCode, passportCode, visaTypeId, and eligibilityStatus are required",
    });
  }
  if (!i18n.ok) {
    return audit(ctx, "create_eligibility", "eligibility", null, {
      ok: false,
      error: i18n.error,
    });
  }

  const db = getDb();
  const row: NewVisaEligibility = {
    destinationCode,
    passportCode,
    visaTypeId,
    eligibilityStatus,
    maxStayDays: asNumber(args.maxStayDays) ?? null,
    isActive: asBoolean(args.isActive) ?? true,
  };
  const [created] = await db
    .insert(visaEligibility)
    .values(row)
    .returning({ id: visaEligibility.id });
  if (!created) {
    return audit(ctx, "create_eligibility", "eligibility", null, {
      ok: false,
      error: "Failed to create eligibility rule",
    });
  }
  if (i18n.items.length > 0) {
    const i18nRecords: NewVisaEligibilityI18n[] = i18n.items.map(item => ({
      visaEligibilityId: created.id,
      locale: item.locale,
      notes: item.notes ?? null,
    }));
    await db.insert(visaEligibilityI18n).values(i18nRecords);
  }
  // A single-row write purges exactly what the bulk path purges: the public
  // pair pages carry the `visas` tag, and the person fixing one pair expects to
  // see it change without waiting out the revalidate window.
  invalidatePublicVisaTypes();
  return audit(ctx, "create_eligibility", "eligibility", created.id, {
    ok: true,
    data: { id: created.id },
  });
}

async function updateEligibility(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, "update_eligibility", "eligibility", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const [existing] = await db
    .select()
    .from(visaEligibility)
    .where(and(eq(visaEligibility.id, id), isNull(visaEligibility.deletedAt)))
    .limit(1);
  if (!existing) {
    return audit(ctx, "update_eligibility", "eligibility", id, {
      ok: false,
      error: "Eligibility rule not found",
    });
  }

  const patch: Record<string, unknown> = {
    updatedAt: new Date(),
    lastUpdated: new Date(),
  };
  if (args.destinationCode !== undefined) {
    const destinationCode = asString(args.destinationCode)?.toUpperCase();
    if (!destinationCode) {
      return audit(ctx, "update_eligibility", "eligibility", id, {
        ok: false,
        error: "destinationCode cannot be empty",
      });
    }
    patch.destinationCode = destinationCode;
  }
  if (args.passportCode !== undefined) {
    const passportCode = asString(args.passportCode)?.toUpperCase();
    if (!passportCode) {
      return audit(ctx, "update_eligibility", "eligibility", id, {
        ok: false,
        error: "passportCode cannot be empty",
      });
    }
    patch.passportCode = passportCode;
  }
  if (args.visaTypeId !== undefined)
    patch.visaTypeId = asNumber(args.visaTypeId);
  if (args.eligibilityStatus !== undefined) {
    const eligibilityStatus = asString(args.eligibilityStatus);
    if (!eligibilityStatus) {
      return audit(ctx, "update_eligibility", "eligibility", id, {
        ok: false,
        error: "eligibilityStatus cannot be empty",
      });
    }
    patch.eligibilityStatus = eligibilityStatus;
  }
  if (args.maxStayDays !== undefined) {
    patch.maxStayDays = asNumber(args.maxStayDays) ?? null;
  }
  if (args.isActive !== undefined) patch.isActive = asBoolean(args.isActive);

  await db.update(visaEligibility).set(patch).where(eq(visaEligibility.id, id));

  if (args.i18n !== undefined) {
    const i18n = parseEligibilityI18n(args.i18n);
    if (!i18n.ok) {
      return audit(ctx, "update_eligibility", "eligibility", id, {
        ok: false,
        error: i18n.error,
      });
    }
    await db
      .delete(visaEligibilityI18n)
      .where(eq(visaEligibilityI18n.visaEligibilityId, id));
    if (i18n.items.length > 0) {
      await db.insert(visaEligibilityI18n).values(
        i18n.items.map(item => ({
          visaEligibilityId: id,
          locale: item.locale,
          notes: item.notes ?? null,
        }))
      );
    }
  }

  invalidatePublicVisaTypes();
  return audit(ctx, "update_eligibility", "eligibility", id, {
    ok: true,
    data: { id },
  });
}

async function bulkCreateEligibility(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const destinationCode = asString(args.destinationCode)?.toUpperCase();
  const visaTypeId = asNumber(args.visaTypeId);
  const eligibilityStatus = asString(args.eligibilityStatus);
  const requestedCodes = Array.isArray(args.passportCodes)
    ? args.passportCodes
    : [];
  const passportCodes = [
    ...new Set(
      requestedCodes
        .map(code => asString(code)?.toUpperCase())
        .filter((code): code is string => !!code)
    ),
  ];

  if (!destinationCode || !visaTypeId || !eligibilityStatus) {
    return audit(ctx, "bulk_create_eligibility", "eligibility", null, {
      ok: false,
      error:
        "destinationCode, passportCodes, visaTypeId and eligibilityStatus are required",
    });
  }
  if (passportCodes.length === 0) {
    return audit(ctx, "bulk_create_eligibility", "eligibility", null, {
      ok: false,
      error: "passportCodes must contain at least one passport country code",
    });
  }

  const db = getDb();
  const rows: NewVisaEligibility[] = passportCodes.map(passportCode => ({
    destinationCode,
    passportCode,
    visaTypeId,
    eligibilityStatus,
    maxStayDays: asNumber(args.maxStayDays) ?? null,
    isActive: asBoolean(args.isActive) ?? true,
  }));

  const createdIds: number[] = [];
  await forEachChunk(
    rows,
    async chunk => {
      const inserted = await db
        .insert(visaEligibility)
        .values(chunk)
        .returning({ id: visaEligibility.id });
      for (const row of inserted) createdIds.push(row.id);
    },
    // destination, passport, visa type, status, max stay, isActive
    rowsPerD1Statement(6)
  );

  // One invalidation for the whole batch: N rules for one destination produce
  // the same cache entries, so N purges would only repeat the same work.
  invalidatePublicVisaTypes();
  return audit(ctx, "bulk_create_eligibility", "eligibility", null, {
    ok: true,
    data: {
      created: createdIds.length,
      ids: createdIds,
      destinationCode,
      passportCodes,
    },
  });
}

async function deleteEligibility(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const requestedIds = Array.isArray(args.ids) ? args.ids : [];
  const ids = [
    ...new Set(
      requestedIds
        .map(asNumber)
        .filter((id): id is number => !!id && Number.isFinite(id) && id > 0)
    ),
  ];
  if (ids.length === 0) {
    return audit(ctx, "delete_eligibility", "eligibility", null, {
      ok: false,
      error: "ids must be a non-empty array of eligibility rule ids",
    });
  }

  const db = getDb();
  // Read first so the answer can say what was actually retired: an id that was
  // never there, or one retired by an earlier call, must not be reported as
  // deleted.
  const found: number[] = [];
  const idsPerStatement = rowsPerD1Statement(1);
  for (let index = 0; index < ids.length; index += idsPerStatement) {
    const chunk = ids.slice(index, index + idsPerStatement);
    const rows = await db
      .select({ id: visaEligibility.id })
      .from(visaEligibility)
      .where(
        and(
          inArray(visaEligibility.id, chunk),
          isNull(visaEligibility.deletedAt)
        )
      );
    for (const row of rows) found.push(row.id);
  }

  if (found.length === 0) {
    return audit(ctx, "delete_eligibility", "eligibility", ids.join(","), {
      ok: false,
      error:
        "No matching eligibility rules: every id is unknown or already retired",
    });
  }

  const now = new Date();
  await forEachChunk(
    found,
    chunk =>
      db
        .update(visaEligibility)
        .set({ deletedAt: now, updatedAt: now })
        .where(inArray(visaEligibility.id, chunk)),
    rowsPerD1Statement(2)
  );

  invalidatePublicVisaTypes();
  return audit(
    ctx,
    "delete_eligibility",
    "eligibility",
    found.length === 1 ? found[0] : found.join(","),
    {
      ok: true,
      data: {
        deleted: found.length,
        ids: found,
        missing: ids.filter(id => !found.includes(id)),
      },
    }
  );
}

async function listBlogPosts(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const db = getDb();
  const published = asBoolean(args.published);
  const search = asString(args.search);
  const limit = Math.min(asNumber(args.limit) ?? 50, 200);
  const conditions = [isNull(blogPosts.deletedAt)];
  if (published !== undefined) {
    conditions.push(eq(blogPosts.isPublished, published));
  }
  if (search) {
    const filter = or(
      like(blogPosts.slug, `%${search}%`),
      like(blogPosts.author, `%${search}%`),
      like(blogPosts.destinations, `%${search}%`)
    );
    if (filter) conditions.push(filter);
  }
  const rows = await db
    .select()
    .from(blogPosts)
    .where(and(...conditions))
    .orderBy(blogPosts.publishedAt)
    .limit(limit);
  return audit(ctx, "list_blog_posts", "blog_post", null, {
    ok: true,
    data: rows,
  });
}

async function getBlogPost(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  const slug = asString(args.slug);
  if (!id && !slug) {
    return audit(ctx, "get_blog_post", "blog_post", null, {
      ok: false,
      error: "id or slug is required",
    });
  }
  const db = getDb();
  const [post] = id
    ? await db
        .select()
        .from(blogPosts)
        .where(and(eq(blogPosts.id, id), isNull(blogPosts.deletedAt)))
        .limit(1)
    : await db
        .select()
        .from(blogPosts)
        .where(and(eq(blogPosts.slug, slug ?? ""), isNull(blogPosts.deletedAt)))
        .limit(1);
  if (!post) {
    return audit(ctx, "get_blog_post", "blog_post", id ?? slug, {
      ok: false,
      error: "Blog post not found",
    });
  }
  const i18n = await db
    .select()
    .from(blogPostsI18n)
    .where(eq(blogPostsI18n.postId, post.id));
  const tags = await db
    .select()
    .from(blogPostTags)
    .where(eq(blogPostTags.postId, post.id));
  return audit(ctx, "get_blog_post", "blog_post", post.id, {
    ok: true,
    data: { post, i18n, tagIds: tags.map(t => t.tagId) },
  });
}

async function createBlogPost(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const slug = asString(args.slug);
  const author = asString(args.author);
  const i18n = parseBlogI18n(args.i18n);
  if (!slug || !author) {
    return audit(ctx, "create_blog_post", "blog_post", null, {
      ok: false,
      error: "slug and author are required",
    });
  }
  if (!i18n.ok) {
    return audit(ctx, "create_blog_post", "blog_post", null, {
      ok: false,
      error: i18n.error,
    });
  }

  // Require at least 'en' locale
  const hasEnLocale = i18n.items.some(item => item.locale === "en");
  if (!hasEnLocale) {
    return audit(ctx, "create_blog_post", "blog_post", null, {
      ok: false,
      error:
        "At least 'en' locale is required in i18n. Use upsert_blog_post_locale to add other locales.",
    });
  }

  // Validate total payload size (~100 KB for all locales)
  const totalSize = i18n.items.reduce((sum, item) => {
    return (
      sum +
      (item.title?.length ?? 0) +
      (item.description?.length ?? 0) +
      (item.content?.length ?? 0) +
      (item.metaKeywords?.length ?? 0)
    );
  }, 0);
  // ~100 KB limit (102400 chars as rough estimate for UTF-8)
  if (totalSize > 102400) {
    return audit(ctx, "create_blog_post", "blog_post", null, {
      ok: false,
      error:
        "Total i18n payload exceeds ~100 KB limit. Use upsert_blog_post_locale to add locales individually.",
    });
  }

  // Validate each locale content size
  for (const item of i18n.items) {
    const contentCheck = validateLocaleContent(
      item.title,
      item.description,
      item.content,
      item.metaKeywords
    );
    if (!contentCheck.ok) {
      return audit(ctx, "create_blog_post", "blog_post", null, {
        ok: false,
        error: `Locale '${item.locale}': ${contentCheck.error}`,
      });
    }
  }

  const publishedAtRaw = asString(args.publishedAt);
  const publishedAt = publishedAtRaw ? new Date(publishedAtRaw) : new Date();
  const db = getDb();
  const row: NewBlogPost = {
    slug,
    author,
    destinations: asString(args.destinations) ?? null,
    passports: asString(args.passports) ?? null,
    image: asString(args.image) ?? null,
    publishedAt,
    isPublished: asBoolean(args.isPublished) ?? false,
  };
  const [created] = await db
    .insert(blogPosts)
    .values(row)
    .returning({ id: blogPosts.id, slug: blogPosts.slug });
  if (!created) {
    return audit(ctx, "create_blog_post", "blog_post", null, {
      ok: false,
      error: "Failed to create blog post",
    });
  }
  const i18nRecords: NewBlogPostI18n[] = i18n.items.map(item => ({
    postId: created.id,
    locale: item.locale,
    title: item.title,
    description: item.description,
    content: item.content,
    metaKeywords: item.metaKeywords ?? null,
  }));
  try {
    await db.insert(blogPostsI18n).values(i18nRecords);
  } catch (error) {
    // Clean up the created post if i18n insert fails
    await db.delete(blogPosts).where(eq(blogPosts.id, created.id));
    return audit(ctx, "create_blog_post", "blog_post", created.id, {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to create blog post translations",
    });
  }
  warnOnEnglishHeadings(ctx, "create_blog_post", created.id, i18n.items);
  warnOnContentLint(ctx, "create_blog_post", created.id, i18n.items);
  if (Array.isArray(args.tagIds) && args.tagIds.length > 0) {
    const tagIds = [
      ...new Set(
        (args.tagIds as unknown[]).map(asNumber).filter((n): n is number => !!n)
      ),
    ];
    if (tagIds.length > 0) {
      await forEachChunk(
        tagIds.map(tagId => ({ postId: created.id, tagId })),
        chunk => db.insert(blogPostTags).values(chunk),
        rowsPerD1Statement(2)
      );
    }
  }
  invalidatePublicBlog();
  const purge = await purgeBlogCachesForPost(slug);
  return audit(ctx, "create_blog_post", "blog_post", created.id, {
    ok: true,
    data: {
      id: created.id,
      isPublished: row.isPublished,
      ...cachePurgeField(purge),
    },
  });
}

// Valid locales for blog posts
const VALID_LOCALES = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"] as const;

function validateLocale(
  locale: string
): { ok: true } | { ok: false; error: string } {
  if (!VALID_LOCALES.includes(locale as (typeof VALID_LOCALES)[number])) {
    return {
      ok: false,
      error: `Invalid locale: '${locale}'. Must be one of: ${VALID_LOCALES.join(", ")}`,
    };
  }
  return { ok: true };
}

function validateLocaleContent(
  title: string,
  description: string,
  content: string,
  metaKeywords?: string
): { ok: true } | { ok: false; error: string } {
  if (title.length > 255) {
    return { ok: false, error: "title exceeds 255 characters" };
  }
  if (description.length > 500) {
    return { ok: false, error: "description exceeds 500 characters" };
  }
  // ~50 KB limit for content (51200 chars as rough estimate for UTF-8)
  if (content.length > 51200) {
    return { ok: false, error: "content exceeds ~50 KB limit" };
  }
  if (metaKeywords && metaKeywords.length > 500) {
    return { ok: false, error: "metaKeywords exceeds 500 characters" };
  }
  return { ok: true };
}

async function upsertBlogPostLocale(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const postId = asNumber(args.postId);
  const locale = asString(args.locale);
  const title = asString(args.title);
  const description = asString(args.description);
  const content = asString(args.content);
  const metaKeywords = asString(args.metaKeywords);

  if (!postId) {
    return audit(ctx, "upsert_blog_post_locale", "blog_post_locale", null, {
      ok: false,
      error: "postId is required",
    });
  }
  if (!locale) {
    return audit(ctx, "upsert_blog_post_locale", "blog_post_locale", postId, {
      ok: false,
      error: "locale is required",
    });
  }
  if (!title || !description || !content) {
    return audit(ctx, "upsert_blog_post_locale", "blog_post_locale", postId, {
      ok: false,
      error: "title, description, and content are required",
    });
  }

  const localeCheck = validateLocale(locale);
  if (!localeCheck.ok) {
    return audit(ctx, "upsert_blog_post_locale", "blog_post_locale", postId, {
      ok: false,
      error: localeCheck.error,
    });
  }

  const contentCheck = validateLocaleContent(
    title,
    description,
    content,
    metaKeywords
  );
  if (!contentCheck.ok) {
    return audit(ctx, "upsert_blog_post_locale", "blog_post_locale", postId, {
      ok: false,
      error: contentCheck.error,
    });
  }

  const db = getDb();

  // Check if post exists
  const [existingPost] = await db
    .select()
    .from(blogPosts)
    .where(and(eq(blogPosts.id, postId), isNull(blogPosts.deletedAt)))
    .limit(1);

  if (!existingPost) {
    return audit(ctx, "upsert_blog_post_locale", "blog_post_locale", postId, {
      ok: false,
      error: "Blog post not found",
    });
  }

  // What this locale said before the write, so `updatedAt` can mean "the text
  // changed" instead of "somebody called a tool".
  const [previousLocale] = await db
    .select({
      title: blogPostsI18n.title,
      description: blogPostsI18n.description,
      content: blogPostsI18n.content,
      metaKeywords: blogPostsI18n.metaKeywords,
    })
    .from(blogPostsI18n)
    .where(
      and(eq(blogPostsI18n.postId, postId), eq(blogPostsI18n.locale, locale))
    )
    .limit(1);

  // Upsert the locale
  const i18nRecord: NewBlogPostI18n = {
    postId,
    locale,
    title,
    description,
    content,
    metaKeywords: metaKeywords ?? null,
  };

  try {
    await db
      .insert(blogPostsI18n)
      .values(i18nRecord)
      .onConflictDoUpdate({
        target: [blogPostsI18n.postId, blogPostsI18n.locale],
        set: {
          title,
          description,
          content,
          metaKeywords: metaKeywords ?? null,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    return audit(ctx, "upsert_blog_post_locale", "blog_post_locale", postId, {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to upsert blog post locale",
    });
  }

  const localeChanged =
    !previousLocale ||
    previousLocale.title !== title ||
    previousLocale.description !== description ||
    previousLocale.content !== content ||
    (previousLocale.metaKeywords ?? null) !== (metaKeywords ?? null);
  if (localeChanged) {
    await db
      .update(blogPosts)
      .set({ updatedAt: new Date() })
      .where(eq(blogPosts.id, postId));
  }

  warnOnEnglishHeadings(ctx, "upsert_blog_post_locale", postId, [
    { locale, content },
  ]);
  warnOnContentLint(ctx, "upsert_blog_post_locale", postId, [
    { locale, title, description, content },
  ]);

  // Invalidate cache for this locale's routes
  invalidatePublicBlog();

  // Purge the post page, the list pages and the public site's blog tags
  const purge = await purgeBlogCachesForPost(existingPost.slug);

  return audit(ctx, "upsert_blog_post_locale", "blog_post_locale", postId, {
    ok: true,
    data: { postId, locale, ...cachePurgeField(purge) },
  });
}

async function updateBlogPost(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, "update_blog_post", "blog_post", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const [existing] = await db
    .select()
    .from(blogPosts)
    .where(and(eq(blogPosts.id, id), isNull(blogPosts.deletedAt)))
    .limit(1);
  if (!existing) {
    return audit(ctx, "update_blog_post", "blog_post", id, {
      ok: false,
      error: "Blog post not found",
    });
  }

  const patch: Record<string, unknown> = {};
  if (args.slug !== undefined) {
    const slug = asString(args.slug);
    if (!slug) {
      return audit(ctx, "update_blog_post", "blog_post", id, {
        ok: false,
        error: "slug cannot be empty",
      });
    }
    patch.slug = slug;
  }
  if (args.author !== undefined) {
    const author = asString(args.author);
    if (!author) {
      return audit(ctx, "update_blog_post", "blog_post", id, {
        ok: false,
        error: "author cannot be empty",
      });
    }
    patch.author = author;
  }
  if (args.destinations !== undefined) {
    patch.destinations = asString(args.destinations) ?? null;
  }
  if (args.passports !== undefined) {
    patch.passports = asString(args.passports) ?? null;
  }
  if (args.image !== undefined) patch.image = asString(args.image) ?? null;
  if (args.publishedAt !== undefined) {
    const publishedAtRaw = asString(args.publishedAt);
    patch.publishedAt = publishedAtRaw
      ? new Date(publishedAtRaw)
      : existing.publishedAt;
  }
  if (args.isPublished !== undefined) {
    patch.isPublished = asBoolean(args.isPublished);
  }

  const i18n = args.i18n !== undefined ? parseBlogI18n(args.i18n) : null;
  if (i18n && !i18n.ok) {
    return audit(ctx, "update_blog_post", "blog_post", id, {
      ok: false,
      error: i18n.error,
    });
  }

  const scalarChanged = Object.entries(patch).some(([key, next]) => {
    const previous = (existing as Record<string, unknown>)[key];
    if (next instanceof Date && previous instanceof Date) {
      return next.getTime() !== previous.getTime();
    }
    return next !== previous;
  });

  let i18nChanged = false;
  if (i18n?.ok) {
    const current = await db
      .select({
        locale: blogPostsI18n.locale,
        title: blogPostsI18n.title,
        description: blogPostsI18n.description,
        content: blogPostsI18n.content,
        metaKeywords: blogPostsI18n.metaKeywords,
      })
      .from(blogPostsI18n)
      .where(eq(blogPostsI18n.postId, id));
    i18nChanged =
      current.length !== i18n.items.length ||
      i18n.items.some(item => {
        const previous = current.find(row => row.locale === item.locale);
        return (
          !previous ||
          previous.title !== item.title ||
          previous.description !== item.description ||
          previous.content !== item.content ||
          (previous.metaKeywords ?? null) !== (item.metaKeywords ?? null)
        );
      });
  }

  // Only a real edit moves the "Updated" date the article shows.
  if (scalarChanged || i18nChanged) {
    patch.updatedAt = new Date();
  }
  if (Object.keys(patch).length > 0) {
    await db.update(blogPosts).set(patch).where(eq(blogPosts.id, id));
  }

  if (i18n?.ok) {
    await db.delete(blogPostsI18n).where(eq(blogPostsI18n.postId, id));
    await db.insert(blogPostsI18n).values(
      i18n.items.map(item => ({
        postId: id,
        locale: item.locale,
        title: item.title,
        description: item.description,
        content: item.content,
        metaKeywords: item.metaKeywords ?? null,
      }))
    );
    warnOnEnglishHeadings(ctx, "update_blog_post", id, i18n.items);
    warnOnContentLint(ctx, "update_blog_post", id, i18n.items);
  }

  if (args.tagIds !== undefined) {
    await db.delete(blogPostTags).where(eq(blogPostTags.postId, id));
    if (Array.isArray(args.tagIds) && args.tagIds.length > 0) {
      const tagIds = [
        ...new Set(
          (args.tagIds as unknown[])
            .map(asNumber)
            .filter((n): n is number => !!n)
        ),
      ];
      if (tagIds.length > 0) {
        await forEachChunk(
          tagIds.map(tagId => ({ postId: id, tagId })),
          chunk => db.insert(blogPostTags).values(chunk),
          rowsPerD1Statement(2)
        );
      }
    }
  }

  invalidatePublicBlog();
  const purge = await purgeBlogCachesForPost(
    (patch.slug as string | undefined) ?? existing.slug
  );
  return audit(ctx, "update_blog_post", "blog_post", id, {
    ok: true,
    data: { id, ...cachePurgeField(purge) },
  });
}

async function deleteBlogPost(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, "delete_blog_post", "blog_post", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const [existing] = await db
    .select({ id: blogPosts.id, slug: blogPosts.slug })
    .from(blogPosts)
    .where(and(eq(blogPosts.id, id), isNull(blogPosts.deletedAt)))
    .limit(1);
  if (!existing) {
    return audit(ctx, "delete_blog_post", "blog_post", id, {
      ok: false,
      error: "Blog post not found or already retired",
    });
  }

  const now = new Date();
  await db
    .update(blogPosts)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(blogPosts.id, id));

  invalidatePublicBlog();
  const purge = await purgeBlogCachesForPost(existing.slug);
  return audit(ctx, "delete_blog_post", "blog_post", id, {
    ok: true,
    data: {
      id,
      slug: existing.slug,
      deletedAt: now.toISOString(),
      ...cachePurgeField(purge),
    },
  });
}

async function setBlogPublished(
  ctx: ToolCallContext,
  tool: "publish_blog_post" | "unpublish_blog_post",
  args: Record<string, unknown>,
  isPublished: boolean
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, tool, "blog_post", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const dryRun = isPublished && asBoolean(args.dryRun) === true;

  if (isPublished) {
    // Check that all 8 locales exist before publishing
    const i18nRows = await db
      .select({
        locale: blogPostsI18n.locale,
        title: blogPostsI18n.title,
        description: blogPostsI18n.description,
        content: blogPostsI18n.content,
        updatedAt: blogPostsI18n.updatedAt,
        lintedAt: blogPostsI18n.lintedAt,
      })
      .from(blogPostsI18n)
      .where(eq(blogPostsI18n.postId, id));
    const existingLocales = new Set(i18nRows.map(r => r.locale));
    const missingLocales = VALID_LOCALES.filter(l => !existingLocales.has(l));
    if (missingLocales.length > 0) {
      return audit(ctx, tool, "blog_post", id, {
        ok: false,
        error:
          `Cannot publish: missing ${missingLocales.length} locale(s): ${missingLocales.join(", ")}. ` +
          `All 8 locales (${VALID_LOCALES.join(", ")}) are required. ` +
          `Use upsert_blog_post_locale to add missing locales.`,
      });
    }

    // The gate. Only a locale whose text changed since it last passed can block
    // a publish; the rest are reported, so a one-line correction to an old
    // article is not held hostage by its whole backlog.
    const { changed, unchanged } = partitionLocalesByChange(i18nRows);
    const lintLocales = (rows: typeof i18nRows) =>
      rows
        .map(row => ({
          locale: row.locale,
          violations: lintArticle({
            locale: row.locale,
            title: row.title,
            description: row.description,
            content: row.content,
          }),
        }))
        .filter(entry => entry.violations.length > 0);

    const blocking = lintLocales(changed);
    const backlog = lintLocales(unchanged);

    if (backlog.length > 0) {
      console.warn(
        JSON.stringify({
          type: "mcp_content_lint_backlog",
          actor: ctx.actor,
          tool,
          postId: id,
          locales: backlog,
        })
      );
    }

    if (dryRun) {
      return audit(ctx, tool, "blog_post", id, {
        ok: true,
        data: {
          dryRun: true,
          published: false,
          changedLocales: changed.map(row => row.locale),
          blocking,
          backlog,
        },
      });
    }

    if (blocking.length > 0) {
      return audit(ctx, tool, "blog_post", id, {
        ok: false,
        error:
          `Cannot publish: content lint failed for ${blocking.length} changed locale(s).\n\n` +
          blocking
            .map(entry => formatViolations(entry.violations, entry.locale))
            .join("\n\n") +
          (backlog.length > 0
            ? `\n\n${backlog.length} unchanged locale(s) also carry violations; they are logged, not blocking.`
            : ""),
      });
    }
  }

  const stamp = new Date();
  const updated = await db
    .update(blogPosts)
    .set({ isPublished, updatedAt: stamp })
    .where(
      and(
        eq(blogPosts.id, id),
        isNull(blogPosts.deletedAt),
        eq(blogPosts.isPublished, !isPublished)
      )
    )
    .returning({ id: blogPosts.id, slug: blogPosts.slug });
  if (updated.length === 0) {
    return audit(ctx, tool, "blog_post", id, {
      ok: false,
      error: isPublished
        ? "Post not found or already published"
        : "Post not found or already unpublished",
    });
  }
  if (isPublished) {
    // This publish is the lint baseline for every locale: an unchanged locale
    // keeps its text, and its violations stay counted rather than blocking.
    await db
      .update(blogPostsI18n)
      .set({ lintedAt: stamp })
      .where(eq(blogPostsI18n.postId, id));
  }

  invalidatePublicBlog();
  const purge = await purgeBlogCachesForPost(updated[0].slug);
  return audit(ctx, tool, "blog_post", id, {
    ok: true,
    data: { id, isPublished, ...cachePurgeField(purge) },
  });
}

async function listTags(ctx: ToolCallContext): Promise<ToolCallResult> {
  const db = getDb();
  const rows = await db.select().from(blogTags).orderBy(blogTags.name);
  return audit(ctx, "list_tags", "tag", null, { ok: true, data: rows });
}

async function getTag(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  const slug = asString(args.slug);
  if (!id && !slug) {
    return audit(ctx, "get_tag", "tag", null, {
      ok: false,
      error: "id or slug is required",
    });
  }
  const db = getDb();
  const [tag] = id
    ? await db.select().from(blogTags).where(eq(blogTags.id, id)).limit(1)
    : await db
        .select()
        .from(blogTags)
        .where(eq(blogTags.slug, slug ?? ""))
        .limit(1);
  if (!tag) {
    return audit(ctx, "get_tag", "tag", id ?? slug, {
      ok: false,
      error: "Tag not found",
    });
  }
  return audit(ctx, "get_tag", "tag", tag.id, { ok: true, data: tag });
}

async function createTag(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const name = asString(args.name);
  const slug = asString(args.slug);
  if (!name || !slug) {
    return audit(ctx, "create_tag", "tag", null, {
      ok: false,
      error: "name and slug are required",
    });
  }
  const db = getDb();
  const [created] = await db
    .insert(blogTags)
    .values({ name, slug })
    .returning({ id: blogTags.id });
  if (!created) {
    return audit(ctx, "create_tag", "tag", null, {
      ok: false,
      error: "Failed to create tag",
    });
  }
  invalidatePublicBlog();
  return audit(ctx, "create_tag", "tag", created.id, {
    ok: true,
    data: { id: created.id, name, slug },
  });
}

async function updateTag(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const id = asNumber(args.id);
  if (!id) {
    return audit(ctx, "update_tag", "tag", null, {
      ok: false,
      error: "id is required",
    });
  }
  const db = getDb();
  const [existing] = await db
    .select()
    .from(blogTags)
    .where(eq(blogTags.id, id))
    .limit(1);
  if (!existing) {
    return audit(ctx, "update_tag", "tag", id, {
      ok: false,
      error: "Tag not found",
    });
  }
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (args.name !== undefined) {
    const name = asString(args.name);
    if (!name) {
      return audit(ctx, "update_tag", "tag", id, {
        ok: false,
        error: "name cannot be empty",
      });
    }
    patch.name = name;
  }
  if (args.slug !== undefined) {
    const slug = asString(args.slug);
    if (!slug) {
      return audit(ctx, "update_tag", "tag", id, {
        ok: false,
        error: "slug cannot be empty",
      });
    }
    patch.slug = slug;
  }
  let localesTouched: string[] = [];
  if (args.names !== undefined) {
    if (
      !args.names ||
      typeof args.names !== "object" ||
      Array.isArray(args.names)
    ) {
      return audit(ctx, "update_tag", "tag", id, {
        ok: false,
        error: "names must be an object of locale to display name",
      });
    }
    const entries = Object.entries(args.names as Record<string, unknown>);
    if (entries.length === 0) {
      return audit(ctx, "update_tag", "tag", id, {
        ok: false,
        error: "names cannot be empty",
      });
    }
    for (const [locale, raw] of entries) {
      const valid = validateLocale(locale);
      if (!valid.ok) {
        return audit(ctx, "update_tag", "tag", id, {
          ok: false,
          error: valid.error,
        });
      }
      const name = asString(raw);
      if (!name) {
        return audit(ctx, "update_tag", "tag", id, {
          ok: false,
          error: `names.${locale} cannot be empty`,
        });
      }
    }
    localesTouched = entries.map(([locale]) => locale);
  }

  await db.update(blogTags).set(patch).where(eq(blogTags.id, id));

  for (const locale of localesTouched) {
    const name =
      asString((args.names as Record<string, unknown>)[locale]) ?? "";
    const [existingName] = await db
      .select()
      .from(blogTagsI18n)
      .where(and(eq(blogTagsI18n.tagId, id), eq(blogTagsI18n.locale, locale)))
      .limit(1);
    if (existingName) {
      await db
        .update(blogTagsI18n)
        .set({ name, updatedAt: new Date() })
        .where(eq(blogTagsI18n.id, existingName.id));
    } else {
      await db.insert(blogTagsI18n).values({ tagId: id, locale, name });
    }
  }

  invalidatePublicBlog();
  return audit(ctx, "update_tag", "tag", id, {
    ok: true,
    data: { id, localized: localesTouched },
  });
}

async function revalidatePaths(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const postId = asNumber(args.postId);
  const rawPaths = args.paths;
  let paths: string[] = [];

  // Validate paths parameter
  if (rawPaths && Array.isArray(rawPaths)) {
    for (const p of rawPaths) {
      if (typeof p !== "string" || !p.trim()) {
        return audit(ctx, "revalidate_paths", "cache", null, {
          ok: false,
          error: "All paths must be non-empty strings",
        });
      }
    }
    paths = rawPaths as string[];
  } else if (rawPaths) {
    return audit(ctx, "revalidate_paths", "cache", null, {
      ok: false,
      error: "paths must be an array of strings",
    });
  }

  if (!postId && paths.length === 0) {
    return audit(ctx, "revalidate_paths", "cache", null, {
      ok: false,
      error: "postId or non-empty paths[] is required",
    });
  }

  let routesToInvalidate: string[] = [];
  let slug: string | undefined;

  if (postId) {
    const db = getDb();
    const [post] = await db
      .select({ slug: blogPosts.slug, destinations: blogPosts.destinations })
      .from(blogPosts)
      .where(eq(blogPosts.id, postId))
      .limit(1);

    if (!post) {
      return audit(ctx, "revalidate_paths", "cache", postId, {
        ok: false,
        error: "Post not found",
      });
    }

    slug = post.slug;
    const destinations = post.destinations
      ? post.destinations.split(",").map(d => d.trim())
      : [];

    routesToInvalidate = [
      "/[locale]",
      "/[locale]/blog",
      "/[locale]/blog/[slug]",
      ...destinations.flatMap(d => [
        `/[locale]/d/${d}`,
        `/[locale]/d/${d}/blog`,
      ]),
      "/sitemap.xml",
      "/sitemap-index.xml",
      "/[locale]/blog/sitemap.xml",
      "/[locale]/d/sitemap.xml",
    ];
  } else if (paths) {
    routesToInvalidate = paths;
  }

  const { revalidatePath, revalidateTag } = await import("next/cache");

  for (const route of routesToInvalidate) {
    // Only use "page" type for route patterns (dynamic segments like [locale], [slug], etc.)
    // For concrete URLs, omit the type to use the default cache mode
    const isDynamicRoute =
      route.includes("[locale]") ||
      route.includes("[slug]") ||
      route.includes("[destination]") ||
      route.includes("[visaType]");
    revalidatePath(route, isDynamicRoute ? "page" : undefined);
  }

  // Invalidate blog tag and locale-specific blog tags
  revalidateTag("blog", { expire: 0 });
  revalidateTag("countries", { expire: 0 });
  revalidateTag("destinations", { expire: 0 });
  revalidateTag("visas", { expire: 0 });
  revalidateTag("continents", { expire: 0 });

  // Also invalidate the specific slug tag for the published post (if postId provided)
  if (slug) {
    revalidateTag(`blog-${slug}`, { expire: 0 });
  }

  // Invalidate locale-specific blog tags for all supported locales
  const locales = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"];
  for (const locale of locales) {
    revalidateTag(`blog-${locale}`, { expire: 0 });
  }

  return audit(ctx, "revalidate_paths", "cache", postId ?? "custom", {
    ok: true,
    data: { invalidatedRoutes: routesToInvalidate },
  });
}

/**
 * The website refuses more than 200 paths per purge and paths over 2048
 * characters; these stay well inside that so the tool's own limits are the
 * ones a caller meets, with a message that says which path was wrong.
 */
const MAX_PUBLIC_PURGE_PATHS = 50;
const MAX_PUBLIC_PATH_LENGTH = 2048;
const MAX_PUBLIC_TAG_LENGTH = 200;
const PUBLIC_SITE_TAG_PATTERN = /^[A-Za-z0-9._:-]+$/;

/**
 * A purge target has to be a path on this site. A URL with a scheme, a
 * protocol-relative `//host` or a traversal segment names something else, so it
 * is refused here instead of being sent to the website.
 */
function parsePublicSitePath(
  value: unknown
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== "string") {
    return { ok: false, error: "paths[] must contain only strings" };
  }
  const path = value.trim();
  if (!path) {
    return { ok: false, error: "paths[] must not contain an empty path" };
  }
  if (path.length > MAX_PUBLIC_PATH_LENGTH) {
    return {
      ok: false,
      error: `paths must be at most ${MAX_PUBLIC_PATH_LENGTH} characters`,
    };
  }
  if (!path.startsWith("/") || path.startsWith("//")) {
    return {
      ok: false,
      error: `"${path}" is not a path on this site: it must start with a single /`,
    };
  }
  if (path.includes("://") || path.includes("\\")) {
    return {
      ok: false,
      error: `"${path}" is not a path on this site: it must not name a scheme or a host`,
    };
  }
  if (/[\s\u0000-\u001f\u007f]/.test(path)) {
    return {
      ok: false,
      error: `"${path}" is not a path on this site: it must not contain whitespace or control characters`,
    };
  }
  if (path.split("/").some(segment => segment === "." || segment === "..")) {
    return {
      ok: false,
      error: `"${path}" is not a path on this site: it must not contain . or .. segments`,
    };
  }
  return { ok: true, value: path };
}

function parsePublicSiteTags(
  value: unknown
): { ok: true; value: string[] } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: [] };
  if (!Array.isArray(value)) {
    return {
      ok: false,
      error: "tags must be an array of cache tag identifiers",
    };
  }
  const tags: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") {
      return { ok: false, error: "tags[] must contain only strings" };
    }
    const tag = raw.trim();
    if (!tag || tag.length > MAX_PUBLIC_TAG_LENGTH) {
      return {
        ok: false,
        error: `tags must be 1-${MAX_PUBLIC_TAG_LENGTH} characters`,
      };
    }
    if (!PUBLIC_SITE_TAG_PATTERN.test(tag)) {
      return {
        ok: false,
        error: `"${tag}" is not a cache tag identifier`,
      };
    }
    tags.push(tag);
  }
  return { ok: true, value: tags };
}

/**
 * Expire pages on the public site from this worker.
 *
 * `revalidate_paths` runs `revalidatePath`/`revalidateTag` here, so the tag
 * rows it writes carry the admin build id and the website, which reads under
 * its own build id, never sees them; the page keeps serving its cached entry.
 * This tool asks the website's `/api/cache/purge` to delete the
 * incremental-cache entry and expire the tags in the worker that owns them.
 * The shared secret is read from this worker's environment and never reaches
 * the caller.
 */
async function revalidatePublicPaths(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const rawPaths = args.paths;
  if (!Array.isArray(rawPaths) || rawPaths.length === 0) {
    return audit(ctx, "revalidate_public_paths", "cache", null, {
      ok: false,
      error: "paths[] is required: at least one path to expire",
    });
  }
  if (rawPaths.length > MAX_PUBLIC_PURGE_PATHS) {
    return audit(ctx, "revalidate_public_paths", "cache", null, {
      ok: false,
      error: `at most ${MAX_PUBLIC_PURGE_PATHS} paths may be expired in one call`,
    });
  }

  const paths: string[] = [];
  for (const raw of rawPaths) {
    const parsed = parsePublicSitePath(raw);
    if (!parsed.ok) {
      return audit(ctx, "revalidate_public_paths", "cache", null, {
        ok: false,
        error: parsed.error,
      });
    }
    paths.push(parsed.value);
  }

  const parsedTags = parsePublicSiteTags(args.tags);
  if (!parsedTags.ok) {
    return audit(ctx, "revalidate_public_paths", "cache", null, {
      ok: false,
      error: parsedTags.error,
    });
  }

  const result = await purgePublicSiteIncrementalCache(
    paths,
    ["page"],
    parsedTags.value
  );

  if (!result.success) {
    return audit(ctx, "revalidate_public_paths", "cache", null, {
      ok: false,
      error: result.error ?? "the website did not confirm the purge",
    });
  }

  // The website reports per path and per tag; a false in either is a page that
  // will not move, so it fails the call instead of hiding behind `success`.
  const failedPaths = Object.entries(result.results)
    .filter(([, deleted]) => Object.values(deleted).some(ok => ok === false))
    .map(([path]) => path);
  const revalidatedTags = result.revalidatedTags ?? {};
  const failedTags = Object.entries(revalidatedTags)
    .filter(([, ok]) => ok === false)
    .map(([tag]) => tag);

  const data = {
    paths,
    tags: parsedTags.value,
    results: result.results,
    revalidatedTags,
  };

  if (failedPaths.length > 0 || failedTags.length > 0) {
    return audit(ctx, "revalidate_public_paths", "cache", null, {
      ok: false,
      error: `the website reported ${failedPaths.length} path(s) and ${failedTags.length} tag(s) it could not expire`,
      data,
    });
  }

  return audit(ctx, "revalidate_public_paths", "cache", null, {
    ok: true,
    data,
  });
}

async function flushAllCaches(ctx: ToolCallContext): Promise<ToolCallResult> {
  const db = getDb();

  // Get all published blog posts
  const posts = await db
    .select({
      id: blogPosts.id,
      slug: blogPosts.slug,
      destinations: blogPosts.destinations,
    })
    .from(blogPosts)
    .where(and(eq(blogPosts.isPublished, true), isNull(blogPosts.deletedAt)));

  const results: {
    postId: number;
    slug: string;
    ok: boolean;
    error?: string;
  }[] = [];

  // Revalidate each post
  for (const post of posts) {
    try {
      const revalidateResult = await revalidatePaths(ctx, { postId: post.id });
      results.push({
        postId: post.id,
        slug: post.slug,
        ok: revalidateResult.ok,
        error: revalidateResult.error,
      });
    } catch (error) {
      results.push({
        postId: post.id,
        slug: post.slug,
        ok: false,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // Also invalidate global routes (blog index, tag pages, sitemaps)
  const { revalidatePath, revalidateTag } = await import("next/cache");

  const globalRoutes = [
    "/[locale]",
    "/[locale]/blog",
    "/[locale]/blog/t/[tag]",
    "/[locale]/d/[destination]/blog",
    "/sitemap.xml",
    "/sitemap-index.xml",
    "/[locale]/blog/sitemap.xml",
    "/[locale]/d/sitemap.xml",
  ];

  for (const route of globalRoutes) {
    const isDynamicRoute =
      route.includes("[locale]") ||
      route.includes("[slug]") ||
      route.includes("[destination]") ||
      route.includes("[visaType]");
    revalidatePath(route, isDynamicRoute ? "page" : undefined);
  }

  revalidateTag("blog", { expire: 0 });
  revalidateTag("countries", { expire: 0 });
  revalidateTag("destinations", { expire: 0 });
  revalidateTag("visas", { expire: 0 });
  revalidateTag("continents", { expire: 0 });

  // Invalidate locale-specific blog tags for all supported locales
  const locales = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"];
  for (const locale of locales) {
    revalidateTag(`blog-${locale}`, { expire: 0 });
  }

  const successCount = results.filter(r => r.ok).length;
  const failCount = results.filter(r => !r.ok).length;

  return audit(ctx, "flush_all_caches", "cache", null, {
    ok: failCount === 0,
    data: {
      totalPosts: posts.length,
      successCount,
      failCount,
      results,
      globalRoutesInvalidated: globalRoutes,
    },
    error:
      failCount > 0 ? `${failCount} posts failed to revalidate` : undefined,
  });
}

async function listVisaEligibilityProposals(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const queue = await listPendingProposals({
    destinationCode: asString(args.destinationCode),
    passportCode: asString(args.passportCode),
    limit: asNumber(args.limit),
  });

  return audit(
    ctx,
    "list_visa_eligibility_proposals",
    "visa_eligibility_proposal",
    null,
    {
      ok: true,
      data: queue,
    }
  );
}

async function countVisaEligibilityProposals(
  ctx: ToolCallContext
): Promise<ToolCallResult> {
  const counts = await getProposalCounts();
  return audit(
    ctx,
    "count_visa_eligibility_proposals",
    "visa_eligibility_proposal",
    null,
    { ok: true, data: counts }
  );
}

async function approveVisaEligibilityProposal(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  try {
    const decision = await approveProposal({
      id: args.id as number,
      source: args.source as "travelnow" | "riedel",
      note: asString(args.note),
      expectedVersion: args.version as number,
      actor: ctx.actor,
    });
    return audit(
      ctx,
      "approve_visa_eligibility_proposal",
      "visa_eligibility_proposal",
      decision.id,
      { ok: true, data: decision }
    );
  } catch (error) {
    return audit(
      ctx,
      "approve_visa_eligibility_proposal",
      "visa_eligibility_proposal",
      typeof args.id === "number" ? args.id : null,
      {
        ok: false,
        error:
          error instanceof ProposalError
            ? error.message
            : "Failed to approve the proposal",
      }
    );
  }
}

async function rejectVisaEligibilityProposal(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  try {
    const decision = await rejectProposal({
      id: args.id as number,
      note: asString(args.note),
      expectedVersion: args.version as number,
      actor: ctx.actor,
    });
    return audit(
      ctx,
      "reject_visa_eligibility_proposal",
      "visa_eligibility_proposal",
      decision.id,
      { ok: true, data: decision }
    );
  } catch (error) {
    return audit(
      ctx,
      "reject_visa_eligibility_proposal",
      "visa_eligibility_proposal",
      typeof args.id === "number" ? args.id : null,
      {
        ok: false,
        error:
          error instanceof ProposalError
            ? error.message
            : "Failed to reject the proposal",
      }
    );
  }
}

export async function callMcpTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolCallContext
): Promise<ToolCallResult> {
  if (!isToolAllowed(name, ctx.allowedTools)) {
    return {
      ok: false,
      forbidden: true,
      error: `Forbidden: this service token may not call '${name}'`,
    };
  }

  switch (name as McpToolName) {
    case "list_countries":
      return listCountries(ctx, args);
    case "get_country":
      return getCountry(ctx, args);
    case "create_country":
      return createCountry(ctx, args);
    case "update_country":
      return updateCountry(ctx, args);
    case "delete_country":
      return deleteCountry(ctx, args);
    case "list_visa_types":
      return listVisaTypes(ctx, args);
    case "get_visa_type":
      return getVisaType(ctx, args);
    case "create_visa_type":
      return createVisaType(ctx, args);
    case "update_visa_type":
      return updateVisaType(ctx, args);
    case "delete_visa_type":
      return deleteVisaType(ctx, args);
    case "list_eligibility":
      return listEligibility(ctx, args);
    case "get_eligibility":
      return getEligibility(ctx, args);
    case "create_eligibility":
      return createEligibility(ctx, args);
    case "update_eligibility":
      return updateEligibility(ctx, args);
    case "bulk_create_eligibility":
      return bulkCreateEligibility(ctx, args);
    case "delete_eligibility":
      return deleteEligibility(ctx, args);
    case "list_visa_eligibility_proposals":
      return listVisaEligibilityProposals(ctx, args);
    case "count_visa_eligibility_proposals":
      return countVisaEligibilityProposals(ctx);
    case "approve_visa_eligibility_proposal":
      return approveVisaEligibilityProposal(ctx, args);
    case "reject_visa_eligibility_proposal":
      return rejectVisaEligibilityProposal(ctx, args);
    case "list_blog_posts":
      return listBlogPosts(ctx, args);
    case "get_blog_post":
      return getBlogPost(ctx, args);
    case "create_blog_post":
      return createBlogPost(ctx, args);
    case "update_blog_post":
      return updateBlogPost(ctx, args);
    case "delete_blog_post":
      return deleteBlogPost(ctx, args);
    case "upsert_blog_post_locale":
      return upsertBlogPostLocale(ctx, args);
    case "publish_blog_post":
      return setBlogPublished(ctx, "publish_blog_post", args, true);
    case "unpublish_blog_post":
      return setBlogPublished(ctx, "unpublish_blog_post", args, false);
    case "list_tags":
      return listTags(ctx);
    case "get_tag":
      return getTag(ctx, args);
    case "create_tag":
      return createTag(ctx, args);
    case "update_tag":
      return updateTag(ctx, args);
    case "revalidate_paths":
      return revalidatePaths(ctx, args);
    case "revalidate_public_paths":
      return revalidatePublicPaths(ctx, args);
    case "flush_all_caches":
      return flushAllCaches(ctx);
    default:
      return { ok: false, error: `Tool '${name}' not found` };
  }
}


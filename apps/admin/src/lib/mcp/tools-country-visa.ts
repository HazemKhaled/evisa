import {
  and,
  countries,
  countriesI18n,
  countryPendingRevisions,
  eq,
  getDb,
  isNull,
  type NewVisaType,
  type NewVisaTypeI18n,
  visaTypePendingRevisions,
  visaTypes,
  visaTypesI18n,
} from "@repo/database";

import {
  invalidatePublicDestinations,
  invalidatePublicVisaTypes,
} from "@/lib/public-site-cache";

import { logMcpAudit } from "./audit";
import { type McpToolName } from "./tool-defs";

export interface ToolCallContext {
  machineId: string;
}

export interface ToolCallResult {
  ok: boolean;
  data?: unknown;
  error?: string;
}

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

const COUNTRY_LEVEL_FIELDS = new Set([
  "continent",
  "region",
  "heroImage",
  "isActive",
]);
const COUNTRY_I18N_FIELDS = new Set(["name", "name_long", "about"]);

const VISA_LEVEL_FIELDS = new Set([
  "destinationCode",
  "type",
  "duration",
  "maxStay",
  "processingTime",
  "fee",
  "currency",
  "requiresInterview",
  "isMultiEntry",
  "requirements",
  "documents",
  "isActive",
  // Alias mapped onto duration
  "validity",
]);
const VISA_REJECTED_FIELDS = new Set([
  "sourceUrl",
  "sourceUrls",
  "checkedAt",
  "checkedDate",
  "fees",
]);
const VISA_I18N_FIELDS = new Set(["name", "description"]);

type FieldDiffs = Record<string, { before: unknown; after: unknown }>;

function reviewerTag(machineId: string, approvedBy: string): string {
  return `mcp:${machineId}:approved_by:${approvedBy}`;
}

function buildDiffs(
  changes: Record<string, unknown>,
  before: Record<string, unknown>,
  allowed: Set<string>,
  rejected = new Set<string>()
): { ok: true; fieldDiffs: FieldDiffs } | { ok: false; error: string } {
  const fieldDiffs: FieldDiffs = {};
  const unsupported: string[] = [];
  for (const [field, after] of Object.entries(changes)) {
    if (rejected.has(field) || !allowed.has(field)) {
      unsupported.push(field);
      continue;
    }
    fieldDiffs[field] = { before: before[field] ?? null, after };
  }
  if (unsupported.length > 0) {
    return {
      ok: false,
      error: `Unsupported change fields: ${unsupported.join(", ")}`,
    };
  }
  return { ok: true, fieldDiffs };
}

function assertLocaleForI18n(
  fieldDiffs: FieldDiffs,
  i18nFields: Set<string>,
  locale: string | undefined
): string | null {
  const hasI18n = Object.keys(fieldDiffs).some(f => i18nFields.has(f));
  if (hasI18n && !locale) {
    return "locale is required when proposing translation field changes";
  }
  return null;
}

function stripMeta(diffs: FieldDiffs): FieldDiffs {
  const out: FieldDiffs = {};
  for (const [k, v] of Object.entries(diffs)) {
    if (k.startsWith("__")) continue;
    out[k] = v;
  }
  return out;
}

function getMeta(diffs: FieldDiffs): { createdTranslation?: boolean } {
  const meta = (diffs as Record<string, unknown>).__meta;
  if (meta && typeof meta === "object" && !Array.isArray(meta)) {
    return meta as { createdTranslation?: boolean };
  }
  return {};
}

function splitCountryDiffs(
  diffs: FieldDiffs,
  side: "before" | "after"
): { level: Record<string, unknown>; i18n: Record<string, unknown> } {
  const level: Record<string, unknown> = {};
  const i18n: Record<string, unknown> = {};
  for (const [field, diff] of Object.entries(diffs)) {
    const value = diff[side];
    if (COUNTRY_LEVEL_FIELDS.has(field)) level[field] = value;
    else if (COUNTRY_I18N_FIELDS.has(field)) i18n[field] = value;
  }
  return { level, i18n };
}

function normalizeVisaLevelFields(
  fields: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...fields };
  // Map product aliases onto schema columns when present
  if ("validity" in out && !("duration" in out)) {
    out.duration = out.validity;
  }
  delete out.validity;
  if (typeof out.destinationCode === "string") {
    out.destinationCode = out.destinationCode.toUpperCase();
  }
  return out;
}

function splitVisaDiffs(
  diffs: FieldDiffs,
  side: "before" | "after"
): { level: Record<string, unknown>; i18n: Record<string, unknown> } {
  const level: Record<string, unknown> = {};
  const i18n: Record<string, unknown> = {};
  for (const [field, diff] of Object.entries(diffs)) {
    const value = diff[side];
    if (VISA_LEVEL_FIELDS.has(field)) level[field] = value;
    else if (VISA_I18N_FIELDS.has(field)) i18n[field] = value;
  }
  return { level: normalizeVisaLevelFields(level), i18n };
}

async function applyCountryDiffs(
  countryCode: string,
  locale: string | null,
  diffs: FieldDiffs,
  side: "before" | "after"
): Promise<{ createdTranslation: boolean }> {
  const db = getDb();
  const clean = stripMeta(diffs);
  const { level, i18n } = splitCountryDiffs(clean, side);
  const meta = getMeta(diffs);
  let createdTranslation = false;

  if (Object.keys(level).length > 0) {
    // Reject null required-ish values before write
    for (const [k, v] of Object.entries(level)) {
      if (v === null && side === "after") {
        throw new Error(`Cannot apply null to country field '${k}'`);
      }
    }
    await db
      .update(countries)
      .set({ ...level, updatedAt: new Date() })
      .where(eq(countries.code, countryCode));
  }

  if (Object.keys(i18n).length > 0 && locale) {
    const [existing] = await db
      .select()
      .from(countriesI18n)
      .where(
        and(
          eq(countriesI18n.countryCode, countryCode),
          eq(countriesI18n.locale, locale)
        )
      )
      .limit(1);

    if (side === "before" && meta.createdTranslation && existing) {
      // Restore locale absence when publication created this row and it still
      // matches the published after-values (not subsequently changed).
      const after = splitCountryDiffs(clean, "after").i18n;
      const unchanged = Object.entries(after).every(
        ([field, value]) =>
          String((existing as Record<string, unknown>)[field] ?? "") ===
          String(value ?? "")
      );
      if (unchanged) {
        await db.delete(countriesI18n).where(eq(countriesI18n.id, existing.id));
        return { createdTranslation: false };
      }
    }

    if (existing) {
      for (const [k, v] of Object.entries(i18n)) {
        if (v === null && (k === "name" || side === "after")) {
          throw new Error(`Cannot apply null to country translation '${k}'`);
        }
      }
      await db
        .update(countriesI18n)
        .set({ ...i18n, updatedAt: new Date() })
        .where(eq(countriesI18n.id, existing.id));
    } else if (side === "after") {
      if (i18n.name == null || String(i18n.name) === "") {
        throw new Error("Creating a country translation requires name");
      }
      await db.insert(countriesI18n).values({
        countryCode,
        locale,
        name: String(i18n.name ?? ""),
        name_long: i18n.name_long != null ? String(i18n.name_long) : null,
        about: i18n.about != null ? String(i18n.about) : null,
      });
      createdTranslation = true;
    }
  } else if (Object.keys(i18n).length > 0 && !locale) {
    throw new Error("Cannot apply translation fields without a locale");
  }

  return { createdTranslation };
}

async function applyVisaDiffs(
  visaTypeId: number,
  locale: string | null,
  diffs: FieldDiffs,
  side: "before" | "after"
): Promise<{ createdTranslation: boolean }> {
  const db = getDb();
  const clean = stripMeta(diffs);
  const { level, i18n } = splitVisaDiffs(clean, side);
  const meta = getMeta(diffs);
  let createdTranslation = false;

  if (Object.keys(level).length > 0) {
    for (const [k, v] of Object.entries(level)) {
      if (v === null && side === "after") {
        throw new Error(`Cannot apply null to visa field '${k}'`);
      }
    }
    await db
      .update(visaTypes)
      .set({ ...level, updatedAt: new Date() })
      .where(eq(visaTypes.id, visaTypeId));
  }

  if (Object.keys(i18n).length > 0 && locale) {
    const [existing] = await db
      .select()
      .from(visaTypesI18n)
      .where(
        and(
          eq(visaTypesI18n.visaTypeId, visaTypeId),
          eq(visaTypesI18n.locale, locale)
        )
      )
      .limit(1);

    if (side === "before" && meta.createdTranslation && existing) {
      const after = splitVisaDiffs(clean, "after").i18n;
      const unchanged = Object.entries(after).every(
        ([field, value]) =>
          String((existing as Record<string, unknown>)[field] ?? "") ===
          String(value ?? "")
      );
      if (unchanged) {
        await db.delete(visaTypesI18n).where(eq(visaTypesI18n.id, existing.id));
        return { createdTranslation: false };
      }
    }

    if (existing) {
      for (const [k, v] of Object.entries(i18n)) {
        if (v === null && (k === "name" || side === "after")) {
          throw new Error(`Cannot apply null to visa translation '${k}'`);
        }
      }
      await db
        .update(visaTypesI18n)
        .set({ ...i18n, updatedAt: new Date() })
        .where(eq(visaTypesI18n.id, existing.id));
    } else if (side === "after") {
      if (i18n.name == null || String(i18n.name) === "") {
        throw new Error("Creating a visa translation requires name");
      }
      await db.insert(visaTypesI18n).values({
        visaTypeId,
        locale,
        name: String(i18n.name ?? ""),
        description: i18n.description != null ? String(i18n.description) : null,
      });
      createdTranslation = true;
    }
  } else if (Object.keys(i18n).length > 0 && !locale) {
    throw new Error("Cannot apply translation fields without a locale");
  }

  return { createdTranslation };
}

async function refreshDiffBefores(
  kind: "country" | "visa",
  entityId: string | number,
  locale: string | null,
  diffs: FieldDiffs
): Promise<FieldDiffs> {
  const db = getDb();
  const clean = stripMeta(diffs);
  const refreshed: FieldDiffs = {};
  for (const [field, diff] of Object.entries(clean)) {
    refreshed[field] = { ...diff };
  }

  if (kind === "country") {
    const code = String(entityId);
    const [row] = await db
      .select()
      .from(countries)
      .where(eq(countries.code, code))
      .limit(1);
    let i18nRow: typeof countriesI18n.$inferSelect | undefined;
    if (locale) {
      const rows = await db
        .select()
        .from(countriesI18n)
        .where(
          and(
            eq(countriesI18n.countryCode, code),
            eq(countriesI18n.locale, locale)
          )
        )
        .limit(1);
      i18nRow = rows[0];
    }
    for (const field of Object.keys(refreshed)) {
      if (COUNTRY_LEVEL_FIELDS.has(field) && row) {
        refreshed[field].before =
          (row as Record<string, unknown>)[field] ?? null;
      } else if (COUNTRY_I18N_FIELDS.has(field)) {
        refreshed[field].before = i18nRow
          ? ((i18nRow as Record<string, unknown>)[field] ?? null)
          : null;
      }
    }
  } else {
    const id = Number(entityId);
    const [row] = await db
      .select()
      .from(visaTypes)
      .where(eq(visaTypes.id, id))
      .limit(1);
    let i18nRow: typeof visaTypesI18n.$inferSelect | undefined;
    if (locale) {
      const rows = await db
        .select()
        .from(visaTypesI18n)
        .where(
          and(
            eq(visaTypesI18n.visaTypeId, id),
            eq(visaTypesI18n.locale, locale)
          )
        )
        .limit(1);
      i18nRow = rows[0];
    }
    for (const field of Object.keys(refreshed)) {
      if (field === "validity" && row) {
        refreshed[field].before = row.duration;
      } else if (VISA_LEVEL_FIELDS.has(field) && row) {
        refreshed[field].before =
          (row as Record<string, unknown>)[field] ?? null;
      } else if (VISA_I18N_FIELDS.has(field)) {
        refreshed[field].before = i18nRow
          ? ((i18nRow as Record<string, unknown>)[field] ?? null)
          : null;
      }
    }
  }

  return refreshed;
}

export async function proposeChangeToCountry(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "propose_change_to_country");
  if (denied) return denied;

  const code = asString(args.code)?.toUpperCase();
  const changes = args.changes;
  if (!code || !changes || typeof changes !== "object") {
    return audit(
      ctx,
      "propose_change_to_country",
      {},
      {
        ok: false,
        error: "code and changes are required",
      }
    );
  }

  const db = getDb();
  const [country] = await db
    .select()
    .from(countries)
    .where(eq(countries.code, code))
    .limit(1);

  if (!country || country.deletedAt) {
    return audit(
      ctx,
      "propose_change_to_country",
      { code },
      {
        ok: false,
        error: "Country not found",
      }
    );
  }

  const locale = asString(args.locale);
  let i18nRow: typeof countriesI18n.$inferSelect | undefined;
  if (locale) {
    const rows = await db
      .select()
      .from(countriesI18n)
      .where(
        and(
          eq(countriesI18n.countryCode, code),
          eq(countriesI18n.locale, locale)
        )
      )
      .limit(1);
    i18nRow = rows[0];
  }

  const before: Record<string, unknown> = {
    continent: country.continent,
    region: country.region,
    heroImage: country.heroImage,
    isActive: country.isActive,
    ...(i18nRow
      ? {
          name: i18nRow.name,
          name_long: i18nRow.name_long,
          about: i18nRow.about,
        }
      : {}),
  };

  const built = buildDiffs(
    changes as Record<string, unknown>,
    before,
    new Set([...COUNTRY_LEVEL_FIELDS, ...COUNTRY_I18N_FIELDS])
  );
  if (!built.ok) {
    return audit(
      ctx,
      "propose_change_to_country",
      { code },
      { ok: false, error: built.error }
    );
  }
  const fieldDiffs = built.fieldDiffs;

  if (Object.keys(fieldDiffs).length === 0) {
    return audit(
      ctx,
      "propose_change_to_country",
      { code },
      {
        ok: false,
        error: "No valid country field changes provided",
      }
    );
  }

  const localeError = assertLocaleForI18n(
    fieldDiffs,
    COUNTRY_I18N_FIELDS,
    locale
  );
  if (localeError) {
    return audit(
      ctx,
      "propose_change_to_country",
      { code },
      { ok: false, error: localeError }
    );
  }

  const [revision] = await db
    .insert(countryPendingRevisions)
    .values({
      countryCode: code,
      locale: locale ?? null,
      fieldDiffs: JSON.stringify(fieldDiffs),
      authorMachineId: ctx.machineId,
      reason: asString(args.reason) ?? null,
      status: "pending",
    })
    .returning({ id: countryPendingRevisions.id });

  return audit(
    ctx,
    "propose_change_to_country",
    { code, revisionId: revision?.id },
    {
      ok: true,
      data: {
        revisionId: revision?.id,
        code,
        status: "pending",
        liveUnchanged: true,
      },
    }
  );
}

export async function proposeChangeToVisaType(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "propose_change_to_visa_type");
  if (denied) return denied;

  const id = asNumber(args.id);
  const changes = args.changes;
  if (!id || !changes || typeof changes !== "object") {
    return audit(
      ctx,
      "propose_change_to_visa_type",
      {},
      {
        ok: false,
        error: "id and changes are required",
      }
    );
  }

  const db = getDb();
  const [visa] = await db
    .select()
    .from(visaTypes)
    .where(eq(visaTypes.id, id))
    .limit(1);

  if (!visa || visa.deletedAt) {
    return audit(
      ctx,
      "propose_change_to_visa_type",
      { id },
      {
        ok: false,
        error: "Visa type not found",
      }
    );
  }

  const locale = asString(args.locale);
  let i18nRow: typeof visaTypesI18n.$inferSelect | undefined;
  if (locale) {
    const rows = await db
      .select()
      .from(visaTypesI18n)
      .where(
        and(eq(visaTypesI18n.visaTypeId, id), eq(visaTypesI18n.locale, locale))
      )
      .limit(1);
    i18nRow = rows[0];
  }

  const before: Record<string, unknown> = {
    destinationCode: visa.destinationCode,
    type: visa.type,
    duration: visa.duration,
    maxStay: visa.maxStay,
    processingTime: visa.processingTime,
    fee: visa.fee,
    currency: visa.currency,
    requiresInterview: visa.requiresInterview,
    isMultiEntry: visa.isMultiEntry,
    requirements: visa.requirements,
    documents: visa.documents,
    isActive: visa.isActive,
    validity: visa.duration,
    ...(i18nRow
      ? { name: i18nRow.name, description: i18nRow.description }
      : {}),
  };

  const built = buildDiffs(
    changes as Record<string, unknown>,
    before,
    new Set([...VISA_LEVEL_FIELDS, ...VISA_I18N_FIELDS]),
    VISA_REJECTED_FIELDS
  );
  if (!built.ok) {
    return audit(
      ctx,
      "propose_change_to_visa_type",
      { id },
      { ok: false, error: built.error }
    );
  }
  const fieldDiffs = built.fieldDiffs;

  if (Object.keys(fieldDiffs).length === 0) {
    return audit(
      ctx,
      "propose_change_to_visa_type",
      { id },
      {
        ok: false,
        error: "No valid visa field changes provided",
      }
    );
  }

  const localeError = assertLocaleForI18n(fieldDiffs, VISA_I18N_FIELDS, locale);
  if (localeError) {
    return audit(
      ctx,
      "propose_change_to_visa_type",
      { id },
      { ok: false, error: localeError }
    );
  }

  const [revision] = await db
    .insert(visaTypePendingRevisions)
    .values({
      visaTypeId: id,
      locale: locale ?? null,
      fieldDiffs: JSON.stringify(fieldDiffs),
      authorMachineId: ctx.machineId,
      reason: asString(args.reason) ?? null,
      status: "pending",
    })
    .returning({ id: visaTypePendingRevisions.id });

  return audit(
    ctx,
    "propose_change_to_visa_type",
    { id, revisionId: revision?.id },
    {
      ok: true,
      data: {
        revisionId: revision?.id,
        id,
        status: "pending",
        liveUnchanged: true,
      },
    }
  );
}

export async function createVisaTypeDraft(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "create_visa_type_draft");
  if (denied) return denied;

  const destinationCode = asString(args.destinationCode)?.toUpperCase();
  const type = asString(args.type);
  const duration = asNumber(args.duration) ?? asNumber(args.validity);
  const processingTime = asNumber(args.processingTime);
  const fee = asNumber(args.fee);
  const i18n = args.i18n;

  if (
    !destinationCode ||
    !type ||
    duration === undefined ||
    processingTime === undefined ||
    fee === undefined ||
    !Array.isArray(i18n) ||
    i18n.length === 0
  ) {
    return audit(
      ctx,
      "create_visa_type_draft",
      {},
      {
        ok: false,
        error:
          "destinationCode, type, duration (or validity), processingTime, fee, and i18n are required",
      }
    );
  }

  const db = getDb();
  const [country] = await db
    .select()
    .from(countries)
    .where(
      and(eq(countries.code, destinationCode), isNull(countries.deletedAt))
    )
    .limit(1);
  if (!country) {
    return audit(
      ctx,
      "create_visa_type_draft",
      { destinationCode },
      {
        ok: false,
        error: "Destination country not found",
      }
    );
  }

  const rawI18n = i18n as {
    locale?: unknown;
    name?: unknown;
    description?: unknown;
  }[];
  const locales = new Set<string>();
  const i18nRecordsPreview: {
    locale: string;
    name: string;
    description: string | null;
  }[] = [];
  for (const item of rawI18n) {
    const loc = asString(item.locale);
    const name = asString(item.name);
    if (!loc || !name) {
      return audit(
        ctx,
        "create_visa_type_draft",
        { destinationCode, type },
        {
          ok: false,
          error: "each i18n entry requires locale and name",
        }
      );
    }
    if (locales.has(loc)) {
      return audit(
        ctx,
        "create_visa_type_draft",
        { destinationCode, type },
        {
          ok: false,
          error: `duplicate i18n locale: ${loc}`,
        }
      );
    }
    locales.add(loc);
    i18nRecordsPreview.push({
      locale: loc,
      name,
      description: asString(item.description) ?? null,
    });
  }

  const newVisa: NewVisaType = {
    destinationCode,
    type,
    duration,
    maxStay: asNumber(args.maxStay) ?? null,
    processingTime,
    fee,
    currency: asString(args.currency) ?? "USD",
    requiresInterview: asBoolean(args.requiresInterview) ?? false,
    isMultiEntry: asBoolean(args.isMultiEntry) ?? false,
    requirements: Array.isArray(args.requirements)
      ? (args.requirements as string[])
      : null,
    documents: Array.isArray(args.documents)
      ? (args.documents as string[])
      : null,
    // Unpublished draft — not live until publish_visa_revision activates it
    isActive: false,
  };

  // neon-http: no interactive txn — validate first; parent+i18n still sequential.
  const [created] = await db
    .insert(visaTypes)
    .values(newVisa)
    .returning({ id: visaTypes.id });

  if (!created) {
    return audit(
      ctx,
      "create_visa_type_draft",
      { destinationCode, type },
      {
        ok: false,
        error: "Failed to create visa type draft",
      }
    );
  }

  const i18nRecords: NewVisaTypeI18n[] = i18nRecordsPreview.map(item => ({
    visaTypeId: created.id,
    locale: item.locale,
    name: item.name,
    description: item.description,
  }));
  try {
    await db.insert(visaTypesI18n).values(i18nRecords);
  } catch (error) {
    await db.delete(visaTypes).where(eq(visaTypes.id, created.id));
    return audit(
      ctx,
      "create_visa_type_draft",
      { destinationCode, type },
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to create visa type translations",
      }
    );
  }

  return audit(
    ctx,
    "create_visa_type_draft",
    { id: created.id, destinationCode, type },
    {
      ok: true,
      data: {
        id: created.id,
        destinationCode,
        type,
        isActive: false,
        note: "Draft is inactive until publish_visa_revision activates it.",
      },
    }
  );
}

export async function publishCountryRevision(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "publish_country_revision");
  if (denied) return denied;

  const approvedBy = asString(args.approved_by);
  const revisionId = asNumber(args.revisionId);
  const code = asString(args.code)?.toUpperCase();
  if (!approvedBy || (!revisionId && !code)) {
    return audit(
      ctx,
      "publish_country_revision",
      {},
      {
        ok: false,
        error: "approved_by and revisionId (or code) are required",
      }
    );
  }

  const db = getDb();
  let rows = await db
    .select()
    .from(countryPendingRevisions)
    .where(
      revisionId
        ? eq(countryPendingRevisions.id, revisionId)
        : and(
            eq(countryPendingRevisions.countryCode, code ?? ""),
            eq(countryPendingRevisions.status, "pending")
          )
    );

  const locale = asString(args.locale);
  if (!revisionId && locale) {
    rows = rows.filter(r => r.locale === locale || r.locale == null);
  }
  rows = rows.filter(r => r.status === "pending");

  if (rows.length === 0) {
    return audit(
      ctx,
      "publish_country_revision",
      { revisionId, code },
      { ok: false, error: "No pending country revisions to apply" },
      approvedBy
    );
  }

  const applied: number[] = [];
  for (const revision of rows) {
    const diffs = JSON.parse(revision.fieldDiffs) as FieldDiffs;
    const localeErr = assertLocaleForI18n(
      stripMeta(diffs),
      COUNTRY_I18N_FIELDS,
      revision.locale ?? undefined
    );
    if (localeErr) {
      return audit(
        ctx,
        "publish_country_revision",
        { revisionId: revision.id },
        { ok: false, error: localeErr },
        approvedBy
      );
    }

    const refreshed = await refreshDiffBefores(
      "country",
      revision.countryCode,
      revision.locale,
      diffs
    );

    // Pre-validate by dry-running field splits (null checks happen in apply)
    const claimed = await db
      .update(countryPendingRevisions)
      .set({
        status: "approved",
        reviewedAt: new Date(),
        reviewedByUserId: reviewerTag(ctx.machineId, approvedBy),
        fieldDiffs: JSON.stringify(refreshed),
      })
      .where(
        and(
          eq(countryPendingRevisions.id, revision.id),
          eq(countryPendingRevisions.status, "pending")
        )
      )
      .returning({ id: countryPendingRevisions.id });

    if (claimed.length === 0) {
      return audit(
        ctx,
        "publish_country_revision",
        { revisionId: revision.id },
        {
          ok: false,
          error: "Revision is no longer pending (concurrent decision)",
        },
        approvedBy
      );
    }

    try {
      const { createdTranslation } = await applyCountryDiffs(
        revision.countryCode,
        revision.locale,
        refreshed,
        "after"
      );
      if (createdTranslation) {
        await db
          .update(countryPendingRevisions)
          .set({
            fieldDiffs: JSON.stringify({
              ...refreshed,
              __meta: { createdTranslation: true },
            }),
          })
          .where(eq(countryPendingRevisions.id, revision.id));
      }
    } catch (error) {
      return audit(
        ctx,
        "publish_country_revision",
        { revisionId: revision.id },
        {
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Failed to apply country revision",
        },
        approvedBy
      );
    }
    applied.push(revision.id);
  }

  invalidatePublicDestinations();

  return audit(
    ctx,
    "publish_country_revision",
    { revisionIds: applied.join(","), code: rows[0]?.countryCode },
    {
      ok: true,
      data: {
        appliedRevisionIds: applied,
        approvedBy,
        machineId: ctx.machineId,
      },
    },
    approvedBy
  );
}

async function applyAndClaimVisaRevision(
  db: ReturnType<typeof getDb>,
  revision: typeof visaTypePendingRevisions.$inferSelect,
  machineId: string,
  approvedBy: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const diffs = JSON.parse(revision.fieldDiffs) as FieldDiffs;
  const localeErr = assertLocaleForI18n(
    stripMeta(diffs),
    VISA_I18N_FIELDS,
    revision.locale ?? undefined
  );
  if (localeErr) return { ok: false, error: localeErr };

  const refreshed = await refreshDiffBefores(
    "visa",
    revision.visaTypeId,
    revision.locale,
    diffs
  );

  const claimed = await db
    .update(visaTypePendingRevisions)
    .set({
      status: "approved",
      reviewedAt: new Date(),
      reviewedByUserId: reviewerTag(machineId, approvedBy),
      fieldDiffs: JSON.stringify(refreshed),
    })
    .where(
      and(
        eq(visaTypePendingRevisions.id, revision.id),
        eq(visaTypePendingRevisions.status, "pending")
      )
    )
    .returning({ id: visaTypePendingRevisions.id });

  if (claimed.length === 0) {
    return {
      ok: false,
      error: "Revision is no longer pending (concurrent decision)",
    };
  }

  try {
    const { createdTranslation } = await applyVisaDiffs(
      revision.visaTypeId,
      revision.locale,
      refreshed,
      "after"
    );
    if (createdTranslation) {
      await db
        .update(visaTypePendingRevisions)
        .set({
          fieldDiffs: JSON.stringify({
            ...refreshed,
            __meta: { createdTranslation: true },
          }),
        })
        .where(eq(visaTypePendingRevisions.id, revision.id));
    }
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Failed to apply visa revision",
    };
  }
  return { ok: true };
}

export async function publishVisaRevision(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "publish_visa_revision");
  if (denied) return denied;

  const approvedBy = asString(args.approved_by);
  const revisionId = asNumber(args.revisionId);
  const id = asNumber(args.id);
  if (!approvedBy || (!revisionId && !id)) {
    return audit(
      ctx,
      "publish_visa_revision",
      {},
      {
        ok: false,
        error: "approved_by and revisionId (or id) are required",
      }
    );
  }

  const db = getDb();

  if (id && !revisionId) {
    const [visa] = await db
      .select()
      .from(visaTypes)
      .where(eq(visaTypes.id, id))
      .limit(1);
    if (!visa || visa.deletedAt) {
      return audit(
        ctx,
        "publish_visa_revision",
        { id },
        { ok: false, error: "Visa type not found" },
        approvedBy
      );
    }

    let pending = await db
      .select()
      .from(visaTypePendingRevisions)
      .where(
        and(
          eq(visaTypePendingRevisions.visaTypeId, id),
          eq(visaTypePendingRevisions.status, "pending")
        )
      );
    const locale = asString(args.locale);
    if (locale) {
      pending = pending.filter(r => r.locale === locale || r.locale == null);
    }

    if (pending.length === 0 && !visa.isActive) {
      await db
        .update(visaTypes)
        .set({ isActive: true, updatedAt: new Date() })
        .where(eq(visaTypes.id, id));
      invalidatePublicVisaTypes();
      return audit(
        ctx,
        "publish_visa_revision",
        { id },
        {
          ok: true,
          data: {
            id,
            path: "draft_to_active",
            isActive: true,
            approvedBy,
            machineId: ctx.machineId,
          },
        },
        approvedBy
      );
    }

    if (pending.length === 0) {
      return audit(
        ctx,
        "publish_visa_revision",
        { id },
        { ok: false, error: "No pending visa revisions to apply" },
        approvedBy
      );
    }

    const applied: number[] = [];
    for (const revision of pending) {
      const result = await applyAndClaimVisaRevision(
        db,
        revision,
        ctx.machineId,
        approvedBy
      );
      if (!result.ok) {
        return audit(
          ctx,
          "publish_visa_revision",
          { id, revisionId: revision.id },
          { ok: false, error: result.error },
          approvedBy
        );
      }
      applied.push(revision.id);
    }

    invalidatePublicVisaTypes();

    return audit(
      ctx,
      "publish_visa_revision",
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

  const [revision] = await db
    .select()
    .from(visaTypePendingRevisions)
    .where(eq(visaTypePendingRevisions.id, revisionId ?? -1))
    .limit(1);

  if (!revision || revision.status !== "pending") {
    return audit(
      ctx,
      "publish_visa_revision",
      { revisionId },
      { ok: false, error: "Pending visa revision not found" },
      approvedBy
    );
  }

  const result = await applyAndClaimVisaRevision(
    db,
    revision,
    ctx.machineId,
    approvedBy
  );
  if (!result.ok) {
    return audit(
      ctx,
      "publish_visa_revision",
      { revisionId: revision.id },
      { ok: false, error: result.error },
      approvedBy
    );
  }

  invalidatePublicVisaTypes();

  return audit(
    ctx,
    "publish_visa_revision",
    { revisionId: revision.id, id: revision.visaTypeId },
    {
      ok: true,
      data: {
        id: revision.visaTypeId,
        path: "pending_revision_applied",
        appliedRevisionIds: [revision.id],
        approvedBy,
        machineId: ctx.machineId,
      },
    },
    approvedBy
  );
}

export async function rollbackCountryRevision(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "rollback_country_revision");
  if (denied) return denied;

  const approvedBy = asString(args.approved_by);
  const revisionId = asNumber(args.revisionId);
  if (!approvedBy || !revisionId) {
    return audit(
      ctx,
      "rollback_country_revision",
      {},
      {
        ok: false,
        error: "revisionId and approved_by are required",
      }
    );
  }

  const db = getDb();
  const [revision] = await db
    .select()
    .from(countryPendingRevisions)
    .where(eq(countryPendingRevisions.id, revisionId))
    .limit(1);

  if (!revision || revision.status !== "approved") {
    return audit(
      ctx,
      "rollback_country_revision",
      { revisionId },
      {
        ok: false,
        error:
          "Approved country revision not found (rollback needs an applied revision)",
      },
      approvedBy
    );
  }

  const diffs = JSON.parse(revision.fieldDiffs) as FieldDiffs;
  try {
    await applyCountryDiffs(
      revision.countryCode,
      revision.locale,
      diffs,
      "before"
    );
  } catch (error) {
    return audit(
      ctx,
      "rollback_country_revision",
      { revisionId },
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to roll back country revision",
      },
      approvedBy
    );
  }
  await db
    .update(countryPendingRevisions)
    .set({
      status: "rolled_back",
      reviewedAt: new Date(),
      reviewedByUserId: reviewerTag(ctx.machineId, approvedBy),
    })
    .where(eq(countryPendingRevisions.id, revision.id));

  invalidatePublicDestinations();

  return audit(
    ctx,
    "rollback_country_revision",
    { revisionId, code: revision.countryCode },
    {
      ok: true,
      data: {
        revisionId,
        code: revision.countryCode,
        status: "rolled_back",
        approvedBy,
        machineId: ctx.machineId,
      },
    },
    approvedBy
  );
}

export async function rollbackVisaRevision(
  ctx: ToolCallContext,
  args: Record<string, unknown>
): Promise<ToolCallResult> {
  const denied = assertPublisherMachine(ctx, "rollback_visa_revision");
  if (denied) return denied;

  const approvedBy = asString(args.approved_by);
  const revisionId = asNumber(args.revisionId);
  if (!approvedBy || !revisionId) {
    return audit(
      ctx,
      "rollback_visa_revision",
      {},
      {
        ok: false,
        error: "revisionId and approved_by are required",
      }
    );
  }

  const db = getDb();
  const [revision] = await db
    .select()
    .from(visaTypePendingRevisions)
    .where(eq(visaTypePendingRevisions.id, revisionId))
    .limit(1);

  if (!revision || revision.status !== "approved") {
    return audit(
      ctx,
      "rollback_visa_revision",
      { revisionId },
      {
        ok: false,
        error:
          "Approved visa revision not found (rollback needs an applied revision)",
      },
      approvedBy
    );
  }

  const diffs = JSON.parse(revision.fieldDiffs) as FieldDiffs;
  try {
    await applyVisaDiffs(revision.visaTypeId, revision.locale, diffs, "before");
  } catch (error) {
    return audit(
      ctx,
      "rollback_visa_revision",
      { revisionId },
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to roll back visa revision",
      },
      approvedBy
    );
  }
  await db
    .update(visaTypePendingRevisions)
    .set({
      status: "rolled_back",
      reviewedAt: new Date(),
      reviewedByUserId: reviewerTag(ctx.machineId, approvedBy),
    })
    .where(eq(visaTypePendingRevisions.id, revision.id));

  invalidatePublicVisaTypes();

  return audit(
    ctx,
    "rollback_visa_revision",
    { revisionId, id: revision.visaTypeId },
    {
      ok: true,
      data: {
        revisionId,
        id: revision.visaTypeId,
        status: "rolled_back",
        approvedBy,
        machineId: ctx.machineId,
      },
    },
    approvedBy
  );
}

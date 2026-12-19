import type { D1Database } from "@cloudflare/workers-types";
import { sql } from "drizzle-orm";

import { D1_MAX_BOUND_PARAMETERS } from "../d1-bound-parameters";

export const PASSPORT_INDEX_CSV_URL =
  "https://raw.githubusercontent.com/ilyankou/passport-index-dataset/master/passport-index-tidy-iso2.csv";

export const ELIGIBILITY_STATUSES = {
  VISA_FREE: "visa_free",
  ON_ARRIVAL: "on_arrival",
  ETA: "eta",
  REQUIRED: "required",
  NOT_ALLOWED: "not_allowed",
} as const;

type EligibilityStatusValue =
  (typeof ELIGIBILITY_STATUSES)[keyof typeof ELIGIBILITY_STATUSES];

/**
 * Maximum allowed stay days stored in `max_stay_days`.
 * Values exceeding this are rejected so the column stays within a 32-bit range.
 */
export const MAX_STAY_DAYS_LIMIT = 2147483647;

export interface MappedRequirement {
  eligibilityStatus: EligibilityStatusValue;
  maxStayDays: number | null;
}

export interface ParsedEligibilityRow {
  passportCode: string;
  destinationCode: string;
  eligibilityStatus: EligibilityStatusValue;
  maxStayDays: number | null;
}

export interface ParsePassportIndexResult {
  rows: ParsedEligibilityRow[];
  totalDataRows: number;
  skippedSelf: number;
  skippedMalformed: number;
  skippedUnknownRequirement: number;
}

export interface ExistingEligibilityRecord {
  id: number;
  destinationCode: string;
  passportCode: string;
  visaTypeId: number;
  eligibilityStatus: string;
  maxStayDays: number | null;
  isActive: boolean;
  deletedAt: Date | null;
}

export interface EligibilityUpsertRecord {
  destinationCode: string;
  passportCode: string;
  visaTypeId: number;
  eligibilityStatus: EligibilityStatusValue;
  maxStayDays: number | null;
  lastUpdated: Date;
  updatedAt: Date;
  isActive: boolean;
  deletedAt: Date | null;
}

export interface DiffEligibilityParams {
  rows: readonly ParsedEligibilityRow[];
  validCountryCodes: ReadonlySet<string>;
  visaTypeIdByDestination: ReadonlyMap<string, number>;
  existingRows: readonly ExistingEligibilityRecord[];
  now?: Date;
}

export interface DiffEligibilityResult {
  toInsert: EligibilityUpsertRecord[];
  toUpdate: EligibilityUpsertRecord[];
  unchanged: number;
  skippedMissingCountry: number;
  softDeleteConflicts: number;
}

export interface VisaTypeRecord {
  id: number;
  destinationCode: string;
  type: string;
  /** Source already recorded for max_stay; a different value means a human set it. */
  maxStaySourceUrl?: string | null;
}

export interface MaxStayUpdateRecord {
  visaTypeId: number;
  destinationCode: string;
  maxStayDays: number;
  sourceUrl: string;
  updatedAt: Date;
}

export interface DiffMaxStayResult {
  updates: MaxStayUpdateRecord[];
  /** Destinations where the dataset disagrees with itself across passports. */
  skippedAmbiguous: number;
  /** Destinations whose max_stay was set from another source (a human). */
  skippedHumanSource: number;
}

export interface SyncDatabaseStore {
  getActiveCountryCodes: () => Promise<string[]>;
  getActiveVisaTypes: () => Promise<VisaTypeRecord[]>;
  getExistingEligibilities: () => Promise<ExistingEligibilityRecord[]>;
  upsertEligibilities: (
    records: EligibilityUpsertRecord[],
    batchSize: number
  ) => Promise<void>;
  updateMaxStay?: (records: MaxStayUpdateRecord[]) => Promise<void>;
}

export interface SyncLogger {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export interface SyncPassportIndexOptions {
  csvUrl?: string;
  fetchFn?: typeof fetch;
  /** Cloudflare D1 binding (`env.DB`). Required when `store` is omitted. */
  d1?: D1Database;
  store?: SyncDatabaseStore;
  now?: Date;
  batchSize?: number;
  logger?: SyncLogger;
}

/**
 * Columns bound by one `visa_eligibility` upsert row.
 * D1 rejects a statement with more than `D1_MAX_BOUND_PARAMETERS` bound parameters.
 */
const ELIGIBILITY_UPSERT_COLUMNS = 9;
export const D1_MAX_ELIGIBILITY_BATCH = Math.floor(
  D1_MAX_BOUND_PARAMETERS / ELIGIBILITY_UPSERT_COLUMNS
);

export interface SyncPassportIndexSummary {
  totalCsvRows: number;
  validPairs: number;
  inserted: number;
  updated: number;
  unchanged: number;
  skippedSelf: number;
  skippedMissingCountry: number;
  skippedMalformed: number;
  skippedUnknownRequirement: number;
  missingTouristTypeDestinations: string[];
  softDeleteConflicts: number;
}

const ISO2_REGEX = /^[A-Z]{2}$/;
const POSITIVE_INTEGER_REGEX = /^\d+$/;

/**
 * Map a raw Requirement string from `passport-index-tidy-iso2.csv` to
 * `visa_eligibility` schema fields (`eligibilityStatus` and `maxStayDays`).
 * Returns `null` for `-1` (where passport === destination) or unrecognized values.
 */
export function mapRequirement(
  rawRequirement: string
): MappedRequirement | null {
  const normalized = rawRequirement.trim().toLowerCase();

  if (!normalized || normalized === "-1") {
    return null;
  }

  if (POSITIVE_INTEGER_REGEX.test(normalized)) {
    const stayDays = Number.parseInt(normalized, 10);
    if (stayDays > 0 && stayDays <= MAX_STAY_DAYS_LIMIT) {
      return {
        eligibilityStatus: ELIGIBILITY_STATUSES.VISA_FREE,
        maxStayDays: stayDays,
      };
    }
    return null;
  }

  switch (normalized) {
    case "visa free":
    case "free movement":
      return {
        eligibilityStatus: ELIGIBILITY_STATUSES.VISA_FREE,
        maxStayDays: null,
      };
    case "visa on arrival":
      return {
        eligibilityStatus: ELIGIBILITY_STATUSES.ON_ARRIVAL,
        maxStayDays: null,
      };
    case "eta":
      return {
        eligibilityStatus: ELIGIBILITY_STATUSES.ETA,
        maxStayDays: null,
      };
    case "e-visa":
      return {
        eligibilityStatus: ELIGIBILITY_STATUSES.REQUIRED,
        maxStayDays: null,
      };
    case "visa required":
      return {
        eligibilityStatus: ELIGIBILITY_STATUSES.REQUIRED,
        maxStayDays: null,
      };
    case "covid ban":
    case "no admission":
    case "not allowed":
      return {
        eligibilityStatus: ELIGIBILITY_STATUSES.NOT_ALLOWED,
        maxStayDays: null,
      };
    default:
      return null;
  }
}

/**
 * Parse `passport-index-tidy-iso2.csv` content into normalized eligibility rows.
 */

/**
 * Max stay in the dataset is per passport-destination pair, while
 * visa_types.max_stay is one value per destination and visa type. A value is
 * only carried across when every passport for that destination agrees on it;
 * disagreement is left to a human rather than averaged or guessed.
 *
 * Provenance is written to max_stay_source_url / max_stay_updated_at, which are
 * separate from source_url / last_verified_at: a dataset value must never make
 * the record look human-verified. A row whose max_stay_source_url is already a
 * different source is a human value and is never overwritten.
 */
export function diffMaxStayRows(params: {
  rows: readonly ParsedEligibilityRow[];
  validCountryCodes: ReadonlySet<string>;
  visaTypes: readonly VisaTypeRecord[];
  now?: Date;
  sourceUrl?: string;
}): DiffMaxStayResult {
  const sourceUrl = params.sourceUrl ?? PASSPORT_INDEX_CSV_URL;
  const now = params.now ?? new Date();

  const staysByDestination = new Map<string, Set<number>>();
  for (const row of params.rows) {
    if (row.maxStayDays == null) continue;
    const code = row.destinationCode.toUpperCase();
    if (!params.validCountryCodes.has(code)) continue;
    const stays = staysByDestination.get(code) ?? new Set<number>();
    stays.add(row.maxStayDays);
    staysByDestination.set(code, stays);
  }

  const visaTypesByDestination = new Map<string, VisaTypeRecord[]>();
  for (const visaType of params.visaTypes) {
    const code = visaType.destinationCode.toUpperCase();
    const list = visaTypesByDestination.get(code) ?? [];
    list.push(visaType);
    visaTypesByDestination.set(code, list);
  }

  const updates: MaxStayUpdateRecord[] = [];
  let skippedAmbiguous = 0;
  let skippedHumanSource = 0;

  for (const [destinationCode, stays] of staysByDestination) {
    if (stays.size !== 1) {
      skippedAmbiguous += 1;
      continue;
    }
    const destinationVisaTypes = visaTypesByDestination.get(destinationCode);
    if (!destinationVisaTypes || destinationVisaTypes.length === 0) continue;
    if (
      destinationVisaTypes.some(
        visaType =>
          visaType.maxStaySourceUrl && visaType.maxStaySourceUrl !== sourceUrl
      )
    ) {
      skippedHumanSource += 1;
      continue;
    }
    const [maxStayDays] = [...stays];
    for (const visaType of destinationVisaTypes) {
      updates.push({
        visaTypeId: visaType.id,
        destinationCode,
        maxStayDays,
        sourceUrl,
        updatedAt: now,
      });
    }
  }

  return { updates, skippedAmbiguous, skippedHumanSource };
}

export function parsePassportIndexCsv(
  csvContent: string
): ParsePassportIndexResult {
  const lines = csvContent
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0);

  if (lines.length === 0) {
    throw new Error("Invalid or empty passport-index CSV payload");
  }

  const header = lines[0].toLowerCase();
  if (header !== "passport,destination,requirement") {
    throw new Error(
      `Invalid CSV header: expected "Passport,Destination,Requirement", received "${lines[0]}"`
    );
  }

  if (lines.length === 1) {
    throw new Error("CSV contains only header, no data rows");
  }

  const dedupedRows = new Map<string, ParsedEligibilityRow>();
  let totalDataRows = 0;
  let skippedSelf = 0;
  let skippedMalformed = 0;
  let skippedUnknownRequirement = 0;

  for (let i = 1; i < lines.length; i++) {
    totalDataRows++;
    const parts = lines[i].split(",");
    if (parts.length < 3) {
      skippedMalformed++;
      continue;
    }

    const passportCode = parts[0].trim().toUpperCase();
    const destinationCode = parts[1].trim().toUpperCase();
    const rawRequirement = parts.slice(2).join(",").trim();

    if (!ISO2_REGEX.test(passportCode) || !ISO2_REGEX.test(destinationCode)) {
      skippedMalformed++;
      continue;
    }

    if (passportCode === destinationCode || rawRequirement === "-1") {
      skippedSelf++;
      continue;
    }

    const mapped = mapRequirement(rawRequirement);
    if (!mapped) {
      skippedUnknownRequirement++;
      continue;
    }

    const pairKey = `${destinationCode}:${passportCode}`;
    dedupedRows.set(pairKey, {
      passportCode,
      destinationCode,
      eligibilityStatus: mapped.eligibilityStatus,
      maxStayDays: mapped.maxStayDays,
    });
  }

  return {
    rows: Array.from(dedupedRows.values()),
    totalDataRows,
    skippedSelf,
    skippedMalformed,
    skippedUnknownRequirement,
  };
}

/**
 * Filter parsed CSV rows against existing `countries` codes and diff against
 * current `visa_eligibility` rows so `lastUpdated` only changes when eligibility
 * data actually changes or on newly inserted rows.
 * Preserves admin deactivation/deletion: does not reactivate soft-deleted records.
 */
export function diffEligibilityRows({
  rows,
  validCountryCodes,
  visaTypeIdByDestination,
  existingRows,
  now = new Date(),
}: DiffEligibilityParams): DiffEligibilityResult {
  const existingByKey = new Map<string, ExistingEligibilityRecord>();
  for (const record of existingRows) {
    const key = `${record.destinationCode}:${record.passportCode}:${record.visaTypeId}`;
    existingByKey.set(key, record);
  }

  const toInsert: EligibilityUpsertRecord[] = [];
  const toUpdate: EligibilityUpsertRecord[] = [];
  let unchanged = 0;
  let skippedMissingCountry = 0;
  let softDeleteConflicts = 0;

  for (const row of rows) {
    if (
      !validCountryCodes.has(row.passportCode) ||
      !validCountryCodes.has(row.destinationCode)
    ) {
      skippedMissingCountry++;
      continue;
    }

    const visaTypeId = visaTypeIdByDestination.get(row.destinationCode);
    if (!visaTypeId) {
      skippedMissingCountry++;
      continue;
    }

    const key = `${row.destinationCode}:${row.passportCode}:${visaTypeId}`;
    const existing = existingByKey.get(key);

    if (!existing) {
      toInsert.push({
        destinationCode: row.destinationCode,
        passportCode: row.passportCode,
        visaTypeId,
        eligibilityStatus: row.eligibilityStatus,
        maxStayDays: row.maxStayDays,
        lastUpdated: now,
        updatedAt: now,
        isActive: true,
        deletedAt: null,
      });
      continue;
    }

    // Preserve admin deactivation/deletion: do not reactivate soft-deleted records
    if (!existing.isActive || existing.deletedAt !== null) {
      softDeleteConflicts++;
      continue;
    }

    const existingMaxStay = existing.maxStayDays ?? null;
    const hasChanged =
      existing.eligibilityStatus !== row.eligibilityStatus ||
      existingMaxStay !== row.maxStayDays;

    if (hasChanged) {
      toUpdate.push({
        destinationCode: row.destinationCode,
        passportCode: row.passportCode,
        visaTypeId,
        eligibilityStatus: row.eligibilityStatus,
        maxStayDays: row.maxStayDays,
        lastUpdated: now,
        updatedAt: now,
        isActive: true,
        deletedAt: null,
      });
    } else {
      unchanged++;
    }
  }

  return {
    toInsert,
    toUpdate,
    unchanged,
    skippedMissingCountry,
    softDeleteConflicts,
  };
}

/**
 * Create a D1 Drizzle-backed store for `syncPassportIndex`.
 *
 * @param d1 - Workers `DB` binding. The scheduled sync loads it through Wrangler.
 */
export async function createD1SyncStore(
  d1?: D1Database
): Promise<SyncDatabaseStore> {
  if (!d1) {
    throw new Error(
      "D1 database binding is not available. Pass the Workers DB binding."
    );
  }

  const [{ drizzle }, schema] = await Promise.all([
    import("drizzle-orm/d1"),
    import("../schema"),
  ]);

  const db = drizzle(d1, { schema });

  return {
    async getActiveCountryCodes(): Promise<string[]> {
      const rows = await db
        .select({ code: schema.countries.code })
        .from(schema.countries)
        .where(
          sql`${schema.countries.isActive} = true AND ${schema.countries.deletedAt} IS NULL`
        );
      return rows.map((r: { code: string }) => r.code.trim().toUpperCase());
    },

    async getActiveVisaTypes(): Promise<VisaTypeRecord[]> {
      return db
        .select({
          id: schema.visaTypes.id,
          destinationCode: schema.visaTypes.destinationCode,
          type: schema.visaTypes.type,
          maxStaySourceUrl: schema.visaTypes.maxStaySourceUrl,
        })
        .from(schema.visaTypes)
        .where(
          sql`${schema.visaTypes.isActive} = true AND ${schema.visaTypes.deletedAt} IS NULL`
        );
    },

    async getExistingEligibilities(): Promise<ExistingEligibilityRecord[]> {
      return db
        .select({
          id: schema.visaEligibility.id,
          destinationCode: schema.visaEligibility.destinationCode,
          passportCode: schema.visaEligibility.passportCode,
          visaTypeId: schema.visaEligibility.visaTypeId,
          eligibilityStatus: schema.visaEligibility.eligibilityStatus,
          maxStayDays: schema.visaEligibility.maxStayDays,
          isActive: schema.visaEligibility.isActive,
          deletedAt: schema.visaEligibility.deletedAt,
        })
        .from(schema.visaEligibility);
    },

    async updateMaxStay(records: MaxStayUpdateRecord[]): Promise<void> {
      for (const record of records) {
        await db
          .update(schema.visaTypes)
          .set({
            maxStay: record.maxStayDays,
            maxStaySourceUrl: record.sourceUrl,
            maxStayUpdatedAt: record.updatedAt,
          })
          .where(
            sql`${schema.visaTypes.id} = ${record.visaTypeId} AND (${schema.visaTypes.maxStaySourceUrl} IS NULL OR ${schema.visaTypes.maxStaySourceUrl} = ${record.sourceUrl})`
          );
      }
    },

    async upsertEligibilities(
      records: EligibilityUpsertRecord[],
      batchSize: number
    ): Promise<void> {
      if (!Number.isInteger(batchSize) || batchSize < 1) {
        throw new Error(
          `batchSize must be a positive integer, received ${batchSize}`
        );
      }

      const cappedBatchSize = Math.min(batchSize, D1_MAX_ELIGIBILITY_BATCH);

      for (let i = 0; i < records.length; i += cappedBatchSize) {
        const batch = records.slice(i, i + cappedBatchSize);
        await db
          .insert(schema.visaEligibility)
          .values(batch)
          .onConflictDoUpdate({
            target: [
              schema.visaEligibility.destinationCode,
              schema.visaEligibility.passportCode,
              schema.visaEligibility.visaTypeId,
            ],
            set: {
              // Only update eligibilityStatus, maxStayDays, lastUpdated, updatedAt
              // when the incoming values differ from stored values.
              // Preserve admin-set isActive/deletedAt (handled in diffEligibilityRows).
              eligibilityStatus: sql`CASE
                WHEN ${schema.visaEligibility.eligibilityStatus} <> excluded.eligibility_status
                THEN excluded.eligibility_status
                ELSE ${schema.visaEligibility.eligibilityStatus}
              END`,
              maxStayDays: sql`CASE
                WHEN ${schema.visaEligibility.maxStayDays} IS NOT excluded.max_stay_days
                THEN excluded.max_stay_days
                ELSE ${schema.visaEligibility.maxStayDays}
              END`,
              lastUpdated: sql`CASE
                WHEN ${schema.visaEligibility.eligibilityStatus} <> excluded.eligibility_status
                  OR ${schema.visaEligibility.maxStayDays} IS NOT excluded.max_stay_days
                THEN excluded.last_updated
                ELSE ${schema.visaEligibility.lastUpdated}
              END`,
              updatedAt: sql`excluded.updated_at`,
            },
            where: sql`${schema.visaEligibility.eligibilityStatus} <> excluded.eligibility_status
              OR ${schema.visaEligibility.maxStayDays} IS NOT excluded.max_stay_days`,
          });
      }
    },
  };
}

function buildDestinationVisaTypeMap(
  visaTypes: readonly VisaTypeRecord[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const vt of visaTypes) {
    // Only attach imported rules to tourist visa types.
    // Non-tourist visa types are managed separately and should not receive
    // eligibility rules from the passport-index dataset.
    if (vt.type.toLowerCase() !== "tourist") {
      continue;
    }
    const dest = vt.destinationCode.trim().toUpperCase();
    if (!map.has(dest)) {
      map.set(dest, vt.id);
    }
  }
  return map;
}

/**
 * Fetch `passport-index-tidy-iso2.csv`, diff against existing `visa_eligibility`
 * rows for countries present in `countries`, and idempotently upsert changes.
 */
export async function syncPassportIndex(
  options: SyncPassportIndexOptions = {}
): Promise<SyncPassportIndexSummary> {
  const {
    csvUrl = PASSPORT_INDEX_CSV_URL,
    fetchFn = globalThis.fetch,
    d1,
    store: providedStore,
    now = new Date(),
    batchSize = 500,
    logger = console,
  } = options;

  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new Error(
      `batchSize must be a positive integer, received ${batchSize}`
    );
  }

  const store = providedStore ?? (await createD1SyncStore(d1));

  logger.info(`Fetching passport index dataset from ${csvUrl}...`);
  const response = await fetchFn(csvUrl);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch passport-index dataset (${response.status} ${response.statusText})`
    );
  }

  const csvText = await response.text();
  const parsed = parsePassportIndexCsv(csvText);

  const countryCodes = await store.getActiveCountryCodes();
  const validCountryCodes = new Set(countryCodes);

  const visaTypes = await store.getActiveVisaTypes();
  const visaTypeIdByDestination = buildDestinationVisaTypeMap(visaTypes);

  const missingTouristTypeDestinations = countryCodes.filter(
    code => !visaTypeIdByDestination.has(code)
  );
  // Do not create placeholder tourist visa types. Report missing types
  // so they can be provisioned manually with verified data.
  if (missingTouristTypeDestinations.length > 0) {
    logger.warn(
      `Destinations missing active tourist visa type (cannot provision eligibility): ${missingTouristTypeDestinations.join(", ")}`
    );
  }

  const existingRows = await store.getExistingEligibilities();

  const diff = diffEligibilityRows({
    rows: parsed.rows,
    validCountryCodes,
    visaTypeIdByDestination,
    existingRows,
    now,
  });

  const changedRecords = [...diff.toInsert, ...diff.toUpdate];
  if (changedRecords.length > 0) {
    await store.upsertEligibilities(changedRecords, batchSize);
  }

  const maxStay = diffMaxStayRows({
    rows: parsed.rows,
    validCountryCodes,
    visaTypes,
    now,
  });
  if (store.updateMaxStay && maxStay.updates.length > 0) {
    await store.updateMaxStay(maxStay.updates);
  }

  const summary: SyncPassportIndexSummary = {
    totalCsvRows: parsed.totalDataRows,
    validPairs: diff.toInsert.length + diff.toUpdate.length + diff.unchanged,
    inserted: diff.toInsert.length,
    updated: diff.toUpdate.length,
    missingTouristTypeDestinations,
    softDeleteConflicts: diff.softDeleteConflicts,
    unchanged: diff.unchanged,
    skippedSelf: parsed.skippedSelf,
    skippedMissingCountry: diff.skippedMissingCountry,
    skippedMalformed: parsed.skippedMalformed,
    skippedUnknownRequirement: parsed.skippedUnknownRequirement,
  };

  logger.info(
    `Passport index sync complete: inserted=${summary.inserted}, updated=${summary.updated}, unchanged=${summary.unchanged}, skippedSelf=${summary.skippedSelf}, skippedMissingCountry=${summary.skippedMissingCountry}`
  );

  return summary;
}

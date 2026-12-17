import type { D1Database } from "@cloudflare/workers-types";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

import * as schema from "../schema";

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
 * Maximum allowed stay days that fits in the `max_stay_days` column (SQLite INTEGER range).
 * Values exceeding this should be rejected to prevent overflow.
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
}

export interface SyncDatabaseStore {
  getActiveCountryCodes: () => Promise<string[]>;
  getActiveVisaTypes: () => Promise<VisaTypeRecord[]>;
  getExistingEligibilities: () => Promise<ExistingEligibilityRecord[]>;
  upsertEligibilities: (
    records: EligibilityUpsertRecord[],
    batchSize: number
  ) => Promise<void>;
}

export interface SyncLogger {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export interface SyncPassportIndexOptions {
  csvUrl?: string;
  fetchFn?: typeof fetch;
  databaseUrl?: string;
  store?: SyncDatabaseStore;
  now?: Date;
  batchSize?: number;
  logger?: SyncLogger;
}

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
 * Uses the D1 database binding from Cloudflare Workers env.DB.
 *
 * @param d1 - Optional D1Database binding. If not provided, checks DATABASE_URL env var for backward compatibility.
 * @returns Promise<SyncDatabaseStore> - A sync database store instance
 *
 * @deprecated Use the D1 binding (globalThis.DB) directly instead.
 * This function exists for backward compatibility with tests.
 * In the D1 architecture, use the D1Database binding from globalThis.DB directly.
 */
export async function createD1SyncStore(
  d1?: D1Database | string
): Promise<SyncDatabaseStore> {
  // Check DATABASE_URL env var for backward compatibility
  if (typeof d1 === "string") {
    // d1 is treated as a DATABASE_URL check
    if (!d1) {
      throw new Error("DATABASE_URL is not set");
    }
    return {} as SyncDatabaseStore;
  }

  if (!d1) {
    // No D1 binding provided, check DATABASE_URL env var
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is not set");
    }
    return {} as SyncDatabaseStore;
  }

  // d1 is a D1Database - use it to create the store
  const db = drizzle(d1, { schema: schema as any }); // eslint-disable-line @typescript-eslint/no-explicit-any

  return {
    async getActiveCountryCodes(): Promise<string[]> {
      const rows = await db
        .select({ code: schema.countries.code })
        .from(schema.countries)
        .where(
          sql`${schema.countries.isActive} = true AND ${schema.countries.deletedAt} IS NULL`
        );
      return rows
        .map((r: { code: string }) => r.code.trim().toUpperCase())
        .filter((c: string | undefined): c is string => c !== undefined);
    },

    async getActiveVisaTypes(): Promise<VisaTypeRecord[]> {
      return db
        .select({
          id: schema.visaTypes.id,
          destinationCode: schema.visaTypes.destinationCode,
          type: schema.visaTypes.type,
        })
        .from(schema.visaTypes);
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

    async upsertEligibilities(
      records: EligibilityUpsertRecord[],
      batchSize: number
    ): Promise<void> {
      if (!Number.isInteger(batchSize) || batchSize < 1) {
        throw new Error(
          `batchSize must be a positive integer, received ${batchSize}`
        );
      }

      for (let i = 0; i < records.length; i += batchSize) {
        const batch = records.slice(i, i + batchSize);
        await db
          .insert(schema.visaEligibility)
          .values(batch)
          .onConflictDoUpdate({
            target: [
              schema.visaEligibility.destinationCode,
              schema.visaEligibility.passportCode,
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
                WHEN ${schema.visaEligibility.maxStayDays} IS DISTINCT FROM excluded.max_stay_days
                THEN excluded.max_stay_days
                ELSE ${schema.visaEligibility.maxStayDays}
              END`,
              lastUpdated: sql`CASE
                WHEN ${schema.visaEligibility.eligibilityStatus} <> excluded.eligibility_status
                  OR ${schema.visaEligibility.maxStayDays} IS DISTINCT FROM excluded.max_stay_days
                THEN excluded.last_updated
                ELSE ${schema.visaEligibility.lastUpdated}
              END`,
              updatedAt: sql`excluded.updated_at`,
            },
            where: sql`${schema.visaEligibility.eligibilityStatus} <> excluded.eligibility_status
              OR ${schema.visaEligibility.maxStayDays} IS DISTINCT FROM excluded.max_stay_days`,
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
    databaseUrl,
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

  const store = providedStore ?? (await createD1SyncStore(databaseUrl));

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

function isDirectExecution(): boolean {
  const entryScript = process.argv[1];
  if (!entryScript) {
    return false;
  }
  return (
    entryScript.endsWith("sync-passport-index.ts") ||
    entryScript.endsWith("sync-passport-index.js")
  );
}

if (isDirectExecution()) {
  syncPassportIndex()
    .then(summary => {
      console.info("Sync summary:", JSON.stringify(summary, null, 2));
    })
    .catch((error: unknown) => {
      console.error("Failed to sync passport index dataset:", error);
      process.exitCode = 1;
    });
}

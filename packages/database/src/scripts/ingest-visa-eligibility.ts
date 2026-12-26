import type { D1Database } from "@cloudflare/workers-types";
import { sql } from "drizzle-orm";

import {
  D1_MAX_BOUND_PARAMETERS,
  rowsPerD1Statement,
} from "../d1-bound-parameters";
import {
  ELIGIBILITY_STATUSES,
  type EligibilityStatus,
  MAX_STAY_DAYS_LIMIT,
} from "../eligibility-status";

/**
 * Visa eligibility ingestion from two live community sources.
 *
 * Contract:
 * - Both sources carry a rule for the pair and say the same thing: the rule is
 *   written straight to `visa_eligibility`.
 * - The sources disagree, in status or in stay length: a proposal is queued for
 *   an admin and nothing is written to `visa_eligibility`.
 * - Only one source carries the pair: nothing is applied and nothing is queued.
 *
 * A status spelled differently between sources counts as a disagreement, and so
 * does a stay given in days by one and in months by the other, because the
 * second one has no day count to compare and is not derived.
 */

export const TRAVELNOW_MATRIX_URL =
  "https://travelnow.info/open-data/visa-matrix.csv";
export const TRAVELNOW_SOURCES_URL =
  "https://travelnow.info/open-data/sources.csv";
export const RIEDEL_ALL_URL =
  "https://riedel-david.github.io/Visa-requirements/all.json";
export const RIEDEL_STATUS_URL =
  "https://riedel-david.github.io/Visa-requirements/status.json";

/** travelnow rebuilds daily; three days of slack before the job refuses to run. */
export const TRAVELNOW_MAX_AGE_HOURS = 72;
/** Riedel publishes weekly; three weeks of slack. */
export const RIEDEL_MAX_AGE_DAYS = 21;

export const TRAVELNOW_HEADER = [
  "passport_iso2",
  "passport_name",
  "destination_iso2",
  "destination_name",
  "status",
  "days",
  "source",
  "source_passport",
  "status_since",
  "effective_date",
  "pending_agreement_signed",
  "confidence",
] as const;

const TRAVELNOW_STATUS_MAP: Record<string, EligibilityStatus> = {
  vf: ELIGIBILITY_STATUSES.VISA_FREE,
  voa: ELIGIBILITY_STATUSES.ON_ARRIVAL,
  eta: ELIGIBILITY_STATUSES.ETA,
  // An e-visa is applied for online before travel and granted before the flight,
  // which is the same shape as an ETA. Filing it as required made every passport
  // it covers look weaker than it is, and it is why our passport-power numbers
  // read well under the published ones.
  ev: ELIGIBILITY_STATUSES.ETA,
  vr: ELIGIBILITY_STATUSES.REQUIRED,
  ban: ELIGIBILITY_STATUSES.NOT_ALLOWED,
  idc: ELIGIBILITY_STATUSES.VISA_FREE,
};

const RIEDEL_STATUS_MAP: Record<string, EligibilityStatus> = {
  visa_free: ELIGIBILITY_STATUSES.VISA_FREE,
  visa_on_arrival: ELIGIBILITY_STATUSES.ON_ARRIVAL,
  eta: ELIGIBILITY_STATUSES.ETA,
  // Same reasoning as travelnow's "ev": an e-visa is an online grant before
  // travel, not an application at a consulate.
  evisa: ELIGIBILITY_STATUSES.ETA,
  visa_required: ELIGIBILITY_STATUSES.REQUIRED,
  // "Admission refused" is what not_allowed means: the traveller is not
  // admitted. The dataset carries 53 of these (AM to AZ, BD to LY, BD to SD).
  admission_refused: ELIGIBILITY_STATUSES.NOT_ALLOWED,
  no_admission: ELIGIBILITY_STATUSES.NOT_ALLOWED,
  travel_ban: ELIGIBILITY_STATUSES.NOT_ALLOWED,
  id_card: ELIGIBILITY_STATUSES.VISA_FREE,
};

const ISO2_REGEX = /^[A-Z]{2}$/;
const DAYS_REGEX = /^\d+$/;

export class StaleSourceError extends Error {
  constructor(
    readonly source: string,
    readonly checkedAt: Date | null,
    readonly maxAgeHours: number
  ) {
    super(
      checkedAt
        ? `${source} has not refreshed since ${checkedAt.toISOString()}, older than ${maxAgeHours}h. Refusing to ingest stale rows.`
        : `${source} reports no refresh timestamp. Refusing to ingest rows of unknown age.`
    );
    this.name = "StaleSourceError";
  }
}

export class ConsensusViolationError extends Error {
  constructor(
    readonly destinationCode: string,
    readonly passportCode: string
  ) {
    super(
      `Refusing to apply ${destinationCode}->${passportCode}: the two sources disagree, so it belongs in the proposal queue.`
    );
    this.name = "ConsensusViolationError";
  }
}

/**
 * Thrown when a run drops the pairs of a country that is inactive or
 * soft-deleted while `visa_eligibility` still holds active rows for it.
 *
 * That combination means the site keeps serving a country from rows the sync
 * has stopped maintaining: exactly what Kiribati did for nine months behind a
 * deleted flag. The run writes everything else first, so failing here costs no
 * rows; it only makes the cron red until someone restores the country or
 * archives its rows.
 */
export class InactiveCountryDropError extends Error {
  constructor(
    readonly countries: readonly DroppedCountry[],
    readonly pairs: number
  ) {
    super(
      `Ingest dropped ${pairs} pair(s) for ${countries.length} inactive or deleted country code(s): ${countries
        .map(
          country =>
            `${country.code}${country.holdsActiveRows ? " (still holds active rows)" : ""}`
        )
        .join(", ")}. Restore the country or archive its rows.`
    );
    this.name = "InactiveCountryDropError";
  }
}

export interface SourceObservation {
  status: EligibilityStatus;
  maxStayDays: number | null;
  observedAt: Date;
  sourceUrl: string | null;
  revision: string | null;
}

export type ObservationMap = Map<string, SourceObservation>;

export function pairKey(destinationCode: string, passportCode: string): string {
  return `${destinationCode}:${passportCode}`;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        value += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
      } else {
        value += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      cells.push(value);
      value = "";
    } else {
      value += char;
    }
  }
  cells.push(value);
  return cells;
}

function splitCsvLines(csvText: string): string[] {
  return csvText
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0);
}

function parseStayDays(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (!DAYS_REGEX.test(trimmed)) {
    return null;
  }
  const days = Number.parseInt(trimmed, 10);
  if (days <= 0 || days > MAX_STAY_DAYS_LIMIT) {
    return null;
  }
  return days;
}

/**
 * Turn a counter of unmapped source statuses into the reportable list.
 * Sorted by cost so the loudest gap is first.
 */
function describeUnknownStatuses(counts: Map<string, number>): string[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([status, rows]) => `${status} (${rows})`);
}

export interface ParsedTravelnow {
  rows: ObservationMap;
  totalRows: number;
  skippedMalformed: number;
  skippedUnknownStatus: number;
  /**
   * The distinct source status codes that no map entry covers, with how many
   * rows each cost. A non-empty list means the source published a vocabulary
   * this ingest does not understand, and those pairs are silently absent from
   * `visa_eligibility` unless it is reported.
   */
  unknownStatuses: string[];
  skippedSelf: number;
}

/**
 * Parse travelnow's `visa-matrix.csv`. Every row carries the status code and,
 * when the source states one, the stay in days.
 */
export function parseTravelnowMatrix(
  csvText: string,
  observedAt: Date
): ParsedTravelnow {
  const lines = splitCsvLines(csvText);
  if (lines.length === 0) {
    throw new Error("travelnow matrix is empty");
  }

  const header = parseCsvLine(lines[0]).map(cell => cell.trim());
  const expected = [...TRAVELNOW_HEADER];
  if (
    header.length !== expected.length ||
    expected.some((column, index) => header[index] !== column)
  ) {
    throw new Error(
      `travelnow matrix header changed: expected ${expected.join(",")}, received ${header.join(",")}`
    );
  }

  const rows: ObservationMap = new Map();
  let totalRows = 0;
  let skippedMalformed = 0;
  let skippedUnknownStatus = 0;
  let skippedSelf = 0;
  const unknownStatuses = new Map<string, number>();

  for (let index = 1; index < lines.length; index++) {
    totalRows++;
    const cells = parseCsvLine(lines[index]);
    if (cells.length < expected.length) {
      skippedMalformed++;
      continue;
    }
    const passportCode = cells[0].trim().toUpperCase();
    const destinationCode = cells[2].trim().toUpperCase();
    if (!ISO2_REGEX.test(passportCode) || !ISO2_REGEX.test(destinationCode)) {
      skippedMalformed++;
      continue;
    }
    if (passportCode === destinationCode) {
      skippedSelf++;
      continue;
    }
    const rawStatus = cells[4].trim().toLowerCase();
    const status = TRAVELNOW_STATUS_MAP[rawStatus];
    if (!status) {
      skippedUnknownStatus++;
      unknownStatuses.set(rawStatus, (unknownStatuses.get(rawStatus) ?? 0) + 1);
      continue;
    }
    rows.set(pairKey(destinationCode, passportCode), {
      status,
      maxStayDays: parseStayDays(cells[5] ?? ""),
      observedAt,
      sourceUrl: TRAVELNOW_MATRIX_URL,
      revision: null,
    });
  }

  return {
    rows,
    totalRows,
    skippedMalformed,
    skippedUnknownStatus,
    unknownStatuses: describeUnknownStatuses(unknownStatuses),
    skippedSelf,
  };
}

export interface TravelnowSourceRow {
  passportCode: string;
  pageEditedAt: Date | null;
  lastCheckedAt: Date | null;
  revisionUrl: string | null;
}

export interface ParsedTravelnowSources {
  byPassport: Map<string, TravelnowSourceRow>;
  latestCheckedAt: Date | null;
}

/** Parse travelnow's `sources.csv`, which dates each passport's Wikipedia revision. */
export function parseTravelnowSources(csvText: string): ParsedTravelnowSources {
  const lines = splitCsvLines(csvText);
  if (lines.length === 0) {
    throw new Error("travelnow sources file is empty");
  }
  const header = parseCsvLine(lines[0]).map(cell => cell.trim());
  const required = [
    "passport_iso2",
    "wikipedia_page",
    "revision_url",
    "page_edited_at",
    "last_checked",
  ];
  if (required.some(column => !header.includes(column))) {
    throw new Error(
      `travelnow sources header changed: expected ${required.join(",")}, received ${header.join(",")}`
    );
  }
  const index = (name: string): number => header.indexOf(name);
  const byPassport = new Map<string, TravelnowSourceRow>();
  let latestCheckedAt: Date | null = null;

  for (let line = 1; line < lines.length; line++) {
    const cells = parseCsvLine(lines[line]);
    const passportCode = (cells[index("passport_iso2")] ?? "")
      .trim()
      .toUpperCase();
    if (!ISO2_REGEX.test(passportCode)) {
      continue;
    }
    const pageEditedAt = parseTimestamp(cells[index("page_edited_at")] ?? "");
    const lastCheckedAt = parseTimestamp(cells[index("last_checked")] ?? "");
    if (
      lastCheckedAt &&
      (!latestCheckedAt || lastCheckedAt > latestCheckedAt)
    ) {
      latestCheckedAt = lastCheckedAt;
    }
    byPassport.set(passportCode, {
      passportCode,
      pageEditedAt,
      lastCheckedAt,
      revisionUrl: (cells[index("revision_url")] ?? "").trim() || null,
    });
  }

  return { byPassport, latestCheckedAt };
}

function parseTimestamp(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export interface ParsedRiedel {
  rows: ObservationMap;
  totalRows: number;
  skippedUnknownStatus: number;
  /** Distinct unmapped source statuses, with the row count each cost. */
  unknownStatuses: string[];
  skippedMalformed: number;
}

interface RiedelRecord {
  destination?: unknown;
  status?: unknown;
  allowed_stay_days?: unknown;
  allowed_stay_raw?: unknown;
  source_url?: unknown;
  source_revision?: unknown;
}

/**
 * Parse Riedel's `all.json`. Stay length is taken only from
 * `allowed_stay_days`; a raw "3 months" is deliberately not converted, so a
 * source that states months instead of days shows up as a disagreement.
 */
export function parseRiedelDataset(
  jsonText: string,
  observedAt: Date
): ParsedRiedel {
  const parsed: unknown = JSON.parse(jsonText);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("passports" in parsed) ||
    typeof (parsed as { passports: unknown }).passports !== "object" ||
    (parsed as { passports: unknown }).passports === null
  ) {
    throw new Error("Riedel dataset shape changed: missing passports object");
  }

  const passports = (parsed as { passports: Record<string, RiedelRecord[]> })
    .passports;
  const rows: ObservationMap = new Map();
  let totalRows = 0;
  let skippedUnknownStatus = 0;
  let skippedMalformed = 0;
  const unknownStatuses = new Map<string, number>();

  for (const [passportCodeRaw, records] of Object.entries(passports)) {
    const passportCode = passportCodeRaw.trim().toUpperCase();
    if (!ISO2_REGEX.test(passportCode) || !Array.isArray(records)) {
      skippedMalformed++;
      continue;
    }
    for (const record of records) {
      totalRows++;
      const destinationCode =
        typeof record.destination === "string"
          ? record.destination.trim().toUpperCase()
          : "";
      if (
        !ISO2_REGEX.test(destinationCode) ||
        destinationCode === passportCode
      ) {
        skippedMalformed++;
        continue;
      }
      const rawStatus =
        typeof record.status === "string" ? record.status.toLowerCase() : "";
      const status = RIEDEL_STATUS_MAP[rawStatus];
      if (!status) {
        skippedUnknownStatus++;
        unknownStatuses.set(
          rawStatus,
          (unknownStatuses.get(rawStatus) ?? 0) + 1
        );
        continue;
      }
      const stay =
        typeof record.allowed_stay_days === "number" &&
        Number.isInteger(record.allowed_stay_days) &&
        record.allowed_stay_days > 0 &&
        record.allowed_stay_days <= MAX_STAY_DAYS_LIMIT
          ? record.allowed_stay_days
          : null;
      rows.set(pairKey(destinationCode, passportCode), {
        status,
        maxStayDays: stay,
        observedAt,
        sourceUrl:
          typeof record.source_url === "string" ? record.source_url : null,
        revision:
          typeof record.source_revision === "string"
            ? record.source_revision
            : null,
      });
    }
  }

  return {
    rows,
    totalRows,
    skippedUnknownStatus,
    unknownStatuses: describeUnknownStatuses(unknownStatuses),
    skippedMalformed,
  };
}

export interface RiedelStatus {
  lastCheckedAt: Date | null;
  runStatus: string | null;
}

/** Parse Riedel's `status.json`, written on every pipeline run. */
export function parseRiedelStatus(jsonText: string): RiedelStatus {
  const parsed: unknown = JSON.parse(jsonText);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Riedel status file shape changed: not an object");
  }
  const record = parsed as Record<string, unknown>;
  return {
    lastCheckedAt:
      typeof record.last_checked_at === "string"
        ? parseTimestamp(record.last_checked_at)
        : null,
    runStatus:
      typeof record.last_run_status === "string"
        ? record.last_run_status
        : null,
  };
}

export interface FreshnessCheck {
  source: string;
  checkedAt: Date | null;
  maxAgeHours: number;
}

/**
 * Refuse to run when a source has stopped moving. A stale source would
 * otherwise be re-ingested as if it were today's answer.
 */
export function assertSourcesFresh(
  checks: readonly FreshnessCheck[],
  now: Date
): void {
  for (const check of checks) {
    if (!check.checkedAt) {
      throw new StaleSourceError(check.source, null, check.maxAgeHours);
    }
    const ageHours =
      (now.getTime() - check.checkedAt.getTime()) / (1000 * 60 * 60);
    if (ageHours > check.maxAgeHours) {
      throw new StaleSourceError(
        check.source,
        check.checkedAt,
        check.maxAgeHours
      );
    }
  }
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
  /** A dated rule: the status holds only between these. Null means no window. */
  validFrom?: Date | null;
  validUntil?: Date | null;
  /**
   * Set when a person read this pair on a government page, with the page and the
   * date. Such a row outranks both datasets and the ingest does not touch it.
   */
  sourceUrl?: string | null;
  sourceKind?: string | null;
}

/**
 * A row a person read on a government page, rather than one the ingest wrote.
 *
 * source_kind says so outright; source_url alone is the older signal and counts too,
 * because a URL on the row means somebody opened that page and recorded it.
 */
export function isAuthorityRow(
  existing: ExistingEligibilityRecord | undefined
): boolean {
  if (!existing) return false;
  if (existing.sourceKind === "authority") return true;
  return Boolean(existing.sourceUrl && existing.sourceUrl.trim().length > 0);
}

export interface ConsensusApplyRecord {
  destinationCode: string;
  passportCode: string;
  visaTypeId: number;
  status: EligibilityStatus;
  maxStayDays: number | null;
  /** Both source values travel with the row so the store can re-check them. */
  travelnowStatus: EligibilityStatus;
  travelnowMaxStayDays: number | null;
  riedelStatus: EligibilityStatus;
  riedelMaxStayDays: number | null;
  observedAt: Date;
  updatedAt: Date;
}

export interface ProposalRecord {
  destinationCode: string;
  passportCode: string;
  visaTypeId: number;
  currentStatus: string | null;
  currentMaxStayDays: number | null;
  travelnowStatus: EligibilityStatus;
  travelnowMaxStayDays: number | null;
  travelnowObservedAt: Date;
  riedelStatus: EligibilityStatus;
  riedelMaxStayDays: number | null;
  riedelObservedAt: Date;
  riedelRevision: string | null;
  changeKind:
    | "status"
    | "max_stay"
    | "status_and_max_stay"
    | "missing_rule"
    | "expired_window";
  detectedAt: Date;
}

/**
 * Why a pair was dropped because of the country it names: either we have never
 * held that code, or we hold it and excluded it. A destination with no visa
 * type is a third reason, counted separately, since no country is at fault.
 */
export type DroppedCountryReason = "unknown_country" | "inactive_country";

/** One country whose pairs this run dropped, with what it cost. */
export interface DroppedCountry {
  code: string;
  reason: DroppedCountryReason;
  /** Pairs dropped because of this code in this run. */
  pairs: number;
  /**
   * Whether `visa_eligibility` still holds active rows naming this code. When
   * true the sync has stopped maintaining a country the site still serves.
   */
  holdsActiveRows: boolean;
}

export interface IngestPlan {
  toApply: ConsensusApplyRecord[];
  proposals: ProposalRecord[];
  unchanged: number;
  skippedSingleSource: number;
  /** Pairs dropped because a country code is not in `countries` at all. */
  skippedUnknownCountry: number;
  /** Pairs dropped because the country is inactive or soft-deleted. */
  skippedInactiveCountry: number;
  /** Pairs dropped because the destination has no active tourist visa type. */
  skippedNoVisaType: number;
  skippedInactiveRule: number;
  /** Rows an editor verified against a government page; both branches skip them. */
  skippedAuthority: number;
  agreedPairs: number;
  disagreedPairs: number;
  droppedCountries: DroppedCountry[];
}

export interface BuildIngestPlanParams {
  travelnow: ObservationMap;
  riedel: ObservationMap;
  validCountryCodes: ReadonlySet<string>;
  /**
   * Codes that exist in `countries` but are inactive or soft-deleted, so a
   * dropped pair can be attributed to an exclusion rather than to a country we
   * have never seen. Omitted means every missing code is reported as unknown.
   */
  inactiveCountryCodes?: ReadonlySet<string>;
  visaTypeIdByDestination: ReadonlyMap<string, number>;
  existingRows: readonly ExistingEligibilityRecord[];
  now?: Date;
}

function changeKindFor(
  existing: ExistingEligibilityRecord | undefined,
  travelnow: SourceObservation,
  riedel: SourceObservation
): ProposalRecord["changeKind"] {
  if (!existing) {
    return "missing_rule";
  }
  const statusDiffers = existing.eligibilityStatus !== travelnow.status;
  const stayDiffers = (existing.maxStayDays ?? null) !== travelnow.maxStayDays;
  if (statusDiffers && stayDiffers) {
    return "status_and_max_stay";
  }
  if (statusDiffers) {
    return "status";
  }
  if (stayDiffers) {
    return "max_stay";
  }
  // The stored rule already matches one of the two values; the disagreement is
  // between the sources, so record it against the field they differ on.
  return travelnow.status !== riedel.status ? "status" : "max_stay";
}

/**
 * Decide, for every pair both sources carry, whether it is applied or queued.
 * A pair is applied only when both sources state the same status and the same
 * stay length; every other outcome leaves `visa_eligibility` untouched.
 */
export function buildIngestPlan({
  travelnow,
  riedel,
  validCountryCodes,
  inactiveCountryCodes = new Set<string>(),
  visaTypeIdByDestination,
  existingRows,
  now = new Date(),
}: BuildIngestPlanParams): IngestPlan {
  const existingByKey = new Map<string, ExistingEligibilityRecord>();
  for (const record of existingRows) {
    existingByKey.set(
      `${record.destinationCode}:${record.passportCode}:${record.visaTypeId}`,
      record
    );
  }

  const plan: IngestPlan = {
    toApply: [],
    proposals: [],
    unchanged: 0,
    skippedSingleSource: 0,
    skippedUnknownCountry: 0,
    skippedInactiveCountry: 0,
    skippedNoVisaType: 0,
    skippedInactiveRule: 0,
    skippedAuthority: 0,
    agreedPairs: 0,
    disagreedPairs: 0,
    droppedCountries: [],
  };

  // A country that still holds active rows while the sync excludes it is a
  // country the site serves from data nobody maintains any more. Recording it
  // is what turns a silent drop into something a run can refuse to hide.
  const codesWithActiveRows = new Set<string>();
  for (const record of existingRows) {
    if (record.isActive && record.deletedAt === null) {
      codesWithActiveRows.add(record.destinationCode);
      codesWithActiveRows.add(record.passportCode);
    }
  }

  const droppedByCode = new Map<string, DroppedCountry>();
  const dropCountry = (code: string): void => {
    const counted = droppedByCode.get(code);
    if (counted) {
      counted.pairs++;
      return;
    }
    droppedByCode.set(code, {
      code,
      reason: inactiveCountryCodes.has(code)
        ? "inactive_country"
        : "unknown_country",
      pairs: 1,
      holdsActiveRows: codesWithActiveRows.has(code),
    });
  };

  for (const [key, travelnowRow] of travelnow) {
    const riedelRow = riedel.get(key);
    if (!riedelRow) {
      plan.skippedSingleSource++;
      continue;
    }
    const [destinationCode, passportCode] = key.split(":");
    // The destination decides the visa type, so a pair missing on both ends is
    // attributed to it rather than counted twice.
    if (!validCountryCodes.has(destinationCode)) {
      dropCountry(destinationCode);
      continue;
    }
    if (!validCountryCodes.has(passportCode)) {
      dropCountry(passportCode);
      continue;
    }
    const visaTypeId = visaTypeIdByDestination.get(destinationCode);
    if (!visaTypeId) {
      plan.skippedNoVisaType++;
      continue;
    }

    const existing = existingByKey.get(
      `${destinationCode}:${passportCode}:${visaTypeId}`
    );
    if (existing && (!existing.isActive || existing.deletedAt !== null)) {
      plan.skippedInactiveRule++;
      continue;
    }

    // A row a person read on a government page outranks both datasets. Applying a
    // consensus value over it would undo a verification, and queueing a proposal for
    // it would put settled work back in front of an editor every night, so both
    // branches skip it here rather than each deciding for itself.
    if (isAuthorityRow(existing)) {
      plan.skippedAuthority++;
      continue;
    }

    const agreed =
      travelnowRow.status === riedelRow.status &&
      (travelnowRow.maxStayDays ?? null) === (riedelRow.maxStayDays ?? null);

    if (!agreed) {
      plan.disagreedPairs++;
      plan.proposals.push({
        destinationCode,
        passportCode,
        visaTypeId,
        currentStatus: existing?.eligibilityStatus ?? null,
        currentMaxStayDays: existing?.maxStayDays ?? null,
        travelnowStatus: travelnowRow.status,
        travelnowMaxStayDays: travelnowRow.maxStayDays,
        travelnowObservedAt: travelnowRow.observedAt,
        riedelStatus: riedelRow.status,
        riedelMaxStayDays: riedelRow.maxStayDays,
        riedelObservedAt: riedelRow.observedAt,
        riedelRevision: riedelRow.revision,
        changeKind: changeKindFor(existing, travelnowRow, riedelRow),
        detectedAt: now,
      });
      continue;
    }

    plan.agreedPairs++;
    const unchanged =
      existing &&
      existing.eligibilityStatus === travelnowRow.status &&
      (existing.maxStayDays ?? null) === (travelnowRow.maxStayDays ?? null);
    if (unchanged) {
      plan.unchanged++;
      continue;
    }

    plan.toApply.push({
      destinationCode,
      passportCode,
      visaTypeId,
      status: travelnowRow.status,
      maxStayDays: travelnowRow.maxStayDays,
      travelnowStatus: travelnowRow.status,
      travelnowMaxStayDays: travelnowRow.maxStayDays,
      riedelStatus: riedelRow.status,
      riedelMaxStayDays: riedelRow.maxStayDays,
      observedAt:
        travelnowRow.observedAt > riedelRow.observedAt
          ? travelnowRow.observedAt
          : riedelRow.observedAt,
      updatedAt: now,
    });
  }

  plan.droppedCountries = [...droppedByCode.values()].sort(
    (a, b) => b.pairs - a.pairs || a.code.localeCompare(b.code)
  );
  for (const dropped of plan.droppedCountries) {
    if (dropped.reason === "inactive_country") {
      plan.skippedInactiveCountry += dropped.pairs;
    } else {
      plan.skippedUnknownCountry += dropped.pairs;
    }
  }

  return plan;
}

/**
 * The single guard the apply path depends on. Exported so the D1 store, the
 * tests and any future caller share one definition of "the sources agree".
 */
export function assertConsensusAgreement(record: ConsensusApplyRecord): void {
  if (
    record.travelnowStatus !== record.riedelStatus ||
    (record.travelnowMaxStayDays ?? null) !== (record.riedelMaxStayDays ?? null)
  ) {
    throw new ConsensusViolationError(
      record.destinationCode,
      record.passportCode
    );
  }
}

export interface WindowProposalResult {
  proposals: ProposalRecord[];
  expired: number;
  notStarted: number;
  unqueued: number;
}

export interface BuildWindowProposalsParams {
  existingRows: readonly ExistingEligibilityRecord[];
  travelnow: ObservationMap;
  riedel: ObservationMap;
  now?: Date;
}

/**
 * Queue a proposal for every row whose validity window has closed, or has not
 * opened yet.
 *
 * A dated rule stops being a statement about today when its window ends, and it
 * is not a statement about today before its window begins. Either way the row
 * must go in front of an editor rather than keep being served, and the proposal
 * queue is where an editor already looks. No status value is invented for it.
 *
 * A proposal carries both source values, so only a pair both sources still carry
 * can be queued: a fabricated source value would make the queue claim something
 * nobody observed. Those rows are counted in `unqueued` so the run's log shows
 * them instead of dropping them silently.
 *
 * A pair the two sources disagree on is already queued by `buildIngestPlan`; it
 * is not queued a second time here.
 */
export function buildWindowProposals({
  existingRows,
  travelnow,
  riedel,
  now = new Date(),
}: BuildWindowProposalsParams): WindowProposalResult {
  const result: WindowProposalResult = {
    proposals: [],
    expired: 0,
    notStarted: 0,
    unqueued: 0,
  };

  for (const row of existingRows) {
    if (!row.isActive || row.deletedAt !== null) {
      continue;
    }
    const closed =
      row.validUntil !== null &&
      row.validUntil !== undefined &&
      row.validUntil.getTime() <= now.getTime();
    const notOpen =
      row.validFrom !== null &&
      row.validFrom !== undefined &&
      row.validFrom.getTime() > now.getTime();
    if (!closed && !notOpen) {
      continue;
    }
    if (closed) {
      result.expired++;
    }
    if (notOpen) {
      result.notStarted++;
    }

    const key = pairKey(row.destinationCode, row.passportCode);
    const travelnowRow = travelnow.get(key);
    const riedelRow = riedel.get(key);
    if (!travelnowRow || !riedelRow) {
      result.unqueued++;
      continue;
    }
    const sourcesAgree =
      travelnowRow.status === riedelRow.status &&
      (travelnowRow.maxStayDays ?? null) === (riedelRow.maxStayDays ?? null);
    if (!sourcesAgree) {
      continue;
    }

    result.proposals.push({
      destinationCode: row.destinationCode,
      passportCode: row.passportCode,
      visaTypeId: row.visaTypeId,
      currentStatus: row.eligibilityStatus,
      currentMaxStayDays: row.maxStayDays,
      travelnowStatus: travelnowRow.status,
      travelnowMaxStayDays: travelnowRow.maxStayDays,
      travelnowObservedAt: travelnowRow.observedAt,
      riedelStatus: riedelRow.status,
      riedelMaxStayDays: riedelRow.maxStayDays,
      riedelObservedAt: riedelRow.observedAt,
      riedelRevision: riedelRow.revision,
      changeKind: "expired_window",
      detectedAt: now,
    });
  }

  return result;
}

export interface VisaTypeRecord {
  id: number;
  destinationCode: string;
  type: string;
}

export interface IngestDatabaseStore {
  getActiveCountryCodes: () => Promise<string[]>;
  /**
   * Codes that exist in `countries` but are excluded from the sync, so a
   * dropped pair is reported as a deliberate exclusion instead of an unknown
   * code. Both mean no row is written; only one of them is somebody's decision.
   */
  getInactiveCountryCodes: () => Promise<string[]>;
  getActiveVisaTypes: () => Promise<VisaTypeRecord[]>;
  getExistingEligibilities: () => Promise<ExistingEligibilityRecord[]>;
  applyConsensus: (
    records: readonly ConsensusApplyRecord[],
    batchSize: number
  ) => Promise<void>;
  upsertProposals: (
    records: readonly ProposalRecord[],
    batchSize: number
  ) => Promise<void>;
  /**
   * Close pending proposals whose pair now carries an authority rule. An
   * editor read that pair on a government page, so the disagreement the
   * proposal was filed for is settled, and the row must not sit in the queue
   * waiting for a decision nobody needs to make. Returns how many closed.
   */
  supersedeProposalsWithAuthorityRule: (now: Date) => Promise<number>;
}

export interface IngestLogger {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
}

export interface RunIngestOptions {
  d1?: D1Database;
  store?: IngestDatabaseStore;
  fetchFn?: typeof fetch;
  now?: Date;
  batchSize?: number;
  logger?: IngestLogger;
  travelnowMatrixUrl?: string;
  travelnowSourcesUrl?: string;
  riedelAllUrl?: string;
  riedelStatusUrl?: string;
  /** Skip the freshness guard. Only for tests and local dry runs. */
  skipFreshnessCheck?: boolean;
}

export interface IngestSummary {
  travelnowRows: number;
  riedelRows: number;
  agreedPairs: number;
  disagreedPairs: number;
  applied: number;
  proposalsQueued: number;
  unchanged: number;
  skippedSingleSource: number;
  /** Pairs dropped for a country code `countries` does not have at all. */
  skippedUnknownCountry: number;
  /** Pairs dropped for a country that is inactive or soft-deleted. */
  skippedInactiveCountry: number;
  /** Pairs dropped for a destination with no active tourist visa type. */
  skippedNoVisaType: number;
  skippedInactiveRule: number;
  /** Rows skipped because an editor had verified them against a government page. */
  skippedAuthority: number;
  /** Pending proposals closed because an authority rule now covers their pair. */
  supersededProposals: number;
  /** Rows whose valid_until has passed, and whose valid_from has not opened. */
  windowExpired: number;
  windowNotStarted: number;
  /** Window breaches that could not be queued because a source lost the pair. */
  windowUnqueued: number;
  /** The countries behind the two country counters, with what each one cost. */
  droppedCountries: DroppedCountry[];
  travelnowCheckedAt: string | null;
  riedelCheckedAt: string | null;
  /**
   * Source statuses with no map entry, per source. Non-empty means pairs were
   * dropped instead of stored, so the run reports it rather than passing.
   */
  travelnowUnknownStatuses: string[];
  riedelUnknownStatuses: string[];
}

export function buildDestinationVisaTypeMap(
  visaTypes: readonly VisaTypeRecord[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const visaType of visaTypes) {
    if (visaType.type.toLowerCase() !== "tourist") {
      continue;
    }
    const destination = visaType.destinationCode.trim().toUpperCase();
    if (!map.has(destination)) {
      map.set(destination, visaType.id);
    }
  }
  return map;
}

async function fetchText(
  fetchFn: typeof fetch,
  url: string,
  label: string
): Promise<string> {
  const response = await fetchFn(url);
  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${label} (${response.status} ${response.statusText})`
    );
  }
  return response.text();
}

/**
 * One country contributes roughly 195 pairs per direction, so an archived
 * country costs about 390 pairs a run while a stray unmapped code costs one or
 * two. The threshold sits above a single archived country and below anything
 * systemic: a run that drops more than this has lost more than one country's
 * worth of pairs, which is no longer an archival decision somebody made.
 *
 * A country that still holds active rows fails the run at any count, because
 * that is the shape of Kiribati: rows the site serves, and a sync that stopped
 * maintaining them without saying so.
 */
export const INACTIVE_DROP_ALERT_PAIRS = 500;

/**
 * Fetch both sources, refuse to run on a stale source, then apply consensus
 * rows and queue every disagreement. Returns a summary for the workflow log.
 */
export async function runVisaEligibilityIngest(
  options: RunIngestOptions = {}
): Promise<IngestSummary> {
  const {
    d1,
    store: providedStore,
    fetchFn = globalThis.fetch,
    now = new Date(),
    batchSize = 500,
    logger = console,
    travelnowMatrixUrl = TRAVELNOW_MATRIX_URL,
    travelnowSourcesUrl = TRAVELNOW_SOURCES_URL,
    riedelAllUrl = RIEDEL_ALL_URL,
    riedelStatusUrl = RIEDEL_STATUS_URL,
    skipFreshnessCheck = false,
  } = options;

  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new Error(
      `batchSize must be a positive integer, received ${batchSize}`
    );
  }

  const store = providedStore ?? (await createD1IngestStore(d1));

  const [matrixText, sourcesText, riedelText, riedelStatusText] =
    await Promise.all([
      fetchText(fetchFn, travelnowMatrixUrl, "travelnow matrix"),
      fetchText(fetchFn, travelnowSourcesUrl, "travelnow sources"),
      fetchText(fetchFn, riedelAllUrl, "Riedel dataset"),
      fetchText(fetchFn, riedelStatusUrl, "Riedel status"),
    ]);

  const travelnowSources = parseTravelnowSources(sourcesText);
  const riedelStatus = parseRiedelStatus(riedelStatusText);

  if (!skipFreshnessCheck) {
    assertSourcesFresh(
      [
        {
          source: "travelnow",
          checkedAt: travelnowSources.latestCheckedAt,
          maxAgeHours: TRAVELNOW_MAX_AGE_HOURS,
        },
        {
          source: "riedel",
          checkedAt: riedelStatus.lastCheckedAt,
          maxAgeHours: RIEDEL_MAX_AGE_DAYS * 24,
        },
      ],
      now
    );
  }

  const travelnow = parseTravelnowMatrix(matrixText, now);
  const riedel = parseRiedelDataset(riedelText, now);

  const countryCodes = await store.getActiveCountryCodes();
  const validCountryCodes = new Set(countryCodes);
  const inactiveCountryCodes = new Set(await store.getInactiveCountryCodes());
  const visaTypes = await store.getActiveVisaTypes();
  const visaTypeIdByDestination = buildDestinationVisaTypeMap(visaTypes);
  const existingRows = await store.getExistingEligibilities();

  const plan = buildIngestPlan({
    travelnow: travelnow.rows,
    riedel: riedel.rows,
    validCountryCodes,
    inactiveCountryCodes,
    visaTypeIdByDestination,
    existingRows,
    now,
  });

  const windowProposals = buildWindowProposals({
    existingRows,
    travelnow: travelnow.rows,
    riedel: riedel.rows,
    now,
  });
  plan.proposals.push(...windowProposals.proposals);

  if (plan.toApply.length > 0) {
    await store.applyConsensus(plan.toApply, batchSize);
  }
  if (plan.proposals.length > 0) {
    await store.upsertProposals(plan.proposals, batchSize);
  }

  // A pair verified after its proposal was filed would otherwise stay in the
  // queue forever: the authority branch above skips the pair, so the ingest
  // never reaches the old row again. Close those here, once per run.
  const supersededProposals =
    await store.supersedeProposalsWithAuthorityRule(now);

  const summary: IngestSummary = {
    travelnowRows: travelnow.totalRows,
    riedelRows: riedel.totalRows,
    agreedPairs: plan.agreedPairs,
    disagreedPairs: plan.disagreedPairs,
    applied: plan.toApply.length,
    proposalsQueued: plan.proposals.length,
    unchanged: plan.unchanged,
    skippedSingleSource: plan.skippedSingleSource,
    skippedUnknownCountry: plan.skippedUnknownCountry,
    skippedInactiveCountry: plan.skippedInactiveCountry,
    skippedNoVisaType: plan.skippedNoVisaType,
    skippedInactiveRule: plan.skippedInactiveRule,
    skippedAuthority: plan.skippedAuthority,
    supersededProposals,
    windowExpired: windowProposals.expired,
    windowNotStarted: windowProposals.notStarted,
    windowUnqueued: windowProposals.unqueued,
    droppedCountries: plan.droppedCountries,
    travelnowCheckedAt: travelnowSources.latestCheckedAt?.toISOString() ?? null,
    riedelCheckedAt: riedelStatus.lastCheckedAt?.toISOString() ?? null,
    travelnowUnknownStatuses: travelnow.unknownStatuses,
    riedelUnknownStatuses: riedel.unknownStatuses,
  };

  // A source that starts publishing a status this ingest does not map loses
  // those pairs silently: they never reach `visa_eligibility`, so the hub shows
  // the destination as "unknown" instead of reporting what the source said.
  // That is what happened to `permit_required`, `special` and
  // `admission_refused` in the Riedel dataset. The run does not fail on it -
  // stopping the whole sync because one new value appeared would cost the other
  // 40k rows - but it is reported as an error, not a count buried in a summary.
  if (summary.travelnowUnknownStatuses.length > 0) {
    logger.error("travelnow published statuses with no mapping", {
      statuses: summary.travelnowUnknownStatuses,
      rows: travelnow.skippedUnknownStatus,
    });
  }
  if (summary.riedelUnknownStatuses.length > 0) {
    logger.error("riedel published statuses with no mapping", {
      statuses: summary.riedelUnknownStatuses,
      rows: riedel.skippedUnknownStatus,
    });
  }

  const inactiveDrops = summary.droppedCountries.filter(
    dropped => dropped.reason === "inactive_country"
  );
  if (inactiveDrops.length > 0) {
    logger.error("ingest dropped pairs for inactive or deleted countries", {
      pairs: summary.skippedInactiveCountry,
      countries: inactiveDrops,
    });
  }

  logger.info("Visa eligibility ingest complete", summary);

  // Fail after the writes, not before: the other 40k rows are already correct
  // and losing them would be a worse night than the one this catches. What the
  // throw buys is a red cron and a Workers Logs error naming the country, which
  // is the thing that was missing while Kiribati sat behind a deleted flag.
  const lostCountry = inactiveDrops.filter(dropped => dropped.holdsActiveRows);
  if (
    lostCountry.length > 0 ||
    summary.skippedInactiveCountry > INACTIVE_DROP_ALERT_PAIRS
  ) {
    throw new InactiveCountryDropError(
      lostCountry.length > 0 ? lostCountry : inactiveDrops,
      summary.skippedInactiveCountry
    );
  }

  return summary;
}

/** Columns bound by one consensus upsert row, for the D1 parameter budget. */
const ELIGIBILITY_UPSERT_COLUMNS = 9;
export const D1_MAX_ELIGIBILITY_BATCH = Math.floor(
  D1_MAX_BOUND_PARAMETERS / ELIGIBILITY_UPSERT_COLUMNS
);

/** Columns bound by one proposal upsert row. */
const PROPOSAL_UPSERT_COLUMNS = 14;

/**
 * D1-backed store. `applyConsensus` re-checks that both sources agree on every
 * row before it writes, so a caller that builds a record by hand cannot push a
 * disagreement into `visa_eligibility` even if it skips `buildIngestPlan`.
 */
export async function createD1IngestStore(
  d1?: D1Database
): Promise<IngestDatabaseStore> {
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

  const SUPERSEDED_NOTE = "closed: an authority rule covers this pair";

  return {
    async getActiveCountryCodes(): Promise<string[]> {
      const rows = await db
        .select({ code: schema.countries.code })
        .from(schema.countries)
        .where(
          sql`${schema.countries.isActive} = true AND ${schema.countries.deletedAt} IS NULL`
        );
      return rows.map((row: { code: string }) => row.code.trim().toUpperCase());
    },

    async getInactiveCountryCodes(): Promise<string[]> {
      const rows = await db
        .select({ code: schema.countries.code })
        .from(schema.countries)
        .where(
          // The exact complement of the active filter above, so every code
          // lands in one set or the other and none falls between them.
          sql`(${schema.countries.isActive} IS NOT TRUE OR ${schema.countries.deletedAt} IS NOT NULL)`
        );
      return rows.map((row: { code: string }) => row.code.trim().toUpperCase());
    },

    async getActiveVisaTypes(): Promise<VisaTypeRecord[]> {
      return db
        .select({
          id: schema.visaTypes.id,
          destinationCode: schema.visaTypes.destinationCode,
          type: schema.visaTypes.type,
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
          validFrom: schema.visaEligibility.validFrom,
          validUntil: schema.visaEligibility.validUntil,
          sourceUrl: schema.visaEligibility.sourceUrl,
          sourceKind: schema.visaEligibility.sourceKind,
        })
        .from(schema.visaEligibility);
    },

    /**
     * Writes the pairs both sources agree on straight into `visa_eligibility`,
     * with no human in the loop.
     *
     * Authorised design, not a bypass. Hazem Khaled decided on 2026-12-19 at
     * 22:30 Asia/Riyadh, relayed to this codebase as: consensus writes stay
     * automatic - where both sources agree the value goes straight to
     * production, and only disagreements go to the review queue. That decision
     * amends the standing rule that content changes go only through the admin
     * UI or the admin MCP, for this one path.
     *
     * The guard it rests on is `assertConsensusAgreement`, re-checked for every
     * record below: a pair whose two source values differ cannot reach this
     * write, and a pair only one source carries is never planned at all.
     */
    async applyConsensus(
      records: readonly ConsensusApplyRecord[],
      batchSize: number
    ): Promise<void> {
      for (const record of records) {
        assertConsensusAgreement(record);
      }

      const rows = records.map(record => ({
        destinationCode: record.destinationCode,
        passportCode: record.passportCode,
        visaTypeId: record.visaTypeId,
        eligibilityStatus: record.status,
        maxStayDays: record.maxStayDays,
        lastUpdated: record.observedAt,
        updatedAt: record.updatedAt,
        isActive: true,
        deletedAt: null,
      }));

      const capped = Math.min(
        batchSize,
        D1_MAX_ELIGIBILITY_BATCH,
        rowsPerD1Statement(ELIGIBILITY_UPSERT_COLUMNS)
      );

      for (let index = 0; index < rows.length; index += capped) {
        const batch = rows.slice(index, index + capped);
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
              eligibilityStatus: sql`excluded.eligibility_status`,
              maxStayDays: sql`excluded.max_stay_days`,
              lastUpdated: sql`excluded.last_updated`,
              updatedAt: sql`excluded.updated_at`,
            },
            where: sql`${schema.visaEligibility.isActive} = true AND ${schema.visaEligibility.deletedAt} IS NULL`,
          });
      }
    },

    async supersedeProposalsWithAuthorityRule(now: Date): Promise<number> {
      const result = await d1
        .prepare(
          `UPDATE visa_eligibility_proposals
              SET state = 'superseded',
                  decided_at = ?,
                  decision_note = ?
            WHERE state = 'pending'
              AND EXISTS (
                SELECT 1
                  FROM visa_eligibility v
                 WHERE v.destination_code = visa_eligibility_proposals.destination_code
                   AND v.passport_code = visa_eligibility_proposals.passport_code
                   AND v.visa_type_id = visa_eligibility_proposals.visa_type_id
                   AND v.source_kind = 'authority'
                   AND v.deleted_at IS NULL
              )`
        )
        .bind(Math.floor(now.getTime() / 1000), SUPERSEDED_NOTE)
        .run();
      return result.meta?.changes ?? 0;
    },

    async upsertProposals(
      records: readonly ProposalRecord[],
      batchSize: number
    ): Promise<void> {
      const rows = records.map(record => ({
        destinationCode: record.destinationCode,
        passportCode: record.passportCode,
        visaTypeId: record.visaTypeId,
        currentStatus: record.currentStatus,
        currentMaxStayDays: record.currentMaxStayDays,
        travelnowStatus: record.travelnowStatus,
        travelnowMaxStayDays: record.travelnowMaxStayDays,
        travelnowObservedAt: record.travelnowObservedAt,
        riedelStatus: record.riedelStatus,
        riedelMaxStayDays: record.riedelMaxStayDays,
        riedelObservedAt: record.riedelObservedAt,
        riedelRevision: record.riedelRevision,
        changeKind: record.changeKind,
        detectedAt: record.detectedAt,
      }));

      const capped = Math.min(
        batchSize,
        rowsPerD1Statement(PROPOSAL_UPSERT_COLUMNS)
      );

      const proposals = schema.visaEligibilityProposals;
      // A decision stands until the sources move: an unchanged disagreement
      // keeps its state, a changed one returns to pending and drops the old
      // decision so nobody sees a stale approver on a fresh value.
      const sourcesMoved = sql`${proposals.travelnowStatus} IS NOT excluded.travelnow_status
        OR ${proposals.travelnowMaxStayDays} IS NOT excluded.travelnow_max_stay_days
        OR ${proposals.riedelStatus} IS NOT excluded.riedel_status
        OR ${proposals.riedelMaxStayDays} IS NOT excluded.riedel_max_stay_days`;

      for (let index = 0; index < rows.length; index += capped) {
        const batch = rows.slice(index, index + capped);
        await db
          .insert(proposals)
          .values(batch)
          .onConflictDoUpdate({
            target: [
              proposals.destinationCode,
              proposals.passportCode,
              proposals.visaTypeId,
            ],
            set: {
              currentStatus: sql`excluded.current_status`,
              currentMaxStayDays: sql`excluded.current_max_stay_days`,
              travelnowStatus: sql`excluded.travelnow_status`,
              travelnowMaxStayDays: sql`excluded.travelnow_max_stay_days`,
              travelnowObservedAt: sql`excluded.travelnow_observed_at`,
              riedelStatus: sql`excluded.riedel_status`,
              riedelMaxStayDays: sql`excluded.riedel_max_stay_days`,
              riedelObservedAt: sql`excluded.riedel_observed_at`,
              riedelRevision: sql`excluded.riedel_revision`,
              changeKind: sql`excluded.change_kind`,
              version: sql`CASE WHEN ${sourcesMoved} THEN ${proposals.version} + 1 ELSE ${proposals.version} END`,
              state: sql`CASE WHEN ${sourcesMoved} THEN 'pending' ELSE ${proposals.state} END`,
              detectedAt: sql`CASE WHEN ${sourcesMoved} THEN excluded.detected_at ELSE ${proposals.detectedAt} END`,
              decidedBy: sql`CASE WHEN ${sourcesMoved} THEN NULL ELSE ${proposals.decidedBy} END`,
              decidedAt: sql`CASE WHEN ${sourcesMoved} THEN NULL ELSE ${proposals.decidedAt} END`,
              decisionNote: sql`CASE WHEN ${sourcesMoved} THEN NULL ELSE ${proposals.decisionNote} END`,
              appliedSource: sql`CASE WHEN ${sourcesMoved} THEN NULL ELSE ${proposals.appliedSource} END`,
            },
          });
      }
    },
  };
}

/**
 * Canonical eligibility statuses shared by the ingestion job, the admin queue
 * and the public schema. Kept in its own module so the status vocabulary has
 * one home after the frozen-dataset sync was removed.
 */
export const ELIGIBILITY_STATUSES = {
  VISA_FREE: "visa_free",
  ON_ARRIVAL: "on_arrival",
  ETA: "eta",
  REQUIRED: "required",
  NOT_ALLOWED: "not_allowed",
} as const;

export type EligibilityStatus =
  (typeof ELIGIBILITY_STATUSES)[keyof typeof ELIGIBILITY_STATUSES];

export const ELIGIBILITY_STATUS_VALUES: readonly EligibilityStatus[] =
  Object.values(ELIGIBILITY_STATUSES);

export function isEligibilityStatus(value: string): value is EligibilityStatus {
  return (ELIGIBILITY_STATUS_VALUES as readonly string[]).includes(value);
}

/**
 * Maximum allowed stay days stored in `visa_eligibility.max_stay_days` and
 * `visa_eligibility_proposals`. Values above this are rejected so the column
 * stays inside a 32-bit range.
 */
export const MAX_STAY_DAYS_LIMIT = 2147483647;

/**
 * Visa record verification helpers (HAZ-89 / HAZ-90).
 *
 * A visa page is "verified" only when it has an official source, a
 * verification timestamp, and at least one requirement. Unverified pages stay
 * user-reachable (HTTP 200) but must not be indexed or claim fee/offer facts.
 */

export interface VisaVerificationInput {
  sourceUrl?: string | null;
  lastVerifiedAt?: Date | string | null;
  requirements?: string[] | null;
}

export interface VisaFeeDisplayInput {
  fee?: number | null;
  currency: string;
  isFree?: boolean | null;
  sourceUrl?: string | null;
}

export type VisaFeeDisplayState =
  | { kind: "free" }
  | { kind: "amount"; fee: number; currency: string }
  | { kind: "unknown" };

function hasNonEmptySource(sourceUrl?: string | null): boolean {
  return Boolean(sourceUrl && sourceUrl.trim().length > 0);
}

function hasRequirements(requirements?: string[] | null): boolean {
  return Array.isArray(requirements) && requirements.length >= 1;
}

function hasVerificationTimestamp(
  lastVerifiedAt?: Date | string | null
): boolean {
  if (lastVerifiedAt == null) return false;
  if (lastVerifiedAt instanceof Date) {
    return !Number.isNaN(lastVerifiedAt.getTime());
  }
  const trimmed = String(lastVerifiedAt).trim();
  if (!trimmed) return false;
  const parsed = new Date(trimmed);
  return !Number.isNaN(parsed.getTime());
}

/**
 * Verified = source_url + last_verified_at + ≥1 requirement.
 * Exported for HAZ-90 JSON-LD / FAQ work and sitemap/index gates.
 */
export function isVisaRecordVerified(visa: VisaVerificationInput): boolean {
  return (
    hasNonEmptySource(visa.sourceUrl) &&
    hasVerificationTimestamp(visa.lastVerifiedAt) &&
    hasRequirements(visa.requirements)
  );
}

/**
 * Fee display rules:
 * - "Free" only when isFree is true AND a source_url is present
 * - numeric amount only when fee is a positive number
 * - otherwise unknown (never render "0 USD" / "Free" for placeholders)
 */
export function getVisaFeeDisplayState(
  visa: VisaFeeDisplayInput
): VisaFeeDisplayState {
  if (visa.isFree === true && hasNonEmptySource(visa.sourceUrl)) {
    return { kind: "free" };
  }

  if (
    typeof visa.fee === "number" &&
    Number.isFinite(visa.fee) &&
    visa.fee > 0
  ) {
    return { kind: "amount", fee: visa.fee, currency: visa.currency };
  }

  return { kind: "unknown" };
}

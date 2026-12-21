/**
 * Domain types for the visa service.
 *
 * Moved here unchanged from `visa-service.ts`.
 */

export interface VisaType {
  id: number;
  destinationCode: string;
  type: string;
  duration: number | null;
  maxStay: number | null;
  processingTime: number | null;
  fee: number | null;
  currency: string;
  isFree: boolean;
  sourceUrl: string | null;
  lastVerifiedAt: Date | string | null;
  /** Where max_stay came from; the dataset URL when the sync wrote it. */
  maxStaySourceUrl?: string | null;
  maxStayUpdatedAt?: Date | string | null;
  requiresInterview: boolean;
  isMultiEntry: boolean;
  requirements: string[] | null;
  documents: string[] | null;
}
export interface VisaTypeWithI18n {
  id: number;
  destinationCode: string;
  type: string;
  duration: number | null;
  maxStay: number | null;
  processingTime: number | null;
  fee: number | null;
  currency: string;
  isFree: boolean;
  sourceUrl: string | null;
  lastVerifiedAt: Date | string | null;
  /** Where max_stay came from: the dataset URL when the weekly sync wrote it. */
  maxStaySourceUrl?: string | null;
  maxStayUpdatedAt?: Date | string | null;
  requiresInterview: boolean;
  isMultiEntry: boolean;
  requirements: string[] | null;
  documents: string[] | null;
  name: string;
  description: string | null;
  destinationName: string;
}
/**
 * Visa eligibility status for passport-destination combinations
 */
export type EligibilityStatus =
  "required" | "visa_free" | "on_arrival" | "eta" | "not_allowed";
/**
 * A destination's status for one passport. `unknown` means we hold no
 * visa_eligibility row for the pair, which is not the same statement as
 * "required": claiming a visa is required when we simply have no data puts a
 * false statement on a page we index.
 */
export type PassportDestinationStatus = EligibilityStatus | "unknown";
/**
 * Visa eligibility information for a specific passport-destination combination
 */
export interface VisaEligibilityInfo {
  destinationCode: string;
  destinationName: string;
  passportCode: string;
  passportName: string;
  eligibilityStatus: EligibilityStatus;
  maxStayDays?: number;
  notes?: string;
  visaTypes?: VisaTypeWithEligibility[];
  /** Where the pair's status came from; see lib/system/provenance. */
  sourceKind?: string | null;
  sourceUrls?: string[] | null;
  lastVerifiedAt?: Date | string | null;
  lastUpdated?: Date | string | null;
}
/**
 * Visa type with eligibility information
 */
export interface VisaTypeWithEligibility extends VisaTypeWithI18n {
  eligibilityStatus: EligibilityStatus;
  maxStayDays?: number;
  eligibilityNotes?: string;
}
/**
 * Comprehensive visa requirements for a destination
 */
export interface VisaRequirements {
  destinationCode: string;
  destinationName: string;
  visaTypes: VisaTypeWithI18n[];
  visaFreeCountries: string[];
  visaOnArrivalCountries: string[];
  etaCountries: string[];
  notAllowedCountries: string[];
  generalRequirements: string[];
  processingTimeRange: { min: number; max: number } | null;
  feeRange: { min: number; max: number; currency: string } | null;
}
/** Per-destination visa situation for one passport, used by the passport hub. */
export interface PassportDestinationEntry {
  destinationCode: string;
  destinationName: string;
  /** e.g. "Africa", "Asia" — used for hub region filtering. */
  continent: string | null;
  eligibilityStatus: PassportDestinationStatus;
  /** Permitted stay for the destination's most permissive entry option. */
  maxStayDays?: number;
  /**
   * Where this row's status came from. Null on every field means we hold no
   * provenance, which renders as nothing at all — not a grey mark.
   */
  sourceKind?: string | null;
  sourceUrls?: string[] | null;
  lastVerifiedAt?: Date | string | null;
  /** When the row itself was last collected; the date an aggregate row shows. */
  lastUpdated?: Date | string | null;
}
/** Aggregated passport-level mobility data across all destinations. */
export interface PassportMobilitySummary {
  passportCode: string;
  passportName: string;
  destinations: PassportDestinationEntry[];
  /**
   * Destinations reachable without an embassy visa:
   * visa_free + on_arrival + eta counts combined.
   */
  mobilityScore: number;
  /**
   * Destinations we hold a sourced record for. This is the score's
   * denominator: a destination with no source cannot be claimed either way, so
   * counting it in the total would make the numerator and the denominator
   * answer different questions.
   */
  sourcedDestinationCount: number;
  /** Destinations left out of the denominator because no source backs them. */
  unsourcedDestinationCount: number;
  statusCounts: Record<PassportDestinationStatus, number>;
  /**
   * Newest `last_updated` across this passport's active eligibility rows, as an
   * ISO date (YYYY-MM-DD), or null when there are none. The hub states it next
   * to the score so the number carries the date of the data behind it.
   */
  dataAsOf: string | null;
}
/** One row of the passport index: a passport that has hub data. */
export interface PassportIndexEntry {
  passportCode: string;
  passportName: string;
  /** Destinations we hold at least one active eligibility row for. */
  destinationCount: number;
  /** Same definition as the hub: visa-free + on-arrival + e-Visa. */
  mobilityScore: number;
}
/**
 * Affiliate partner types for routing CTA clicks to partner services
 */
export interface AffiliatePartnerInfo {
  id: number;
  name: string;
  domain: string;
  baseUrl: string;
  slug: string;
  logoUrl: string | null;
  commissionRate: number | null;
  priority: number;
  isActive: boolean;
  isAvailable: boolean;
  countryRestrictions: string | null;
}
export interface AffiliateRoutingResult {
  primaryPartner: AffiliatePartnerInfo | null;
  fallbackPartners: AffiliatePartnerInfo[];
}

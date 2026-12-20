/**
 * The single place a visa status becomes a colour, a word and an action.
 *
 * Nothing else in the codebase may map a status to a colour or to a CTA:
 * if a screen needs a new status treatment it changes here, once.
 *
 * Six statuses exist in the database (packages/database/src/schema/
 * visa-eligibility.ts). Five carry an affiliate action; `not_allowed` carries
 * none, because sending a refused traveller to a visa seller is a lie that
 * costs the click and the trust.
 */
import type { PassportDestinationStatus } from "@/lib/services/visa-service";

export type StatusTone = "ok" | "arrival" | "eta" | "req" | "stop" | "neutral";
export type AffiliateKind = "flights" | "visa";

export interface StatusAction {
  kind: AffiliateKind;
  /**
   * The partner that pays for this click, or null when nothing does.
   *
   * null is not a placeholder: it is the customer-first case. A traveller who
   * needs no visa should get a working flight search today, whether or not we
   * have an airline deal. A link we earn nothing from is a plain link: no
   * sponsored rel, and no commission disclosure, because the disclosure would
   * be a false statement on the page.
   *
   * When a flights partner is approved, set partner: "flights" here and the
   * label, the rel and the disclosure all follow. One field.
   */
  partner: "iVisa" | "veezaportal" | "airalo" | "flights" | null;
  /** English source copy. Locale keys land in the content sweep. */
  label: string;
  labelAr: string;
}

export interface StatusDefinition {
  tone: StatusTone;
  /** Tab and token order: easiest to hardest, no-data last but before refusal. */
  order: number;
  label: string;
  labelAr: string;
  /** The commercial moment for this status, or null when it earns nothing. */
  action: StatusAction | null;
}

export const STATUS: Record<PassportDestinationStatus, StatusDefinition> = {
  visa_free: {
    tone: "ok",
    order: 0,
    label: "Visa free",
    labelAr: "بدون تأشيرة",
    // No visa to sell, but the trip is still a flight. Search, not book:
    // there is no flights partner, so the link earns nothing and says nothing.
    action: {
      kind: "flights",
      partner: null,
      label: "Search flights",
      labelAr: "ابحث عن طيران",
    },
  },
  on_arrival: {
    tone: "arrival",
    order: 1,
    label: "Visa on arrival",
    labelAr: "تأشيرة عند الوصول",
    action: {
      kind: "flights",
      partner: null,
      label: "Search flights",
      labelAr: "ابحث عن طيران",
    },
  },
  eta: {
    tone: "eta",
    order: 2,
    label: "e-Visa / ETA",
    labelAr: "تأشيرة إلكترونية",
    action: {
      kind: "visa",
      partner: "iVisa",
      label: "Apply on iVisa",
      labelAr: "قدّم عبر iVisa",
    },
  },
  required: {
    tone: "req",
    order: 3,
    label: "Visa required",
    labelAr: "تأشيرة مطلوبة",
    action: {
      kind: "visa",
      partner: "iVisa",
      label: "Apply on iVisa",
      labelAr: "قدّم عبر iVisa",
    },
  },
  unknown: {
    tone: "neutral",
    order: 4,
    label: "No data yet",
    labelAr: "لا توجد بيانات",
    // A check, not a claim: iVisa's own checker answers what we cannot.
    action: {
      kind: "visa",
      partner: "iVisa",
      label: "Check on iVisa",
      labelAr: "تحقّق عبر iVisa",
    },
  },
  not_allowed: {
    tone: "stop",
    order: 5,
    label: "Not allowed",
    labelAr: "غير مسموح",
    action: null,
  },
};

export const STATUS_ORDER = (
  Object.keys(STATUS) as PassportDestinationStatus[]
).sort((a, b) => STATUS[a].order - STATUS[b].order);

export function statusAction(
  status: PassportDestinationStatus
): StatusAction | null {
  return STATUS[status].action;
}

/** True only when a click actually pays. Drives rel and the disclosure. */
export function isMonetised(status: PassportDestinationStatus): boolean {
  return STATUS[status].action?.partner != null;
}

/** Statuses that earn today. The rest are customer-first links. */
export const MONETISED_STATUSES = (
  Object.keys(STATUS) as PassportDestinationStatus[]
).filter(isMonetised);

/** Destinations you can reach without an embassy appointment. */
export function countOpen(
  destinations: { eligibilityStatus: PassportDestinationStatus }[]
): number {
  return destinations.filter(
    d =>
      d.eligibilityStatus === "visa_free" ||
      d.eligibilityStatus === "on_arrival" ||
      d.eligibilityStatus === "eta"
  ).length;
}

export function countByStatus(
  destinations: { eligibilityStatus: PassportDestinationStatus }[]
): Record<PassportDestinationStatus, number> {
  const counts = Object.fromEntries(STATUS_ORDER.map(s => [s, 0])) as Record<
    PassportDestinationStatus,
    number
  >;
  for (const d of destinations) counts[d.eligibilityStatus] += 1;
  return counts;
}

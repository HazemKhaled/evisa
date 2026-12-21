import {
  getVisaFeeDisplayState,
  isVisaRecordVerified,
  type VisaFeeDisplayInput,
  type VisaVerificationInput,
} from "@/lib/utils/visa-verification";

type Translate = (key: string, options?: Record<string, unknown>) => string;

export function formatVisaFeeLabel(
  visa: VisaFeeDisplayInput,
  t: Translate,
  keys: {
    free: string;
    unknown: string;
  } = {
    free: "labels.free",
    unknown: "labels.notYetVerified",
  }
): string {
  const state = getVisaFeeDisplayState(visa);
  if (state.kind === "free") return t(keys.free);
  if (state.kind === "amount") return `${state.fee} ${state.currency}`;
  return t(keys.unknown);
}

export function formatVisaDaysLabel(
  days: number | null | undefined,
  verified: boolean,
  t: Translate,
  keys: {
    day: string;
    days: string;
    unknown: string;
  } = {
    day: "labels.day",
    days: "labels.days",
    unknown: "labels.notYetVerified",
  }
): string {
  if (!verified || days == null) {
    return t(keys.unknown);
  }
  return `${days} ${days === 1 ? t(keys.day) : t(keys.days)}`;
}

export function visaVerifiedFromRecord(visa: VisaVerificationInput): boolean {
  return isVisaRecordVerified(visa);
}

/**
 * Whether a permitted stay belongs on a row at all.
 *
 * A stay length answers "how long may I stay", and only a status that admits a
 * visitor can answer it. A required or not-allowed row carrying a number is a leftover
 * from a source that has since been contradicted, and printing it beside "Visa
 * required" reads as though a stay had been granted.
 */
export function stayAppliesTo(status: string | null | undefined): boolean {
  return status === "visa_free" || status === "eta" || status === "on_arrival";
}

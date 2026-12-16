export type AffiliateCtaLocation =
  "destination_card" | "visa_detail" | "trip_essentials_sidebar";

export interface AffiliateClickPayload {
  event: "affiliate_click";
  partner: string;
  destination: string;
  visa_type: string | undefined;
  locale: string;
  cta_location: AffiliateCtaLocation;
}

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

/**
 * Push a single affiliate_click event to the GTM dataLayer.
 * Owner configures the GTM trigger / GA4 key event after deploy.
 */
export function pushAffiliateClick(
  payload: Omit<AffiliateClickPayload, "event">
): void {
  if (typeof window === "undefined") {
    return;
  }

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: "affiliate_click",
    ...payload,
  });
}

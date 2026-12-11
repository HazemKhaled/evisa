import { type NextRequest } from "next/server";

import {
  CONSENT_CMP_VERSION,
  CONSENT_COOKIE_NAME,
  parseConsentCookie,
} from "./cookie";
import {
  consentAllows,
  isConsentRequiredForCountry,
  shouldShowConsentPrompt,
} from "./gate";
import type { ConsentDecision, ConsentRecord } from "./types";

/**
 * Request headers that carry the visitor's region, in precedence order.
 * `cf-ipcountry` is set by Cloudflare's edge, where this app is deployed; the
 * Vercel header is accepted so local and alternate environments behave the same.
 */
export const REGION_HEADERS = ["cf-ipcountry", "x-vercel-ip-country"] as const;

export interface HeaderGetter {
  get(name: string): string | null;
}

/** The consent verdict for one visitor, plus what a client needs to act on it. */
export interface ConsentVerdict {
  /** Region requires an explicit decision before ads may serve. */
  consentRequired: boolean;
  /** The persisted decision, or `null` when the visitor has not chosen. */
  decision: ConsentDecision | null;
  /** Third-party assets (AdSense, analytics) may load. */
  allowed: boolean;
  /** The consent prompt must render. */
  showPrompt: boolean;
  /** When the decision was made, or `null`. */
  timestamp: number | null;
  cmpVersion: string;
  cookieName: string;
}

/** Read the visitor's region off request headers. `undefined` when absent. */
export function readCountryFromHeaders(
  headers: HeaderGetter
): string | undefined {
  for (const name of REGION_HEADERS) {
    const value = headers.get(name);
    if (value) {
      return value;
    }
  }
  return undefined;
}

export interface ConsentInput {
  country: string | null | undefined;
  cookieValue: string | null | undefined;
}

/**
 * Resolve a verdict from a region and a raw consent cookie.
 *
 * Fails safe: an undeterminable region is consent-required, and a malformed
 * cookie is treated as "no decision". Neither can result in ads serving without
 * consent.
 */
export function resolveConsent(input: ConsentInput): ConsentVerdict {
  const consentRequired = isConsentRequiredForCountry(input.country);
  const record: ConsentRecord | null = parseConsentCookie(input.cookieValue);

  return {
    consentRequired,
    decision: record?.decision ?? null,
    allowed: consentAllows(consentRequired, record),
    showPrompt: shouldShowConsentPrompt(consentRequired, record),
    timestamp: record?.timestamp ?? null,
    cmpVersion: CONSENT_CMP_VERSION,
    cookieName: CONSENT_COOKIE_NAME,
  };
}

/** Same resolution driven straight off a `NextRequest`. */
export function resolveConsentFromRequest(
  request: NextRequest
): ConsentVerdict {
  return resolveConsent({
    country: readCountryFromHeaders(request.headers),
    cookieValue: request.cookies.get(CONSENT_COOKIE_NAME)?.value,
  });
}

/** Validate a decision submitted by the consent UI. */
export function parseConsentDecision(value: unknown): ConsentDecision | null {
  return value === "granted" || value === "rejected" ? value : null;
}

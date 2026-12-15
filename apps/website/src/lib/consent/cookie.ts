import type { ConsentDecision, ConsentRecord } from "./types";

/**
 * Cookie key carrying the consent decision. First-party, and readable
 * server-side off the request `Cookie` header, so a returning visitor is not
 * re-prompted and ad serving is stable across refreshes.
 */
export const CONSENT_COOKIE_NAME = "gtv_consent";

/** CMP / vendor version stamped into the record so a decision is attributable. */
export const CONSENT_CMP_VERSION = "gtv-cmp-v1";

/** One year, matching the lifetime of the other first-party cookies here. */
export const CONSENT_COOKIE_MAX_AGE_SECONDS = 31_536_000;

/**
 * `lax`, not `strict`: a `Strict` cookie is withheld on a top-level navigation
 * from another site, so a returning visitor arriving from a search result or an
 * email link would be prompted again and served no ads. Lowercase matches the
 * value Next's cookie options accept.
 */
export const CONSENT_COOKIE_SAME_SITE = "lax" as const;

/** Encode a consent record into the cookie value: `decision|timestamp|cmpVersion`. */
export function buildConsentCookie(record: ConsentRecord): string {
  return `${record.decision}|${record.timestamp}|${record.cmpVersion}`;
}

/**
 * Parse a raw consent cookie value back into a record.
 *
 * Fails safe on purpose: an unknown decision, a missing or non-positive
 * timestamp, or a missing CMP version all yield `null` (treated as "no
 * consent"). A tampered or foreign cookie must never grant ad access, so any
 * malformed value is dropped rather than coerced.
 */
export function parseConsentCookie(
  raw: string | null | undefined
): ConsentRecord | null {
  if (!raw) {
    return null;
  }

  const [decision, timestamp, cmpVersion] = raw.split("|");
  if (decision !== "granted" && decision !== "rejected") {
    return null;
  }
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || ts <= 0) {
    return null;
  }
  if (!cmpVersion) {
    return null;
  }

  return {
    decision: decision as ConsentDecision,
    timestamp: ts,
    cmpVersion,
  };
}

/**
 * Cookie attributes shared by every consent write. `Secure` follows the origin:
 * a `Secure` cookie set over plain http is silently dropped by the browser,
 * which would break persistence there.
 */
export function consentCookieAttributes(originIsSecure: boolean): string {
  const secure = originIsSecure ? "Secure; " : "";
  return `path=/; max-age=${CONSENT_COOKIE_MAX_AGE_SECONDS}; ${secure}SameSite=${CONSENT_COOKIE_SAME_SITE}`;
}

/**
 * Persist a decision stamped with when it was made and the CMP version that
 * produced it. The server route writes the authoritative copy; this local write
 * keeps the choice effective immediately and if the request never lands.
 */
export function writeConsentCookie(
  document: Document,
  decision: ConsentDecision,
  timestamp: number = Date.now()
): ConsentRecord {
  const record: ConsentRecord = {
    decision,
    timestamp,
    cmpVersion: CONSENT_CMP_VERSION,
  };

  const originIsSecure =
    typeof window !== "undefined" && window.location.protocol === "https:";
  document.cookie = `${CONSENT_COOKIE_NAME}=${buildConsentCookie(record)}; ${consentCookieAttributes(originIsSecure)}`;

  return record;
}

/** Read the consent record from a document's cookie jar. `null` when absent or malformed. */
export function readConsentCookie(document: Document): ConsentRecord | null {
  const prefix = `${CONSENT_COOKIE_NAME}=`;
  const entry = document.cookie
    .split("; ")
    .find(part => part.startsWith(prefix));
  if (!entry) {
    return null;
  }

  return parseConsentCookie(entry.slice(prefix.length));
}

/** Remove a recorded decision, e.g. so a visitor can revisit their choice. */
export function clearConsentCookie(document: Document): void {
  document.cookie = `${CONSENT_COOKIE_NAME}=; path=/; max-age=0; SameSite=${CONSENT_COOKIE_SAME_SITE}`;
}

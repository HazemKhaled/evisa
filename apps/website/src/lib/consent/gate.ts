import type { ConsentRecord } from "./types";

/**
 * EEA/UK countries (ISO 3166-1 alpha-2): the 27 EU member states, the three
 * non-EU EEA states (Iceland, Liechtenstein, Norway) and the United Kingdom.
 * Visitors here are consent-required — advertising must not be served until
 * they grant.
 */
export const EEA_UK_COUNTRIES = new Set<string>([
  "AT", // Austria
  "BE", // Belgium
  "BG", // Bulgaria
  "HR", // Croatia
  "CY", // Cyprus
  "CZ", // Czechia
  "DK", // Denmark
  "EE", // Estonia
  "FI", // Finland
  "FR", // France
  "DE", // Germany
  "GR", // Greece
  "HU", // Hungary
  "IE", // Ireland
  "IT", // Italy
  "LV", // Latvia
  "LT", // Lithuania
  "LU", // Luxembourg
  "MT", // Malta
  "NL", // Netherlands
  "PL", // Poland
  "PT", // Portugal
  "RO", // Romania
  "SK", // Slovakia
  "SI", // Slovenia
  "ES", // Spain
  "SE", // Sweden
  "IS", // Iceland
  "LI", // Liechtenstein
  "NO", // Norway
  "GB", // United Kingdom
]);

/**
 * ISO 3166-1 codes reserved for "region could not be determined" and similar
 * placeholders. `cf-ipcountry` returns `ZZ`/`XX` when geolocation fails, so
 * they must never be read as a known non-EEA region.
 */
export const UNKNOWN_COUNTRY_CODES = new Set<string>([
  "ZZ", // user-assigned / unknown — what this app's middleware already rejects
  "XX", // unknown
  "QZ", // non-ISO placeholder used by some geolocation services
  "T1", // tunnel
  "A1", // anonymous
  "O1", // other
]);

/** ISO 3166-1 alpha-2 shape. Anything else is not a usable region signal. */
const COUNTRY_CODE_PATTERN = /^[A-Za-z]{2}$/;

/**
 * Whether the visitor's region is consent-required.
 *
 * Fails safe by design: a missing region, a malformed code, or a placeholder
 * code (`cf-ipcountry` sends `ZZ`/`XX` when geolocation fails) all return
 * `true`, so an undeterminable location never results in ads being served
 * without consent. A *known* non-EEA/UK region returns `false` — those
 * visitors are served ads without a prompt.
 */
export function isConsentRequiredForCountry(
  country: string | null | undefined
): boolean {
  if (!country) {
    return true;
  }

  const code = country.toUpperCase();
  if (!COUNTRY_CODE_PATTERN.test(code) || UNKNOWN_COUNTRY_CODES.has(code)) {
    return true;
  }

  return EEA_UK_COUNTRIES.has(code);
}

/**
 * Whether third-party assets (ads, and the analytics tag) may load for a
 * visitor.
 *
 * - Not consent-required (known non-EEA/UK): allowed without a decision.
 * - Consent-required (EEA/UK or undeterminable region): allowed only after an
 *   explicit `granted` decision. Missing or rejected keeps them off.
 */
export function consentAllows(
  consentRequired: boolean,
  record: ConsentRecord | null
): boolean {
  if (!consentRequired) {
    return true;
  }
  return record?.decision === "granted";
}

/**
 * Whether the consent prompt should show: only for consent-required visitors
 * who have not yet made a decision. A recorded decision — granted or rejected
 * — never re-prompts.
 */
export function shouldShowConsentPrompt(
  consentRequired: boolean,
  record: ConsentRecord | null
): boolean {
  return consentRequired && record === null;
}

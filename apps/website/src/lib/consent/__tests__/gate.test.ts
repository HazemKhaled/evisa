import {
  consentAllows,
  isConsentRequiredForCountry,
  shouldShowConsentPrompt,
} from "../gate";
import type { ConsentRecord } from "../types";

const granted: ConsentRecord = {
  decision: "granted",
  timestamp: 1_735_689_600_000,
  cmpVersion: "gtv-cmp-v1",
};
const rejected: ConsentRecord = {
  decision: "rejected",
  timestamp: 1_735_689_600_000,
  cmpVersion: "gtv-cmp-v1",
};

/** EU-27 + Iceland, Liechtenstein, Norway (non-EU EEA) + the United Kingdom. */
const EEA_UK = [
  "AT",
  "BE",
  "BG",
  "HR",
  "CY",
  "CZ",
  "DK",
  "EE",
  "FI",
  "FR",
  "DE",
  "GR",
  "HU",
  "IE",
  "IT",
  "LV",
  "LT",
  "LU",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SK",
  "SI",
  "ES",
  "SE",
  "IS",
  "LI",
  "NO",
  "GB",
];

describe("EEA_UK_COUNTRIES", () => {
  it("covers EU-27 plus Iceland, Liechtenstein, Norway and GB", () => {
    expect(EEA_UK).toHaveLength(31);
    for (const code of EEA_UK) {
      expect(isConsentRequiredForCountry(code)).toBe(true);
    }
  });

  it("includes Sweden", () => {
    expect(isConsentRequiredForCountry("SE")).toBe(true);
  });
});

describe("isConsentRequiredForCountry", () => {
  it.each(EEA_UK)("treats EEA/UK country %s as consent-required", code => {
    expect(isConsentRequiredForCountry(code)).toBe(true);
  });

  it.each(["US", "AE", "EG", "SA", "TR", "JP", "CA", "AU", "IN", "CH", "RS"])(
    "treats known non-EEA/UK country %s as not consent-required",
    code => {
      expect(isConsentRequiredForCountry(code)).toBe(false);
    }
  );

  it.each(["fr", "de", "gb"])("normalizes lowercase code %s", code => {
    expect(isConsentRequiredForCountry(code)).toBe(true);
  });

  it("fails safe when the region cannot be determined", () => {
    expect(isConsentRequiredForCountry(null)).toBe(true);
    expect(isConsentRequiredForCountry(undefined)).toBe(true);
    expect(isConsentRequiredForCountry("")).toBe(true);
  });

  it("treats geolocation placeholder codes as consent-required", () => {
    for (const code of ["ZZ", "XX", "QZ", "T1", "A1", "O1"]) {
      expect(isConsentRequiredForCountry(code)).toBe(true);
    }
  });

  it("treats a malformed region value as consent-required", () => {
    expect(isConsentRequiredForCountry("not-a-country")).toBe(true);
    expect(isConsentRequiredForCountry("DEU")).toBe(true);
  });
});

describe("consentAllows", () => {
  it("allows third-party assets for known non-EEA/UK visitors", () => {
    expect(consentAllows(false, null)).toBe(true);
    expect(consentAllows(false, granted)).toBe(true);
    expect(consentAllows(false, rejected)).toBe(true);
  });

  it("withholds assets for consent-required visitors without a decision", () => {
    expect(consentAllows(true, null)).toBe(false);
  });

  it("allows assets once a consent-required visitor granted", () => {
    expect(consentAllows(true, granted)).toBe(true);
  });

  it("withholds assets when a consent-required visitor rejected", () => {
    expect(consentAllows(true, rejected)).toBe(false);
  });
});

describe("shouldShowConsentPrompt", () => {
  it("shows the prompt for an undetermined, consent-required visitor", () => {
    expect(shouldShowConsentPrompt(true, null)).toBe(true);
  });

  it.each([
    ["a recorded grant", true, granted],
    ["a recorded rejection", true, rejected],
    ["a non-EEA/UK visitor", false, null],
  ])("%s is never prompted", (_label, required, record) => {
    expect(shouldShowConsentPrompt(required, record)).toBe(false);
  });
});

import {
  getVisaFeeDisplayState,
  isVisaRecordVerified,
} from "../visa-verification";

describe("isVisaRecordVerified", () => {
  it("returns true only when source, verified date, and ≥1 requirement exist", () => {
    expect(
      isVisaRecordVerified({
        sourceUrl: "https://example.gov/visa",
        lastVerifiedAt: "2026-12-01T00:00:00.000Z",
        requirements: ["Valid passport"],
      })
    ).toBe(true);
  });

  it("returns false for missing source_url", () => {
    expect(
      isVisaRecordVerified({
        sourceUrl: "  ",
        lastVerifiedAt: "2026-12-01",
        requirements: ["Valid passport"],
      })
    ).toBe(false);
  });

  it("returns false for missing last_verified_at", () => {
    expect(
      isVisaRecordVerified({
        sourceUrl: "https://example.gov/visa",
        lastVerifiedAt: null,
        requirements: ["Valid passport"],
      })
    ).toBe(false);
  });

  it("returns false for zero requirements", () => {
    expect(
      isVisaRecordVerified({
        sourceUrl: "https://example.gov/visa",
        lastVerifiedAt: new Date("2026-12-01"),
        requirements: [],
      })
    ).toBe(false);
  });

  it("returns false for partially filled records", () => {
    expect(
      isVisaRecordVerified({
        sourceUrl: "https://example.gov/visa",
        lastVerifiedAt: null,
        requirements: null,
      })
    ).toBe(false);
  });
});

describe("getVisaFeeDisplayState", () => {
  it("treats fee 0 without isFree+source as unknown", () => {
    expect(
      getVisaFeeDisplayState({
        fee: 0,
        currency: "USD",
        isFree: false,
        sourceUrl: null,
      })
    ).toEqual({ kind: "unknown" });
  });

  it("treats null fee as unknown", () => {
    expect(
      getVisaFeeDisplayState({
        fee: null,
        currency: "JPY",
        isFree: false,
        sourceUrl: null,
      })
    ).toEqual({ kind: "unknown" });
  });

  it("shows free only with explicit isFree and source", () => {
    expect(
      getVisaFeeDisplayState({
        fee: 0,
        currency: "USD",
        isFree: true,
        sourceUrl: "https://example.gov/visa",
      })
    ).toEqual({ kind: "free" });
  });

  it("does not show free when isFree lacks a source", () => {
    expect(
      getVisaFeeDisplayState({
        fee: 0,
        currency: "USD",
        isFree: true,
        sourceUrl: "",
      })
    ).toEqual({ kind: "unknown" });
  });

  it("shows positive fee amounts", () => {
    expect(
      getVisaFeeDisplayState({
        fee: 15000,
        currency: "JPY",
        isFree: false,
        sourceUrl: null,
      })
    ).toEqual({ kind: "amount", fee: 15000, currency: "JPY" });
  });
});

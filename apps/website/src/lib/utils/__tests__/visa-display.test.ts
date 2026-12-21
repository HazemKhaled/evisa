import {
  formatVisaDaysLabel,
  formatVisaFeeLabel,
  stayAppliesTo,
  visaVerifiedFromRecord,
} from "../visa-display";

const t = (key: string) => key;

describe("formatVisaFeeLabel", () => {
  it("returns free / amount / unknown labels", () => {
    expect(
      formatVisaFeeLabel(
        {
          fee: 0,
          currency: "USD",
          isFree: true,
          sourceUrl: "https://example.gov",
        },
        t
      )
    ).toBe("labels.free");

    expect(
      formatVisaFeeLabel(
        { fee: 100, currency: "USD", isFree: false, sourceUrl: null },
        t
      )
    ).toBe("100 USD");

    expect(
      formatVisaFeeLabel(
        { fee: 0, currency: "USD", isFree: false, sourceUrl: null },
        t
      )
    ).toBe("labels.notYetVerified");
  });
});

describe("formatVisaDaysLabel", () => {
  it("hides unverified or null day counts", () => {
    expect(formatVisaDaysLabel(14, false, t)).toBe("labels.notYetVerified");
    expect(formatVisaDaysLabel(null, true, t)).toBe("labels.notYetVerified");
    expect(formatVisaDaysLabel(1, true, t)).toBe("1 labels.day");
    expect(formatVisaDaysLabel(14, true, t)).toBe("14 labels.days");
  });
});

describe("stayAppliesTo", () => {
  it("allows a stay only where a status grants one", () => {
    expect(stayAppliesTo("visa_free")).toBe(true);
    expect(stayAppliesTo("eta")).toBe(true);
    expect(stayAppliesTo("on_arrival")).toBe(true);
  });

  it("refuses a stay on a status that grants none", () => {
    expect(stayAppliesTo("required")).toBe(false);
    expect(stayAppliesTo("not_allowed")).toBe(false);
    expect(stayAppliesTo(null)).toBe(false);
    expect(stayAppliesTo(undefined)).toBe(false);
  });
});

describe("visaVerifiedFromRecord", () => {
  it("delegates to the verification helper", () => {
    expect(
      visaVerifiedFromRecord({
        sourceUrl: "https://example.gov",
        lastVerifiedAt: "2026-12-01",
        requirements: ["passport"],
      })
    ).toBe(true);
  });
});

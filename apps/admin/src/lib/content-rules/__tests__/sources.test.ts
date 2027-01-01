import {
  buildEntries,
  formatSourcesSection,
  isContradictory,
  labelOf,
} from "../sources.mjs";

const row = (over = {}) => ({
  passport_code: "SA",
  destination_code: "TH",
  eligibility_status: "visa_free",
  max_stay_days: 30,
  source_url: "https://image.mfa.go.th/summary.pdf",
  source_kind: "authority",
  last_verified_at: "2026-12-25",
  ...over,
});

describe("labelOf", () => {
  it("reads a visa-free stay as a stay", () => {
    expect(labelOf(row())).toBe("visa free, up to 30 days");
  });

  it("reads a required stay as what the visa permits, not an exemption", () => {
    expect(
      labelOf(row({ eligibility_status: "required", max_stay_days: 90 }))
    ).toBe("visa required (visa permits 90 days)");
  });
});

describe("isContradictory", () => {
  it("flags a required row that still carries a stay", () => {
    expect(
      isContradictory(
        row({ eligibility_status: "required", max_stay_days: 90 })
      )
    ).toBe(true);
  });

  it("does not flag a required row without a stay", () => {
    expect(
      isContradictory(
        row({ eligibility_status: "required", max_stay_days: null })
      )
    ).toBe(false);
  });
});

describe("buildEntries", () => {
  it("never cites an aggregate row", () => {
    const { entries } = buildEntries([row({ source_kind: "aggregate" })], {
      destinationName: "Thailand",
      today: "2027-01-01",
    });
    expect(entries).toHaveLength(0);
  });

  it("carries the row's own verified date rather than today", () => {
    const { entries } = buildEntries([row()], {
      destinationName: "Thailand",
      today: "2027-01-01",
    });
    expect(entries[0].text).toContain("2026-12-25");
    expect(entries[0].text).not.toContain("2027-01-01");
  });

  it("labels a page that did not answer instead of implying a check today", () => {
    const { entries } = buildEntries([row()], {
      destinationName: "Thailand",
      today: "2027-01-01",
      pages: {
        "https://image.mfa.go.th/summary.pdf": {
          readable: false,
          checkedToday: false,
        },
      },
    });
    expect(entries[0].text).toContain(
      "did not answer an automated read on 2027-01-01"
    );
  });

  it("holds a contradictory row back instead of citing it", () => {
    const { entries, review } = buildEntries(
      [row({ eligibility_status: "required", max_stay_days: 90 })],
      { destinationName: "Thailand", today: "2027-01-01" }
    );
    expect(entries).toHaveLength(0);
    expect(review[0].reason).toMatch(/contradict/);
  });

  it("drops a row with no verified date", () => {
    const { entries, review } = buildEntries(
      [row({ last_verified_at: null })],
      {
        destinationName: "Thailand",
        today: "2027-01-01",
      }
    );
    expect(entries).toHaveLength(0);
    expect(review[0].reason).toMatch(/no verified date/);
  });

  it("collapses duplicate rows for the same page and label", () => {
    const { entries } = buildEntries([row(), row({ passport_code: "AE" })], {
      destinationName: "Thailand",
      today: "2027-01-01",
    });
    expect(entries).toHaveLength(1);
  });
});

describe("formatSourcesSection", () => {
  it("states that nothing covers the pair when the database is empty", () => {
    const text = formatSourcesSection({ entries: [], review: [] });
    expect(text).toContain("No authority row covers this pair yet");
    expect(text).toContain("fees, processing times, document lists");
  });

  it("names the held-back rows in the section itself", () => {
    const { entries, review } = buildEntries(
      [
        row(),
        row({
          passport_code: "AE",
          eligibility_status: "required",
          max_stay_days: 60,
        }),
      ],
      { destinationName: "Thailand", today: "2027-01-01" }
    );
    const text = formatSourcesSection({ entries, review });
    expect(text).toContain("Held back, not cited (1)");
    expect(text).toContain("AE");
  });
});

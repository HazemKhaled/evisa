import {
  buildWindowProposals,
  type ExistingEligibilityRecord,
  type ObservationMap,
  type SourceObservation,
} from "../ingest-visa-eligibility";

const NOW = new Date("2026-12-21T00:00:00Z");

function existingRow(
  overrides: Partial<ExistingEligibilityRecord> = {}
): ExistingEligibilityRecord {
  return {
    id: 1,
    destinationCode: "CN",
    passportCode: "GB",
    visaTypeId: 10,
    eligibilityStatus: "visa_free",
    maxStayDays: 30,
    isActive: true,
    deletedAt: null,
    validFrom: null,
    validUntil: null,
    ...overrides,
  };
}

function observation(
  status: SourceObservation["status"],
  maxStayDays: number | null
): SourceObservation {
  return {
    status,
    maxStayDays,
    observedAt: NOW,
    sourceUrl: null,
    revision: null,
  };
}

function agreeingSources(
  key: string,
  status: SourceObservation["status"] = "visa_free",
  maxStayDays: number | null = 30
): { travelnow: ObservationMap; riedel: ObservationMap } {
  return {
    travelnow: new Map([[key, observation(status, maxStayDays)]]),
    riedel: new Map([[key, observation(status, maxStayDays)]]),
  };
}

describe("buildWindowProposals", () => {
  it("queues a row whose window has closed", () => {
    const { travelnow, riedel } = agreeingSources("CN:GB");
    const result = buildWindowProposals({
      existingRows: [
        existingRow({
          validFrom: new Date("2026-02-17T00:00:00Z"),
          // A window that ended before NOW. CN's real window runs to 2026-12-31,
          // which is still open on the date these tests run from.
          validUntil: new Date("2026-12-01T00:00:00Z"),
        }),
      ],
      travelnow,
      riedel,
      now: NOW,
    });

    expect(result.expired).toBe(1);
    expect(result.notStarted).toBe(0);
    expect(result.unqueued).toBe(0);
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0]).toMatchObject({
      destinationCode: "CN",
      passportCode: "GB",
      changeKind: "expired_window",
      currentStatus: "visa_free",
      travelnowStatus: "visa_free",
      riedelStatus: "visa_free",
    });
  });

  it("queues a row whose window has not opened yet", () => {
    const { travelnow, riedel } = agreeingSources("CN:GB");
    const result = buildWindowProposals({
      existingRows: [
        existingRow({ validFrom: new Date("2027-01-01T00:00:00Z") }),
      ],
      travelnow,
      riedel,
      now: NOW,
    });

    expect(result.notStarted).toBe(1);
    expect(result.expired).toBe(0);
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0].changeKind).toBe("expired_window");
  });

  it("leaves a row inside its window alone", () => {
    const { travelnow, riedel } = agreeingSources("CN:GB");
    const result = buildWindowProposals({
      existingRows: [
        existingRow({
          validFrom: new Date("2026-12-01T00:00:00Z"),
          validUntil: new Date("2027-01-01T00:00:00Z"),
        }),
      ],
      travelnow,
      riedel,
      now: NOW,
    });

    expect(result.proposals).toHaveLength(0);
    expect(result.expired).toBe(0);
    expect(result.notStarted).toBe(0);
  });

  it("never queues a row with no window", () => {
    const { travelnow, riedel } = agreeingSources("CN:GB");
    const result = buildWindowProposals({
      existingRows: [existingRow()],
      travelnow,
      riedel,
      now: NOW,
    });

    expect(result.proposals).toHaveLength(0);
    expect(result.unqueued).toBe(0);
  });

  it("counts a breach it cannot queue instead of inventing a source value", () => {
    const travelnow: ObservationMap = new Map([
      ["CN:GB", observation("visa_free", 30)],
    ]);
    const result = buildWindowProposals({
      existingRows: [
        existingRow({ validUntil: new Date("2026-12-01T00:00:00Z") }),
      ],
      travelnow,
      riedel: new Map(),
      now: NOW,
    });

    expect(result.expired).toBe(1);
    expect(result.unqueued).toBe(1);
    expect(result.proposals).toHaveLength(0);
  });

  it("does not queue a disagreeing pair, which the plan already queues", () => {
    const result = buildWindowProposals({
      existingRows: [
        existingRow({ validUntil: new Date("2026-12-01T00:00:00Z") }),
      ],
      travelnow: new Map([["CN:GB", observation("visa_free", 30)]]),
      riedel: new Map([["CN:GB", observation("required", null)]]),
      now: NOW,
    });

    expect(result.expired).toBe(1);
    expect(result.proposals).toHaveLength(0);
    expect(result.unqueued).toBe(0);
  });

  it("ignores a retired row whose window has closed", () => {
    const { travelnow, riedel } = agreeingSources("CN:GB");
    const result = buildWindowProposals({
      existingRows: [
        existingRow({
          isActive: false,
          deletedAt: new Date("2026-11-01T00:00:00Z"),
          validUntil: new Date("2026-12-01T00:00:00Z"),
        }),
      ],
      travelnow,
      riedel,
      now: NOW,
    });

    expect(result.proposals).toHaveLength(0);
    expect(result.expired).toBe(0);
  });
});

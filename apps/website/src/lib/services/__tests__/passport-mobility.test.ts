import * as dbConnection from "@repo/database";

import { getPassportMobility } from "../visa-service";

// unstable_cache passes the fn through in tests; no server APIs needed.
jest.mock("next/cache", () => ({
  unstable_cache: (fn: unknown) => fn,
}));

jest.mock("@repo/database");

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

const createMockQuery = (data: unknown) => {
  const mockQuery = Promise.resolve(data);
  Object.assign(mockQuery, {
    from: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
  });
  return mockQuery;
};

interface RowFixture {
  code: string;
  name: string | null;
  continent: string | null;
  eligibilityStatus: string | null;
  maxStayDays: number | null;
  sourceKind: string | null;
  sourceUrls: string[] | null;
}

const row = (
  code: string,
  eligibilityStatus: string | null,
  overrides: Partial<RowFixture> = {}
): RowFixture => ({
  code,
  name: overrides.name ?? code,
  continent: overrides.continent ?? "Asia",
  eligibilityStatus,
  maxStayDays: overrides.maxStayDays ?? null,
  sourceKind: overrides.sourceKind ?? null,
  sourceUrls: overrides.sourceUrls ?? null,
});

function mockDb(rows: RowFixture[], passportRows: RowFixture[] = []) {
  const mockDb = {
    select: jest
      .fn()
      .mockReturnValueOnce(createMockQuery(rows))
      .mockReturnValueOnce(createMockQuery(passportRows)),
  };
  mockDbConnection.getDb.mockReturnValue(
    mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
  );
  return mockDb;
}

describe("getPassportMobility", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns null for an invalid passport code", async () => {
    expect(await getPassportMobility("XYZ", "en")).toBeNull();
    expect(await getPassportMobility("", "en")).toBeNull();
    expect(mockDbConnection.getDb).not.toHaveBeenCalled();
  });

  it("returns null when the passport country does not exist", async () => {
    mockDb([row("AE", "visa_free")], []);
    expect(await getPassportMobility("US", "en")).toBeNull();
  });

  it("groups destinations by best status, computes mobility score and counts", async () => {
    mockDb(
      [
        row("US", null, { name: "United States" }), // passport country row
        row("AE", "visa_free", {
          name: "United Arab Emirates",
          maxStayDays: 90,
          ...{ sourceKind: "aggregate", sourceUrls: ["https://example.gov/x"] },
        }),
        row("EG", "on_arrival", {
          name: "Egypt",
          ...{ sourceKind: "aggregate", sourceUrls: ["https://example.gov/x"] },
        }),
        row("GB", "required", {
          name: "United Kingdom",
          ...{ sourceKind: "aggregate", sourceUrls: ["https://example.gov/x"] },
        }),
        row("FR", "eta", {
          name: "France",
          ...{ sourceKind: "aggregate", sourceUrls: ["https://example.gov/x"] },
        }),
        row("XX", "not_allowed", {
          name: "Blockedland",
          ...{ sourceKind: "aggregate", sourceUrls: ["https://example.gov/x"] },
        }),
      ],
      [row("US", null, { name: "United States" })]
    );

    const result = await getPassportMobility("US", "en");

    expect(result).not.toBeNull();
    const r = result as NonNullable<typeof result>;
    expect(r.passportCode).toBe("US");
    expect(r.passportName).toBe("United States");
    expect(r.statusCounts).toEqual({
      visa_free: 1,
      on_arrival: 1,
      eta: 1,
      required: 1,
      unknown: 0,
      not_allowed: 1,
    });
    // visa_free + on_arrival + eta
    expect(r.mobilityScore).toBe(3);
    // passport's own country excluded
    expect(r.destinations.map(d => d.destinationCode)).toEqual([
      "AE",
      "EG",
      "FR",
      "GB",
      "XX",
    ]);
    // sorted by status permissiveness then name
    expect(r.destinations[0].maxStayDays).toBe(90);
    // None of these rows carries a source, so the score has no denominator:
    // the number counts sourced destinations only.
    expect(r.sourcedDestinationCount).toBe(5);
    expect(r.unsourcedDestinationCount).toBe(0);
  });

  it("counts only sourced destinations in the score's denominator", async () => {
    mockDb(
      [
        row("AE", "visa_free", {
          sourceKind: "aggregate",
          sourceUrls: ["https://www.mfa.gov.ae/en"],
        }),
        row("EG", "on_arrival", {
          sourceKind: "government",
          sourceUrls: ["https://www.mfa.gov.eg/en"],
        }),
        // A row with a status but no source: it counts toward the numerator's
        // buckets, but it cannot be part of the total the score is out of.
        row("GB", "required"),
        // No row at all: a left-join miss, also excluded from the denominator.
        row("FR", null),
      ],
      [row("US", null, { name: "United States" })]
    );

    const result = await getPassportMobility("US", "en");
    const r = result as NonNullable<typeof result>;

    expect(r.destinations).toHaveLength(4);
    expect(r.sourcedDestinationCount).toBe(2);
    expect(r.unsourcedDestinationCount).toBe(2);
  });

  it("shows a destination with rows but no source as No data, not in its bucket", async () => {
    mockDb(
      [
        row("AE", "visa_free", {
          sourceKind: "aggregate",
          sourceUrls: ["https://example.gov/x"],
        }),
        // Rows exist, but nothing backs them: No data, not "required".
        row("CY", "required"),
      ],
      [row("US", null, { name: "United States" })]
    );

    const r = (await getPassportMobility("US", "en")) as NonNullable<
      Awaited<ReturnType<typeof getPassportMobility>>
    >;

    expect(r.statusCounts.required).toBe(0);
    expect(r.statusCounts.unknown).toBe(1);
    expect(r.sourcedDestinationCount).toBe(1);
    expect(r.unsourcedDestinationCount).toBe(1);
  });

  it("does not count an unsourced visa-free row in the score", async () => {
    mockDb(
      [
        row("AE", "visa_free", {
          sourceKind: "aggregate",
          sourceUrls: ["https://example.gov/x"],
        }),
        row("CY", "visa_free"),
      ],
      [row("US", null, { name: "United States" })]
    );

    const r = (await getPassportMobility("US", "en")) as NonNullable<
      Awaited<ReturnType<typeof getPassportMobility>>
    >;

    expect(r.statusCounts.visa_free).toBe(1);
    expect(r.statusCounts.unknown).toBe(1);
    expect(r.mobilityScore).toBe(1);
  });

  it("keeps the most permissive status when a destination has several rows", async () => {
    mockDb(
      [
        row("US", null, { name: "United States" }),
        row("AE", "required", {
          name: "United Arab Emirates",
          sourceKind: "aggregate",
          sourceUrls: ["https://example.gov/x"],
        }),
        row("AE", "visa_free", {
          name: "United Arab Emirates",
          maxStayDays: 30,
          sourceKind: "government",
          sourceUrls: ["https://example.gov/y"],
        }),
      ],
      [row("US", null, { name: "United States" })]
    );

    const result = await getPassportMobility("US", "en");

    expect(result).not.toBeNull();
    const r = result as NonNullable<typeof result>;
    expect(r.destinations).toHaveLength(1);
    expect(r.destinations[0].eligibilityStatus).toBe("visa_free");
    expect(r.destinations[0].maxStayDays).toBe(30);
    expect(r.mobilityScore).toBe(1);
  });

  it("reports destinations without eligibility rows as unknown, never required", async () => {
    mockDb(
      [
        row("US", null, { name: "United States" }),
        row("AE", null, { name: "United Arab Emirates" }),
      ],
      [row("US", null, { name: "United States" })]
    );

    const result = await getPassportMobility("US", "en");

    expect(result).not.toBeNull();
    const r = result as NonNullable<typeof result>;
    expect(r.destinations[0].eligibilityStatus).toBe("unknown");
    expect(r.destinations[0].maxStayDays).toBeUndefined();
    expect(r.mobilityScore).toBe(0);
    expect(r.statusCounts.unknown).toBe(1);
  });

  it("uses the fallback code as destination name when i18n name is missing", async () => {
    mockDb(
      [
        row("US", null, { name: "United States" }),
        row("AE", "visa_free", { name: null }),
      ],
      [row("US", null, { name: "United States" })]
    );

    const result = await getPassportMobility("US", "en");

    expect(result).not.toBeNull();
    const r = result as NonNullable<typeof result>;
    expect(r.destinations[0].destinationName).toBe("AE");
  });

  it("reports a stored status outside the vocabulary instead of hiding it as unknown", async () => {
    const errorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mockDb(
      [
        row("US", null, { name: "United States" }),
        row("AE", "e_visa", { name: "United Arab Emirates" }),
      ],
      [row("US", null, { name: "United States" })]
    );

    const result = await getPassportMobility("US", "en");

    // The page still renders "unknown" rather than breaking on the value ...
    const r = result as NonNullable<typeof result>;
    expect(r.destinations[0].eligibilityStatus).toBe("unknown");
    // ... but the value is reported, because "unknown" claims we hold no data.
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(String(errorSpy.mock.calls[0][0]));
    expect(payload.type).toBe("unexpected_eligibility_status");
    expect(payload.passportCode).toBe("US");
    expect(payload.statuses).toEqual(["e_visa"]);
    errorSpy.mockRestore();
  });

  it("does not report a destination with no eligibility row at all", async () => {
    const errorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mockDb(
      [
        row("US", null, { name: "United States" }),
        row("AE", null, { name: "United Arab Emirates" }),
      ],
      [row("US", null, { name: "United States" })]
    );

    await getPassportMobility("US", "en");

    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it("counts an inherited-key status as unknown, never as a real status", async () => {
    mockDb(
      [
        row("US", null, { name: "United States" }),
        row("AE", "constructor", { name: "United Arab Emirates" }),
      ],
      [row("US", null, { name: "United States" })]
    );

    const result = await getPassportMobility("US", "en");

    expect(result).not.toBeNull();
    const r = result as NonNullable<typeof result>;
    expect(r.destinations[0].eligibilityStatus).toBe("unknown");
    expect(r.statusCounts.unknown).toBe(1);
  });
});

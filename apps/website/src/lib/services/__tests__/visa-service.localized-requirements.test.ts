import * as dbConnection from "@repo/database";

import {
  getAllVisaTypes,
  getRandomVisaTypes,
  getVisaTypeById,
  getVisaTypesByDestination,
} from "../visa-service";

jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

function createMockQuery<T>(data: T) {
  const mockQuery = Promise.resolve(data);
  Object.assign(mockQuery, {
    from: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
  });
  return mockQuery as Promise<T>;
}

function mockVisaRow(overrides: Record<string, unknown>) {
  mockDbConnection.getDb.mockReturnValue({
    select: jest.fn().mockReturnValue(
      createMockQuery([
        {
          id: 1,
          destinationCode: "AZ",
          type: "tourist",
          duration: 30,
          maxStay: 30,
          processingTime: 5,
          fee: 20,
          currency: "USD",
          isFree: false,
          sourceUrl: null,
          lastVerifiedAt: null,
          requiresInterview: false,
          isMultiEntry: false,
          requirements: ["Valid passport", "Flight itinerary"],
          documents: ["passport_copy"],
          localizedRequirements: null,
          localizedDocuments: null,
          name: "Tourist",
          description: null,
          destinationName: "Azerbaijan",
          ...overrides,
        },
      ])
    ),
  } as unknown as ReturnType<typeof mockDbConnection.getDb>);
}

describe("getVisaTypesByDestination localized requirement text", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("uses the localized requirement and document lists when the locale row has them", async () => {
    mockVisaRow({
      localizedRequirements: ["جواز سفر ساري", "خطة رحلة"],
      localizedDocuments: ["passport_copy", "photos"],
    });

    const [visa] = await getVisaTypesByDestination("AZ", "ar");

    expect(visa.requirements).toEqual(["جواز سفر ساري", "خطة رحلة"]);
    expect(visa.documents).toEqual(["passport_copy", "photos"]);
  });

  it("falls back to the stored English lists when the locale row has none", async () => {
    mockVisaRow({ localizedRequirements: null, localizedDocuments: null });

    const [visa] = await getVisaTypesByDestination("AZ", "ar");

    expect(visa.requirements).toEqual(["Valid passport", "Flight itinerary"]);
    expect(visa.documents).toEqual(["passport_copy"]);
  });

  it("keeps a deliberate empty localized list instead of resurrecting English", async () => {
    mockVisaRow({ localizedRequirements: [] });

    const [visa] = await getVisaTypesByDestination("AZ", "ar");

    expect(visa.requirements).toEqual([]);
  });

  it("merges the two fields independently", async () => {
    mockVisaRow({
      localizedRequirements: ["جواز سفر ساري"],
      localizedDocuments: null,
    });

    const [visa] = await getVisaTypesByDestination("AZ", "ar");

    expect(visa.requirements).toEqual(["جواز سفر ساري"]);
    expect(visa.documents).toEqual(["passport_copy"]);
  });

  it("applies the same merge on the random visa type query", async () => {
    mockVisaRow({
      localizedRequirements: ["جواز سفر ساري"],
      localizedDocuments: null,
    });

    const rows = await getRandomVisaTypes("ar", 3);

    expect(rows[0].requirements).toEqual(["جواز سفر ساري"]);
    expect(rows[0].documents).toEqual(["passport_copy"]);
  });

  it("applies the same merge on the full visa type list", async () => {
    mockVisaRow({
      localizedRequirements: null,
      localizedDocuments: ["passport_copy", "photos"],
    });

    const rows = await getAllVisaTypes("ar");

    expect(rows[0].requirements).toEqual([
      "Valid passport",
      "Flight itinerary",
    ]);
    expect(rows[0].documents).toEqual(["passport_copy", "photos"]);
  });

  it("applies the same merge when a single visa type is read by id", async () => {
    mockVisaRow({
      localizedRequirements: ["جواز سفر ساري", "خطة رحلة"],
      localizedDocuments: ["passport_copy", "photos"],
    });

    const visa = await getVisaTypeById(1, "ar");

    expect(visa?.requirements).toEqual(["جواز سفر ساري", "خطة رحلة"]);
    expect(visa?.documents).toEqual(["passport_copy", "photos"]);
  });

  it("warns and surfaces the failure when the query fails", async () => {
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);

    for (const call of [
      () => getRandomVisaTypes("ar", 3),
      () => getAllVisaTypes("ar"),
      () => getVisaTypesByDestination("AZ", "ar"),
      () => getVisaTypeById(1, "ar"),
    ]) {
      mockDbConnection.getDb.mockImplementationOnce(() => {
        throw new Error("D1 unavailable");
      });
      await expect(call()).rejects.toThrow("D1 unavailable");
    }

    expect(warn).toHaveBeenCalledTimes(4);
    warn.mockRestore();
  });

  it("takes both sides of the fallback on every query", async () => {
    // Branch coverage, not statement coverage: each `localized ?? base` needs
    // the null side and the non-null side exercised per query, or Codecov
    // counts the line as a partial and the patch gate fails.
    const queries: {
      name: string;
      run: () => Promise<
        | { requirements: string[] | null; documents: string[] | null }
        | undefined
      >;
    }[] = [
      {
        name: "getVisaTypesByDestination",
        run: async () => (await getVisaTypesByDestination("AZ", "ar"))[0],
      },
      {
        name: "getRandomVisaTypes",
        run: async () => (await getRandomVisaTypes("ar", 3))[0],
      },
      {
        name: "getAllVisaTypes",
        run: async () => (await getAllVisaTypes("ar"))[0],
      },
      {
        name: "getVisaTypeById",
        run: async () => (await getVisaTypeById(1, "ar")) ?? undefined,
      },
    ];

    for (const query of queries) {
      mockVisaRow({ localizedRequirements: null, localizedDocuments: null });
      const fallback = await query.run();
      expect(fallback?.requirements).toEqual([
        "Valid passport",
        "Flight itinerary",
      ]);
      expect(fallback?.documents).toEqual(["passport_copy"]);

      mockVisaRow({
        localizedRequirements: ["جواز سفر ساري"],
        localizedDocuments: ["passport_copy", "photos"],
      });
      const localized = await query.run();
      expect(localized?.requirements).toEqual(["جواز سفر ساري"]);
      expect(localized?.documents).toEqual(["passport_copy", "photos"]);
    }
  });
});

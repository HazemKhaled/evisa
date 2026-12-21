import * as dbConnection from "@repo/database";

import {
  CATALOG_SAFETY_VALVE,
  type DestinationWithVisaTypes,
  getCatalogDestinations,
  getCountriesByCodes,
  getCountryNames,
  getDestinationDetails,
  getDestinationsListWithMetadata,
  getDestinationWithVisaTypes,
  validateCountryCode,
} from "../country-service";

// Mock the database connection
jest.mock("@repo/database", () => jest.requireActual("@repo/database"));

const mockDbConnection = dbConnection as jest.Mocked<typeof dbConnection>;

const createMockQuery = <T>(data: T) => {
  const mockQuery = Promise.resolve(data);
  Object.assign(mockQuery, {
    from: jest.fn().mockReturnThis(),
    leftJoin: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    groupBy: jest.fn().mockReturnThis(),
  });
  return mockQuery as Promise<T> & {
    from: jest.Mock;
    leftJoin: jest.Mock;
    innerJoin: jest.Mock;
    where: jest.Mock;
    limit: jest.Mock;
    orderBy: jest.Mock;
    groupBy: jest.Mock;
  };
};

describe("Country Service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("validateCountryCode", () => {
    it("accepts valid ISO 3166-1 alpha-2 country codes", () => {
      expect(validateCountryCode("AO")).toBe("AO");
      expect(validateCountryCode("AE")).toBe("AE");
      expect(validateCountryCode("US")).toBe("US");
      expect(validateCountryCode(" AO ")).toBe("AO");
    });

    it("rejects alpha-3, alphanumeric, lowercase, and malformed codes", () => {
      expect(validateCountryCode("AGO")).toBeNull();
      expect(validateCountryCode("A1")).toBeNull();
      expect(validateCountryCode("ao")).toBeNull();
      expect(validateCountryCode("Ao")).toBeNull();
      expect(validateCountryCode("")).toBeNull();
      expect(validateCountryCode("   ")).toBeNull();
      expect(validateCountryCode("A")).toBeNull();
      expect(validateCountryCode("ABCD")).toBeNull();
      expect(validateCountryCode("12")).toBeNull();
    });
  });

  describe("getDestinationsListWithMetadata", () => {
    it("should return destination metadata with valid inputs", async () => {
      const mockDestinations = [
        {
          id: 1,
          code: "AE",
          name: "AE",
          localizedName: "United Arab Emirates",
          heroImage: null,
          about: "Modern destination",
          continent: "Asia",
          region: "Middle East",
        },
      ];

      const mockMainQuery = createMockQuery(mockDestinations);
      const mockSubQuery1 = createMockQuery([]);
      const mockSubQuery2 = createMockQuery([]);
      const mockVisaStatsQuery = createMockQuery([
        {
          destinationCode: "AE",
          totalVisaTypes: 1,
          avgProcessingTime: 5,
          minFee: 100,
        },
      ]);
      const mockVisaFreeQuery = createMockQuery([{ destinationCode: "AE" }]);

      const mockDb = {
        select: jest
          .fn()
          .mockReturnValueOnce(mockMainQuery)
          .mockReturnValueOnce(mockSubQuery1)
          .mockReturnValueOnce(mockSubQuery2)
          .mockReturnValueOnce(mockVisaStatsQuery)
          .mockReturnValue(mockVisaFreeQuery),
      };

      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      const result = await getDestinationsListWithMetadata("en", 10, "popular");

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({
        code: "AE",
        localizedName: "United Arab Emirates",
      });
    });

    it("should validate and sanitize sort criteria", async () => {
      const mockQuery = createMockQuery([]);

      const mockDb = {
        select: jest.fn().mockReturnValue(mockQuery),
      };

      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      await getDestinationsListWithMetadata("en", 10, "alphabetical");

      // Should accept valid sort criteria
      expect(mockDbConnection.getDb).toHaveBeenCalled();
    });

    it("should limit results to maximum 100", async () => {
      const mockQuery = createMockQuery([]);

      const mockDb = {
        select: jest.fn().mockReturnValue(mockQuery),
      };

      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      await getDestinationsListWithMetadata("en", 1000, "popular");

      // Should be limited to 100
      expect(mockQuery.limit).toHaveBeenCalledWith(100);
    });

    it("should reject when the database throws", async () => {
      mockDbConnection.getDb.mockImplementation(() => {
        throw new Error("Database error");
      });

      await expect(
        getDestinationsListWithMetadata("en", 10, "popular")
      ).rejects.toThrow("Database error");
    });
  });

  describe("getCatalogDestinations", () => {
    const buildRows = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        code: `X${String(index).padStart(2, "0")}`,
        name: `X${String(index).padStart(2, "0")}`,
        localizedName: `Destination ${index}`,
        heroImage: null,
        about: null,
        continent: "Test",
        region: null,
      }));

    const mockCatalogDb = (rows: ReturnType<typeof buildRows>) => {
      const mainQuery = createMockQuery(rows);
      const mockDb = {
        select: jest
          .fn()
          .mockReturnValueOnce(mainQuery)
          .mockReturnValueOnce(createMockQuery([]))
          .mockReturnValueOnce(createMockQuery([]))
          .mockReturnValueOnce(createMockQuery([]))
          .mockReturnValue(createMockQuery([])),
      };
      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );
      return mainQuery;
    };

    it("returns every destination with no row cap at all", async () => {
      const mainQuery = mockCatalogDb(buildRows(1200));

      const result = await getCatalogDestinations("en");

      // No limit is applied, so a table larger than any constant still comes
      // back whole.
      expect(mainQuery.limit).not.toHaveBeenCalled();
      expect(result).toHaveLength(1200);
      const names = new Set(result.map(item => item.localizedName));
      expect(names.size).toBe(1200);
      expect(names.has("Destination 0")).toBe(true);
      expect(names.has("Destination 1199")).toBe(true);
    });

    it("logs loudly instead of truncating above the safety valve", async () => {
      const consoleSpy = jest
        .spyOn(console, "error")
        .mockImplementation(() => undefined);
      const rows = buildRows(CATALOG_SAFETY_VALVE + 5);
      mockCatalogDb(rows);

      const result = await getCatalogDestinations("en");

      expect(result).toHaveLength(CATALOG_SAFETY_VALVE + 5);
      expect(consoleSpy).toHaveBeenCalled();
      const logged = String(consoleSpy.mock.calls[0]?.[0] ?? "");
      expect(logged).toContain("catalog_safety_valve");
      consoleSpy.mockRestore();
    });

    it("leaves the shared default cap of 100 in place for other callers", async () => {
      const mainQuery = mockCatalogDb(buildRows(1));

      await getDestinationsListWithMetadata("en", 1000, "popular");

      expect(mainQuery.limit).toHaveBeenCalledWith(100);
    });
  });

  describe("getDestinationDetails", () => {
    it("should return destination details with valid inputs", async () => {
      const mockDestination = {
        id: 1,
        code: "AE",
        name: "AE",
        localizedName: "United Arab Emirates",
        heroImage: null,
        about: "Modern destination",
        continent: "Asia",
        region: "Middle East",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };

      const mockDestinationQuery = createMockQuery([mockDestination]);
      const mockEmptyQuery = createMockQuery([]);

      const mockDb = {
        select: jest
          .fn()
          .mockReturnValueOnce(mockDestinationQuery)
          .mockReturnValue(mockEmptyQuery),
      };

      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      const result = await getDestinationDetails("AE", "en", "AO");

      expect(result).toMatchObject({
        id: 1,
        code: "AE",
        localizedName: "United Arab Emirates",
      });
      expect(result).toHaveProperty("visaTypes");
      expect(Array.isArray(result?.visaTypes)).toBe(true);
    });

    it("should return null for invalid destination code", async () => {
      for (const invalidCode of ["INVALID", "AGO", "A1", "ao"]) {
        const result = await getDestinationDetails(invalidCode, "en");
        expect(result).toBeNull();
      }
    });

    it("should return null when destination not found in database", async () => {
      const mockQuery = createMockQuery([]);

      const mockDb = {
        select: jest.fn().mockReturnValue(mockQuery),
      };

      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      const result = await getDestinationDetails("AE", "en");

      expect(result).toBeNull();
    });

    it("should reject when the database throws", async () => {
      mockDbConnection.getDb.mockImplementation(() => {
        throw new Error("Database connection failed");
      });

      await expect(getDestinationDetails("AE", "en")).rejects.toThrow(
        "Database connection failed"
      );
    });

    it("should not cache a thrown database error as a miss", async () => {
      mockDbConnection.getDb.mockImplementationOnce(() => {
        throw new Error("Transient database failure");
      });

      await expect(getDestinationDetails("JP", "en")).rejects.toThrow(
        "Transient database failure"
      );

      const mockDestination = {
        id: 2,
        code: "JP",
        name: "JP",
        localizedName: "Japan",
        heroImage: null,
        about: null,
        continent: "Asia",
        region: "East Asia",
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      };
      const mockDestinationQuery = createMockQuery([mockDestination]);
      const mockEmptyQuery = createMockQuery([]);
      const mockDb = {
        select: jest
          .fn()
          .mockReturnValueOnce(mockDestinationQuery)
          .mockReturnValue(mockEmptyQuery),
      };
      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      const result = await getDestinationDetails("JP", "en");

      expect(result).toMatchObject({
        code: "JP",
        localizedName: "Japan",
      });
    });
  });

  describe("getDestinationWithVisaTypes", () => {
    it("should return the same result as getDestinationDetails", async () => {
      const mockResult: DestinationWithVisaTypes = {
        code: "AE",
        name: "United Arab Emirates",
        localizedName: "United Arab Emirates",
        heroImage: null,
        about: null,
        continent: "Asia",
        region: "Middle East",
        visaTypes: [],
        totalVisaTypes: 0,
        hasVisaFreeEntry: false,
        hasVisaOnArrival: false,
      };

      const mockDestinationQuery = createMockQuery([mockResult]);
      const mockEmptyQuery = createMockQuery([]);

      const mockDb = {
        select: jest
          .fn()
          .mockReturnValueOnce(mockDestinationQuery)
          .mockReturnValue(mockEmptyQuery),
      };

      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      const result = await getDestinationWithVisaTypes("AE", "en");

      expect(result).toMatchObject({
        code: "AE",
      });
      expect(result).toHaveProperty("totalVisaTypes");
      expect(typeof result?.totalVisaTypes).toBe("number");
    });
  });

  describe("getCountryNames", () => {
    it("returns names in input order and chunks more than 80 codes", async () => {
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      const codes = Array.from({ length: 100 }, (_, index) => {
        return alphabet[Math.floor(index / 26)] + alphabet[index % 26];
      });
      const inArrayMock = mockDbConnection.inArray as jest.Mock;

      mockDbConnection.getDb.mockReturnValue({
        select: () => {
          let captured: string[] = [];
          const chain = {
            from: () => chain,
            innerJoin: () => chain,
            where: () => {
              const values = inArrayMock.mock.calls.at(-1)?.[1] as string[];
              captured = [...values];
              return chain;
            },
            then: (
              onFulfilled: (rows: unknown[]) => unknown,
              onRejected?: (reason: unknown) => unknown
            ) =>
              Promise.resolve(
                captured.map(code => ({
                  code,
                  name: code === "AB" ? null : `Name ${code}`,
                }))
              ).then(onFulfilled, onRejected),
          };
          return chain;
        },
      } as unknown as ReturnType<typeof mockDbConnection.getDb>);

      const names = await getCountryNames(codes, "en");
      const chunks = inArrayMock.mock.calls.map(call => call[1] as string[]);

      expect(chunks.map(chunk => chunk.length)).toEqual([80, 20]);
      expect(names[0]).toBe("Name AA");
      expect(names[1]).toBe("AB");
      expect(names).toHaveLength(100);
    });

    it("returns the codes themselves when the lookup throws", async () => {
      mockDbConnection.getDb.mockImplementation(() => {
        throw new Error("Database connection failed");
      });

      await expect(getCountryNames(["FR", "DE"], "en")).resolves.toEqual([
        "FR",
        "DE",
      ]);
    });

    it("returns [] for an empty code list", async () => {
      await expect(getCountryNames([], "en")).resolves.toEqual([]);
      expect(mockDbConnection.getDb).not.toHaveBeenCalled();
    });
  });

  describe("getCountriesByCodes", () => {
    it("chunks more than 100 country codes and returns every name in input order", async () => {
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      const codes = Array.from({ length: 200 }, (_, index) => {
        return alphabet[Math.floor(index / 26)] + alphabet[index % 26];
      });
      const inArrayMock = mockDbConnection.inArray as jest.Mock;

      mockDbConnection.getDb.mockReturnValue({
        select: () => {
          let captured: string[] = [];
          const chain = {
            from: () => chain,
            leftJoin: () => chain,
            where: () => {
              const values = inArrayMock.mock.calls.at(-1)?.[1] as string[];
              captured = [...values];
              return chain;
            },
            then: (
              onFulfilled: (rows: unknown[]) => unknown,
              onRejected?: (reason: unknown) => unknown
            ) =>
              Promise.resolve(
                captured.map(code => ({
                  code,
                  name: code,
                  heroImage: null,
                  localizedName: `Name ${code}`,
                  about: null,
                }))
              ).then(onFulfilled, onRejected),
          };
          return chain;
        },
      } as unknown as ReturnType<typeof mockDbConnection.getDb>);

      const result = await getCountriesByCodes(codes, "en");
      const chunks = inArrayMock.mock.calls.map(call => call[1] as string[]);

      expect(chunks.map(chunk => chunk.length)).toEqual([80, 80, 40]);
      expect(chunks.flat()).toEqual(codes);
      expect(result.map(country => country.code)).toEqual(codes);
      for (const chunk of chunks) {
        expect(chunk.length).toBeLessThanOrEqual(80);
      }
    });

    it("follows the caller's array even when the database answers in another order", async () => {
      // The cache key is the sorted code set, so two pages showing the same
      // countries share one entry and the entry's own order is whatever the
      // first caller's query returned. The result must still follow the array
      // the caller passed, or the pills render in a different order per page.
      mockDbConnection.getDb.mockReturnValue({
        select: () => {
          const chain = {
            from: () => chain,
            leftJoin: () => chain,
            where: () => chain,
            then: (
              onFulfilled: (rows: unknown[]) => unknown,
              onRejected?: (reason: unknown) => unknown
            ) =>
              Promise.resolve(
                ["FR", "US", "GB"].map(code => ({
                  code,
                  name: code,
                  heroImage: null,
                  localizedName: `Name ${code}`,
                  about: null,
                }))
              ).then(onFulfilled, onRejected),
          };
          return chain;
        },
      } as unknown as ReturnType<typeof mockDbConnection.getDb>);

      const result = await getCountriesByCodes(["US", "GB", "FR"], "en");
      expect(result.map(country => country.code)).toEqual(["US", "GB", "FR"]);
    });

    it("returns [] when the database throws (not cached; secondary UI)", async () => {
      mockDbConnection.getDb.mockImplementation(() => {
        throw new Error("Database connection failed");
      });

      await expect(getCountriesByCodes(["FR", "DE"], "en")).resolves.toEqual(
        []
      );
    });
  });

  describe("Edge cases and error handling", () => {
    it("should handle SQL injection attempts", async () => {
      const maliciousInput = "'; DROP TABLE countries; --";

      const result = await getDestinationDetails(maliciousInput, "en");

      expect(result).toBeNull();
    });

    it("should validate country code format", async () => {
      const invalidCodes = ["", "A", "AGO", "ABCD", "12", "A1", "ao"];

      for (const code of invalidCodes) {
        const result = await getDestinationDetails(code, "en");
        expect(result).toBeNull();
      }
    });

    it("should handle concurrent requests", async () => {
      const mockDestinations = [
        {
          id: 1,
          code: "AE",
          name: "AE",
          localizedName: "United Arab Emirates",
          heroImage: "/flags/AE.svg",
          about: null,
          continent: "Asia",
          region: "Middle East",
        },
      ];

      const mockQuery = createMockQuery(mockDestinations);

      const mockDb = {
        select: jest.fn().mockReturnValue(mockQuery),
      };

      mockDbConnection.getDb.mockReturnValue(
        mockDb as unknown as ReturnType<typeof mockDbConnection.getDb>
      );

      const promises = Array(10)
        .fill(null)
        .map(() => getDestinationsListWithMetadata("en", 5, "popular"));

      const results = await Promise.all(promises);

      expect(results).toHaveLength(10);
      results.forEach(result => {
        expect(Array.isArray(result)).toBe(true);
      });
    });
  });
});

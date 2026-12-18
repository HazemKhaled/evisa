import { cookies, headers } from "next/headers";

import { languages } from "@/app/i18n/settings";

import { generateMetadata, generateStaticParams } from "../page";

const mockGetDestinationsListWithMetadata = jest.fn();
const mockGetDestinationDetails = jest.fn();
const mockGetTranslation = jest.fn();

jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({
    get: jest.fn(),
    set: jest.fn(),
  })),
  headers: jest.fn(async () => ({
    get: jest.fn(),
  })),
}));

jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

jest.mock("../../../../../lib/services/country-service", () => ({
  getDestinationsListWithMetadata: (...args: unknown[]) =>
    mockGetDestinationsListWithMetadata(...args),
  getDestinationDetails: (...args: unknown[]) =>
    mockGetDestinationDetails(...args),
  validateCountryCode: (code: string) =>
    /^[A-Z]{2}$/.test(code.trim()) ? code.trim() : null,
}));

jest.mock("../../../../../lib/services/blog-service", () => ({
  getBlogPostsByDestination: jest.fn(async () => []),
}));

jest.mock("../../../../../lib/services/visa-service", () => ({
  checkVisaEligibility: jest.fn(),
  getVisaRequirements: jest.fn(async () => null),
}));

jest.mock("../../../../i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

describe("Destination page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
  });

  describe("generateStaticParams", () => {
    it("returns plain { locale, destination } param objects for each locale and destination", async () => {
      mockGetDestinationsListWithMetadata.mockResolvedValue([
        { code: "US" },
        { code: "TR" },
      ]);

      const params = await generateStaticParams();

      expect(mockGetDestinationsListWithMetadata).toHaveBeenCalledWith(
        "en",
        20,
        "popular"
      );
      expect(params).toHaveLength(languages.length * 2);

      for (const entry of params) {
        expect(entry).not.toBeInstanceOf(Promise);
        expect(typeof (entry as { then?: unknown }).then).not.toBe("function");
        expect(entry).toEqual({
          locale: expect.any(String),
          destination: expect.stringMatching(/^(US|TR)$/),
        });
      }
    });

    it("returns [] when destination loader fails during SSG", async () => {
      mockGetDestinationsListWithMetadata.mockRejectedValue(
        new Error("D1 binding is not available")
      );

      await expect(generateStaticParams()).resolves.toEqual([]);
    });
  });

  describe("generateMetadata", () => {
    it("returns noindex metadata without /en canonical for invalid codes", async () => {
      const metadata = await generateMetadata({
        params: Promise.resolve({ locale: "en", destination: "japan" }),
      });

      expect(metadata).toMatchObject({
        title: "notFound",
        robots: { index: false, follow: false },
        alternates: { canonical: null },
      });
      expect(mockGetDestinationDetails).not.toHaveBeenCalled();
    });

    it("returns noindex metadata when the destination lookup fails without a D1 binding", async () => {
      delete (globalThis as { DB?: object }).DB;
      mockGetDestinationDetails.mockRejectedValue(new Error("no binding"));

      const metadata = await generateMetadata({
        params: Promise.resolve({ locale: "en", destination: "SA" }),
      });

      expect(metadata).toMatchObject({
        title: "notFound",
        robots: { index: false, follow: false },
      });
    });

    it("rethrows destination lookup failures when a D1 binding is configured", async () => {
      (globalThis as { DB?: object }).DB = {};
      mockGetDestinationDetails.mockRejectedValue(new Error("db down"));

      await expect(
        generateMetadata({
          params: Promise.resolve({ locale: "en", destination: "SA" }),
        })
      ).rejects.toThrow("db down");
    });

    it("returns noindex metadata when destination is missing", async () => {
      mockGetDestinationDetails.mockResolvedValue(null);

      const metadata = await generateMetadata({
        params: Promise.resolve({ locale: "en", destination: "ZZ" }),
      });

      expect(metadata).toMatchObject({
        title: "notFound",
        robots: { index: false, follow: false },
        alternates: { canonical: null },
      });
    });

    it("returns cacheable destination metadata without reading cookies or headers", async () => {
      mockGetDestinationDetails.mockResolvedValue({
        code: "AG",
        localizedName: "Antigua and Barbuda",
        totalVisaTypes: 2,
        heroImage: null,
      });

      const metadata = await generateMetadata({
        params: Promise.resolve({ locale: "en", destination: "AG" }),
      });

      expect(cookies).not.toHaveBeenCalled();
      expect(headers).not.toHaveBeenCalled();
      expect(mockGetDestinationDetails).toHaveBeenCalledWith("AG", "en");
      expect(metadata.title).toBe("title");
      expect(metadata.description).toBe("description");
      expect(metadata.alternates).toEqual(
        expect.objectContaining({
          canonical: expect.stringContaining("/en/d/AG"),
        })
      );
    });
  });
});

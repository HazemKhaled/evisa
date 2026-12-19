/**
 * @jest-environment node
 */
import { DestinationsCatalogPage } from "../destinations-catalog-page";

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(async () => ({
    t: (key: string) => key,
  })),
}));

jest.mock("@/lib/services/country-service", () => ({
  getCatalogDestinations: jest.fn(async () => []),
}));

jest.mock("@/lib/json-ld", () => ({
  generateBreadcrumbData: (items: unknown) => items,
  generateBreadcrumbListJsonLd: () => ({}),
  generateCollectionPageJsonLd: () => ({}),
}));

jest.mock("@/lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
}));

jest.mock("@/lib/i18n/region-labels", () => ({
  buildRegionLabels: () => ({}),
}));

jest.mock("@/components/json-ld", () => ({
  MultipleJsonLd: () => null,
}));

jest.mock("@/components/ui/page-breadcrumb", () => ({
  PageBreadcrumb: () => null,
}));

jest.mock("../destinations-catalog-client", () => ({
  DestinationsCatalogClient: () => null,
}));

const { getCatalogDestinations } = jest.requireMock(
  "@/lib/services/country-service"
) as { getCatalogDestinations: jest.Mock };

const globalWithDb = globalThis as { DB?: unknown };

describe("DestinationsCatalogPage database handling", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete globalWithDb.DB;
  });

  afterAll(() => {
    delete globalWithDb.DB;
  });

  it("surfaces a catalogue query failure when the database is configured", async () => {
    globalWithDb.DB = {};
    (getCatalogDestinations as jest.Mock).mockRejectedValueOnce(
      new Error("catalog query failed")
    );

    await expect(DestinationsCatalogPage({ locale: "en" })).rejects.toThrow(
      "catalog query failed"
    );
  });

  it("falls back to the empty catalogue without a D1 binding", async () => {
    (getCatalogDestinations as jest.Mock).mockRejectedValueOnce(
      new Error("no D1 binding")
    );

    await expect(
      DestinationsCatalogPage({ locale: "en" })
    ).resolves.toBeTruthy();
  });

  it("renders the destinations the catalogue returns", async () => {
    globalWithDb.DB = {};
    (getCatalogDestinations as jest.Mock).mockResolvedValueOnce([
      { code: "TR", name: "Turkey", localizedName: "Turkey", region: "Europe" },
    ]);

    await expect(
      DestinationsCatalogPage({ locale: "en" })
    ).resolves.toBeTruthy();
    expect(getCatalogDestinations).toHaveBeenCalledWith("en");
  });
});

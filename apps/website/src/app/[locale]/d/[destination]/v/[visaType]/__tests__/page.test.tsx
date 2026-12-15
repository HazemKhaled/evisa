import { generateMetadata, generateStaticParams } from "../page";

const mockGetDestinationsListWithMetadata = jest.fn();
const mockGetDestinationDetails = jest.fn();
const mockGetVisaTypesByDestination = jest.fn();
const mockGetTranslation = jest.fn();

jest.mock("../../../../../../../lib/services/country-service", () => ({
  getDestinationsListWithMetadata: (...args: unknown[]) =>
    mockGetDestinationsListWithMetadata(...args),
  getDestinationDetails: (...args: unknown[]) =>
    mockGetDestinationDetails(...args),
  validateCountryCode: (code: string) =>
    /^[A-Z]{2}$/.test(code.trim()) ? code.trim() : null,
}));

jest.mock("../../../../../../../lib/services/visa-service", () => ({
  getVisaTypesByDestination: (...args: unknown[]) =>
    mockGetVisaTypesByDestination(...args),
}));

jest.mock("../../../../../../i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

jest.mock("../../../../../../../lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
}));

jest.mock("../../../../../../../lib/utils", () => ({
  generateAlternatesMetadata: () => ({
    canonical: "https://example.com/en/d/SA/v/tourist",
  }),
}));

describe("Visa detail page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
  });

  it("generateStaticParams returns [] when loaders fail", async () => {
    mockGetDestinationsListWithMetadata.mockRejectedValue(new Error("db"));
    await expect(generateStaticParams()).resolves.toEqual([]);
  });

  it("generateMetadata returns noindex for invalid destination codes", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({
        locale: "en",
        destination: "japan",
        visaType: "tourist",
      }),
    });
    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });

  it("generateMetadata returns noindex when visa is missing", async () => {
    mockGetDestinationDetails.mockResolvedValue({
      localizedName: "Saudi Arabia",
      heroImage: null,
    });
    mockGetVisaTypesByDestination.mockResolvedValue([]);

    const metadata = await generateMetadata({
      params: Promise.resolve({
        locale: "en",
        destination: "SA",
        visaType: "nonexistent",
      }),
    });
    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });

  it("generateMetadata returns noindex when destination lookup throws", async () => {
    mockGetDestinationDetails.mockRejectedValue(new Error("db down"));

    const metadata = await generateMetadata({
      params: Promise.resolve({
        locale: "en",
        destination: "SA",
        visaType: "tourist",
      }),
    });

    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });

  it("generateMetadata returns indexed metadata for a known visa", async () => {
    mockGetDestinationDetails.mockResolvedValue({
      localizedName: "Saudi Arabia",
      heroImage: "https://example.com/sa.jpg",
    });
    mockGetVisaTypesByDestination.mockResolvedValue([
      {
        type: "tourist",
        name: "Tourist Visa",
        processingTime: 3,
        fee: 50,
        currency: "USD",
      },
    ]);

    const metadata = await generateMetadata({
      params: Promise.resolve({
        locale: "en",
        destination: "SA",
        visaType: "tourist",
      }),
    });

    expect(metadata).toMatchObject({
      title: "visaDetailPage.meta.title",
      description: "visaDetailPage.meta.description",
      alternates: {
        canonical: "https://example.com/en/d/SA/v/tourist",
      },
    });
    expect(metadata.robots).toBeUndefined();
  });

  it("generateMetadata returns noindex when destination is missing", async () => {
    mockGetDestinationDetails.mockResolvedValue(null);

    const metadata = await generateMetadata({
      params: Promise.resolve({
        locale: "en",
        destination: "SA",
        visaType: "tourist",
      }),
    });

    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
  });

  it("generateMetadata miss payload omits openGraph.url", async () => {
    mockGetDestinationDetails.mockResolvedValue({
      localizedName: "Saudi Arabia",
      heroImage: null,
    });
    mockGetVisaTypesByDestination.mockResolvedValue([]);

    const metadata = await generateMetadata({
      params: Promise.resolve({
        locale: "en",
        destination: "SA",
        visaType: "nonexistent",
      }),
    });

    expect(metadata).toMatchObject({
      robots: { index: false, follow: false },
      alternates: { canonical: null },
    });
    expect(metadata).not.toHaveProperty("openGraph");
  });
});

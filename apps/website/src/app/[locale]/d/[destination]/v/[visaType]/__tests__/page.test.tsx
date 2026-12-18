import VisaDetailPage from "../page";

const mockGetDestinationDetails = jest.fn();
const mockGetVisaTypesByDestination = jest.fn();
const mockNotFound = jest.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

jest.mock("next/navigation", () => ({
  notFound: () => mockNotFound(),
}));

jest.mock("@/lib/services/country-service", () => ({
  getDestinationDetails: (...args: unknown[]) =>
    mockGetDestinationDetails(...args),
  getDestinationsListWithMetadata: jest.fn(async () => []),
  validateCountryCode: (code: string) =>
    /^[A-Z]{2}$/.test(code.trim()) ? code.trim() : null,
}));

jest.mock("@/lib/services/visa-service", () => ({
  getVisaTypesByDestination: (...args: unknown[]) =>
    mockGetVisaTypesByDestination(...args),
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(async () => ({
    t: (key: string) => key,
  })),
}));

describe("Visa detail page database failures", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    delete (globalThis as { DB?: object }).DB;
  });

  it("returns notFound when destination details fail without a D1 binding", async () => {
    mockGetDestinationDetails.mockRejectedValue(new Error("no binding"));

    await expect(
      VisaDetailPage({
        params: Promise.resolve({
          locale: "en",
          destination: "SA",
          visaType: "tourist",
        }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
  });

  it("rethrows destination detail failures when a D1 binding is configured", async () => {
    (globalThis as { DB?: object }).DB = {};
    mockGetDestinationDetails.mockRejectedValue(new Error("db down"));

    await expect(
      VisaDetailPage({
        params: Promise.resolve({
          locale: "en",
          destination: "SA",
          visaType: "tourist",
        }),
      })
    ).rejects.toThrow("db down");
    expect(mockNotFound).not.toHaveBeenCalled();
  });

  it("returns notFound when visa types fail without a D1 binding", async () => {
    mockGetDestinationDetails.mockResolvedValue({
      code: "SA",
      localizedName: "Saudi Arabia",
    });
    mockGetVisaTypesByDestination.mockRejectedValue(new Error("no binding"));

    await expect(
      VisaDetailPage({
        params: Promise.resolve({
          locale: "en",
          destination: "SA",
          visaType: "tourist",
        }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("rethrows visa type failures when a D1 binding is configured", async () => {
    (globalThis as { DB?: object }).DB = {};
    mockGetDestinationDetails.mockResolvedValue({
      code: "SA",
      localizedName: "Saudi Arabia",
    });
    mockGetVisaTypesByDestination.mockRejectedValue(new Error("visa down"));

    await expect(
      VisaDetailPage({
        params: Promise.resolve({
          locale: "en",
          destination: "SA",
          visaType: "tourist",
        }),
      })
    ).rejects.toThrow("visa down");
    expect(mockNotFound).not.toHaveBeenCalled();
  });
});

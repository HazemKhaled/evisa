import { render, screen } from "@testing-library/react";

import { VisaOptionsGrid } from "../visa-options-grid";

const mockGetCountriesByCodes = jest.fn();
const mockGetTranslation = jest.fn();

jest.mock("@/lib/services/country-service", () => ({
  getCountriesByCodes: (...args: unknown[]) => mockGetCountriesByCodes(...args),
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

jest.mock("../visa-type-detail-card", () => ({
  VisaTypeDetailCard: () => <div data-testid="visa-card" />,
}));

jest.mock("../country-pill-list", () => ({
  CountryPillList: () => <div data-testid="country-pills" />,
}));

describe("VisaOptionsGrid", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
  });

  it("renders when getCountriesByCodes throws", async () => {
    mockGetCountriesByCodes.mockRejectedValue(new Error("db down"));

    const destination = {
      code: "SA",
      name: "SA",
      localizedName: "Saudi Arabia",
      heroImage: null,
      about: null,
      continent: "Asia",
      region: "Middle East",
      visaTypes: [
        {
          id: 1,
          type: "tourist",
          name: "Tourist",
          processingTime: 3,
          fee: 50,
          currency: "USD",
        },
      ],
      totalVisaTypes: 1,
      avgProcessingTime: 3,
      minVisaFee: 50,
      hasVisaFreeOptions: true,
    };

    const visaRequirements = {
      visaTypes: destination.visaTypes,
      visaFreeCountries: ["FR", "DE"],
      visaOnArrivalCountries: [],
      processingTimeRange: { min: 1, max: 5 },
      feeRange: { min: 50, max: 50, currency: "USD" },
    };

    const ui = await VisaOptionsGrid({
      destination: destination as never,
      visaRequirements: visaRequirements as never,
      locale: "en",
    });

    render(ui);

    expect(screen.getByTestId("visa-card")).toBeInTheDocument();
    expect(mockGetCountriesByCodes).toHaveBeenCalled();
  });

  it("skips country lookup when eligibility lists are empty", async () => {
    const destination = {
      code: "SA",
      name: "SA",
      localizedName: "Saudi Arabia",
      heroImage: null,
      about: null,
      continent: "Asia",
      region: "Middle East",
      visaTypes: [
        {
          id: 1,
          type: "tourist",
          name: "Tourist",
          processingTime: 3,
          fee: 50,
          currency: "USD",
        },
      ],
      totalVisaTypes: 1,
      avgProcessingTime: 3,
      minVisaFee: 50,
      hasVisaFreeOptions: false,
    };

    const ui = await VisaOptionsGrid({
      destination: destination as never,
      visaRequirements: {
        visaTypes: destination.visaTypes,
        visaFreeCountries: [],
        visaOnArrivalCountries: [],
        processingTimeRange: { min: 1, max: 5 },
        feeRange: { min: 50, max: 50, currency: "USD" },
      } as never,
      locale: "en",
    });

    render(ui);
    expect(mockGetCountriesByCodes).not.toHaveBeenCalled();
    expect(screen.getByTestId("visa-card")).toBeInTheDocument();
  });
});

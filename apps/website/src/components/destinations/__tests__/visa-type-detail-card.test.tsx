import { render, screen } from "@testing-library/react";

import { VisaTypeDetailCard } from "../visa-type-detail-card";

const mockGetAffiliatePartnersForVisaType = jest.fn();
const mockGetTranslation = jest.fn();

jest.mock("@/lib/services/visa-service", () => ({
  getAffiliatePartnersForVisaType: (...args: unknown[]) =>
    mockGetAffiliatePartnersForVisaType(...args),
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

jest.mock("../affiliate-partner-button", () => ({
  AffiliatePartnerButton: () => <div data-testid="affiliate-button" />,
}));

jest.mock("../required-documents", () => ({
  RequiredDocuments: () => null,
}));

describe("VisaTypeDetailCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
  });

  it("renders without a dead CTA when affiliate lookup throws", async () => {
    mockGetAffiliatePartnersForVisaType.mockRejectedValue(new Error("db down"));

    const ui = await VisaTypeDetailCard({
      visaType: {
        id: 1,
        type: "tourist",
        name: "Tourist",
        processingTime: 3,
        fee: 50,
        currency: "USD",
        description: null,
        requiresInterview: false,
        validityDays: 30,
        maxStayDays: 30,
        entries: "single",
      } as never,
      destination: {
        code: "SA",
        localizedName: "Saudi Arabia",
      } as never,
      locale: "en",
    });

    render(ui);

    expect(screen.queryByTestId("affiliate-button")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

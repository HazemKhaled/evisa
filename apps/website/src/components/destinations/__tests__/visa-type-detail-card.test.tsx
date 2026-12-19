import { fireEvent, render, screen } from "@testing-library/react";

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

jest.mock("../required-documents", () => ({
  RequiredDocuments: () => null,
}));

const visaType = {
  id: 1,
  type: "tourist",
  name: "Tourist Visa",
  processingTime: 3,
  fee: 50,
  currency: "USD",
  description: null,
  requiresInterview: false,
  validityDays: 30,
  maxStayDays: 30,
  entries: "single",
} as never;

const destination = {
  code: "JP",
  localizedName: "Japan",
} as never;

function getApplyLink() {
  const link = screen
    .getAllByRole("link")
    .find(candidate => candidate.getAttribute("href")?.includes("/apply?"));
  if (!link) {
    throw new Error("expected affiliate Apply link");
  }
  return link;
}

const verifiedVisaType = {
  id: 1,
  type: "tourist",
  name: "Tourist Visa",
  processingTime: 3,
  fee: 50,
  currency: "USD",
  description: null,
  requiresInterview: false,
  validityDays: 30,
  maxStayDays: 30,
  entries: "single",
  duration: 30,
  sourceUrl: "https://example.gov/visa",
  lastVerifiedAt: "2026-11-01T00:00:00.000Z",
  requirements: ["Passport valid 6 months"],
} as never;

describe("VisaTypeDetailCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.dataLayer = [];
    mockGetTranslation.mockResolvedValue({
      t: (key: string, options?: Record<string, unknown>) => {
        // The card composes its heading from the locale label, so the stub has
        // to resolve both the label and the template.
        if (key === "visaTypes.tourist") return "Tourist";
        if (key === "visaType") return `${String(options?.type)} Visa`;
        return key;
      },
    });
    delete process.env.NEXT_PUBLIC_IVISA_AFFILIATE_ID;
    delete process.env.NEXT_PUBLIC_VEEZAPORTAL_AFFILIATE_ID;
    delete process.env.NEXT_PUBLIC_AIRALO_AFFILIATE_ID;
  });

  afterEach(() => {
    delete window.dataLayer;
  });

  it("hides processing time and duration when the record is not verified", async () => {
    mockGetAffiliatePartnersForVisaType.mockResolvedValue({
      primaryPartner: null,
      fallbackPartners: [],
    });

    const ui = await VisaTypeDetailCard({
      visaType,
      destination,
      locale: "en",
    } as never);
    render(ui);

    expect(screen.queryByText("processing")).not.toBeInTheDocument();
    expect(screen.queryByText("validFor")).not.toBeInTheDocument();
    expect(screen.queryByText("notYetVerified")).not.toBeInTheDocument();
  });

  it("shows processing time and duration once the record is verified", async () => {
    mockGetAffiliatePartnersForVisaType.mockResolvedValue({
      primaryPartner: null,
      fallbackPartners: [],
    });

    const ui = await VisaTypeDetailCard({
      visaType: verifiedVisaType,
      destination,
      locale: "en",
    } as never);
    render(ui);

    expect(screen.getByText("processing")).toBeInTheDocument();
    expect(screen.getByText("validFor")).toBeInTheDocument();
    expect(screen.getByText("3 days")).toBeInTheDocument();
    expect(screen.getByText("30 days")).toBeInTheDocument();
  });

  it("renders a default iVisa Apply href when affiliate lookup throws", async () => {
    mockGetAffiliatePartnersForVisaType.mockRejectedValue(new Error("db down"));

    const ui = await VisaTypeDetailCard({
      visaType,
      destination,
      locale: "en",
    });

    render(ui);

    const link = getApplyLink();
    const href = link.getAttribute("href");

    expect(href).toBeTruthy();
    expect(href).toContain("https://www.ivisa.com/apply?");
    expect(href).toContain("utm_source=gettravelvisa.com");
    expect(href).toContain("destination_code=JP");
    expect(href).not.toContain("affiliate_id=");
    expect(link).toHaveAttribute("rel", "sponsored noopener noreferrer");
    expect(
      screen.queryByRole("button", { name: /checkEligibility/i })
    ).not.toBeInTheDocument();
  });

  it("renders a default iVisa Apply href when no primary partner is mapped", async () => {
    mockGetAffiliatePartnersForVisaType.mockResolvedValue({
      primaryPartner: null,
      fallbackPartners: [],
    });

    const ui = await VisaTypeDetailCard({
      visaType,
      destination,
      locale: "en",
    });

    render(ui);

    const link = getApplyLink();
    const href = link.getAttribute("href");

    expect(href).toContain("https://www.ivisa.com/apply?");
    expect(href).not.toContain("affiliate_id=");
    expect(link).toHaveTextContent("applyNow");
    expect(link).not.toHaveTextContent("iVisa");
  });

  it("uses the DB primary partner when one is available", async () => {
    mockGetAffiliatePartnersForVisaType.mockResolvedValue({
      primaryPartner: {
        slug: "veezaportal",
        name: "Veeza Portal",
      },
      fallbackPartners: [],
    });

    const ui = await VisaTypeDetailCard({
      visaType,
      destination,
      locale: "en",
    });

    render(ui);

    const link = getApplyLink();
    const href = link.getAttribute("href");

    expect(href).toContain("https://veezaportal.com/apply?");
    expect(href).not.toContain("affiliate_id=");
    expect(link).toHaveTextContent("applyNow");
    expect(link).not.toHaveTextContent("Veeza Portal");
  });

  it("does not render a redundant visa-type label beside the footer CTA", async () => {
    mockGetAffiliatePartnersForVisaType.mockResolvedValue({
      primaryPartner: null,
      fallbackPartners: [],
    });

    const ui = await VisaTypeDetailCard({
      visaType,
      destination,
      locale: "en",
    });

    render(ui);

    const detailLinks = screen
      .getAllByRole("link")
      .filter(link => link.getAttribute("href") === "/en/d/JP/v/tourist");

    // Header title remains the crawlable detail link; footer must not duplicate Tourist Visa.
    expect(detailLinks).toHaveLength(1);
    expect(detailLinks[0]).toHaveTextContent("Tourist Visa");
  });

  it("renders a crawlable visa-detail link for the card", async () => {
    mockGetAffiliatePartnersForVisaType.mockResolvedValue({
      primaryPartner: null,
      fallbackPartners: [],
    });

    const ui = await VisaTypeDetailCard({
      visaType,
      destination,
      locale: "en",
    });

    render(ui);

    const detailLinks = screen
      .getAllByRole("link")
      .filter(link => link.getAttribute("href") === "/en/d/JP/v/tourist");

    expect(detailLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("pushes affiliate_click with destination_card location on click", async () => {
    mockGetAffiliatePartnersForVisaType.mockResolvedValue({
      primaryPartner: null,
      fallbackPartners: [],
    });

    const ui = await VisaTypeDetailCard({
      visaType,
      destination,
      locale: "en",
    });

    render(ui);
    fireEvent.click(getApplyLink());

    expect(window.dataLayer).toEqual([
      {
        event: "affiliate_click",
        partner: "iVisa",
        destination: "JP",
        visa_type: "Tourist Visa",
        locale: "en",
        cta_location: "destination_card",
      },
    ]);
  });
});

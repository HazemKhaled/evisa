import { render, screen } from "@testing-library/react";
import { cookies, headers } from "next/headers";

import DestinationPage from "../page";

const mockGetDestinationsListWithMetadata = jest.fn();
const mockGetDestinationDetails = jest.fn();
const mockGetTranslation = jest.fn();
const mockGetVisaRequirements = jest.fn();
const mockGetBlogPostsByDestination = jest.fn();
const mockCheckVisaEligibility = jest.fn();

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

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

jest.mock("@/lib/services/country-service", () => ({
  getDestinationsListWithMetadata: (...args: unknown[]) =>
    mockGetDestinationsListWithMetadata(...args),
  getDestinationDetails: (...args: unknown[]) =>
    mockGetDestinationDetails(...args),
  validateCountryCode: (code: string) =>
    /^[A-Z]{2}$/.test(code.trim()) ? code.trim() : null,
}));

jest.mock("@/lib/services/blog-service", () => ({
  getBlogPostsByDestination: (...args: unknown[]) =>
    mockGetBlogPostsByDestination(...args),
}));

jest.mock("@/lib/services/visa-service", () => ({
  checkVisaEligibility: (...args: unknown[]) =>
    mockCheckVisaEligibility(...args),
  getVisaRequirements: (...args: unknown[]) => mockGetVisaRequirements(...args),
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: (...args: unknown[]) => mockGetTranslation(...args),
}));

jest.mock("@/lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
}));

jest.mock("@/lib/utils", () => ({
  generateAlternatesMetadata: jest.fn(() => ({
    canonical: "https://example.com/en/d/SA",
  })),
}));

jest.mock("@/lib/json-ld", () => ({
  generateDestinationJsonLd: jest.fn(() => ({ "@type": "TouristDestination" })),
  generateBreadcrumbData: jest.fn(() => []),
  generateBreadcrumbListJsonLd: jest.fn(() => ({ "@type": "BreadcrumbList" })),
  generateFAQPageJsonLd: jest.fn(() => ({ "@type": "FAQPage" })),
}));

jest.mock("@/components/json-ld", () => ({
  MultipleJsonLd: () => <div data-testid="json-ld" />,
}));

jest.mock("@/components/destinations/passport-sync", () => ({
  PassportSync: () => null,
}));

jest.mock("@/components/destinations/visa-options-grid", () => ({
  VisaOptionsGrid: () => <div data-testid="visa-options-grid" />,
}));

const mockDestinationHero = jest.fn(
  ({ showTravelGuides }: { showTravelGuides?: boolean }) => (
    <div
      data-testid="destination-hero"
      data-show-travel-guides={String(Boolean(showTravelGuides))}
    />
  )
);

jest.mock("@/components/destinations/destination-hero", () => ({
  DestinationHero: (props: { showTravelGuides?: boolean }) =>
    mockDestinationHero(props),
}));

jest.mock("@/components/destinations/destination-card", () => ({
  DestinationCard: () => null,
}));

jest.mock("@/components/blog/blog-post-card", () => ({
  BlogPostCard: () => null,
}));

jest.mock("@/components/ui/page-breadcrumb", () => ({
  PageBreadcrumb: () => <nav data-testid="breadcrumb" />,
}));

describe("DestinationPage body", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (globalThis as { DB?: object }).DB = {};
    mockGetTranslation.mockResolvedValue({
      t: (key: string) => key,
    });
    mockGetVisaRequirements.mockResolvedValue(null);
    mockGetBlogPostsByDestination.mockResolvedValue([]);
    mockCheckVisaEligibility.mockResolvedValue(null);
    mockGetDestinationDetails.mockResolvedValue({
      code: "SA",
      name: "SA",
      localizedName: "Saudi Arabia",
      heroImage: null,
      about: "About SA",
      continent: "Asia",
      region: "Middle East",
      visaTypes: [{ id: 1, type: "tourist", name: "Tourist" }],
      totalVisaTypes: 1,
      avgProcessingTime: 3,
      minVisaFee: 50,
      hasVisaFreeOptions: false,
    });
  });

  it("returns notFound when destination details fail without a D1 binding", async () => {
    delete (globalThis as { DB?: object }).DB;
    mockGetDestinationDetails.mockRejectedValue(new Error("no binding"));

    await expect(
      DestinationPage({
        params: Promise.resolve({ locale: "en", destination: "SA" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("rethrows destination detail failures when a D1 binding is configured", async () => {
    mockGetDestinationDetails.mockRejectedValue(new Error("db down"));

    await expect(
      DestinationPage({
        params: Promise.resolve({ locale: "en", destination: "SA" }),
      })
    ).rejects.toThrow("db down");
  });

  it("still renders when related destinations query throws", async () => {
    mockGetDestinationsListWithMetadata.mockRejectedValue(
      new Error("Database connection failed")
    );

    const ui = await DestinationPage({
      params: Promise.resolve({ locale: "en", destination: "SA" }),
    });

    render(ui);

    expect(screen.getByTestId("destination-hero")).toBeInTheDocument();
    expect(screen.getByTestId("visa-options-grid")).toBeInTheDocument();
    expect(mockGetDestinationsListWithMetadata).toHaveBeenCalledWith(
      "en",
      25,
      "popular",
      "Asia"
    );
  });

  it("hides travel guides when the destination has no posts", async () => {
    mockGetDestinationsListWithMetadata.mockResolvedValue([]);
    mockGetBlogPostsByDestination.mockResolvedValue([]);

    const ui = await DestinationPage({
      params: Promise.resolve({ locale: "en", destination: "SA" }),
    });

    render(ui);

    expect(screen.getByTestId("destination-hero")).toHaveAttribute(
      "data-show-travel-guides",
      "false"
    );
  });

  it("shows travel guides when the destination has posts", async () => {
    mockGetDestinationsListWithMetadata.mockResolvedValue([]);
    mockGetBlogPostsByDestination.mockResolvedValue([
      {
        slug: "si-guide",
        title: "Guide",
        description: "Desc",
        destinations: ["SA"],
      },
    ]);

    const ui = await DestinationPage({
      params: Promise.resolve({ locale: "en", destination: "SA" }),
    });

    render(ui);

    expect(screen.getByTestId("destination-hero")).toHaveAttribute(
      "data-show-travel-guides",
      "true"
    );
    expect(cookies).not.toHaveBeenCalled();
    expect(headers).not.toHaveBeenCalled();
    expect(mockCheckVisaEligibility).not.toHaveBeenCalled();
  });
});

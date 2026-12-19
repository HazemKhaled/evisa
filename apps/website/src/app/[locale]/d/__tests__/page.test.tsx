import { render, screen } from "@testing-library/react";

import DestinationsPage, {
  generateMetadata,
  generateStaticParams,
  revalidate,
} from "../page";

let mockSearchParams = new URLSearchParams();
const mockPush = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/en/d",
  useSearchParams: () => mockSearchParams,
}));

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(async (_locale: string, ns: string) => ({
    t: (key: string, params?: Record<string, string | number>) => {
      if (ns === "navigation") {
        const navMap: Record<string, string> = {
          "breadcrumb.home": "Home",
          "breadcrumb.destinations": "Destinations",
        };
        return navMap[key] || key;
      }
      if (ns === "common") {
        const commonMap: Record<string, string> = {
          "pagination.previous": "Previous",
          "pagination.next": "Next",
          "pagination.page": "Page",
          "pagination.of": "of",
        };
        return commonMap[key] || key;
      }
      if (key === "results.showing" && params) {
        return `Showing ${params.count} of ${params.total} destinations`;
      }
      const destMap: Record<string, string> = {
        title: "All Travel Destinations",
        description: "Explore visa requirements",
        ogTitle: "Global Visa Requirements",
        ogDescription: "Find visa info",
        twitterTitle: "Visa Guide",
        twitterDescription: "Discover visa requirements",
        "meta.title": "All Travel Destinations",
        "meta.description": "Explore visa requirements",
        "hero.title": "Explore Global Destinations",
        "hero.description": "Discover visa requirements worldwide.",
        "hero.searchPlaceholder": "Search destinations...",
        "filters.allContinents": "All Continents",
        "filters.searchLabel": "Search destinations",
        "filters.continentLabel": "Filter by continent",
        "destinationCard.visaTypes": "Visa Types",
        "destinationCard.processingTime": "Processing",
        "destinationCard.viewDetails": "View Details",
        "destinationCard.days": "days",
        "destinationCard.notAvailable": "N/A",
        "empty.title": "No Destinations Found",
        "empty.description": "Try adjusting your filters.",
        "empty.clearFilters": "Clear All Filters",
      };
      return destMap[key] || key;
    },
  })),
}));

const mockDestinations = Array.from({ length: 25 }, (_, idx) => ({
  code: idx === 0 ? "JP" : `C${String(idx).padStart(2, "0")}`,
  name: idx === 0 ? "Japan" : `Country ${idx + 1}`,
  localizedName: idx === 0 ? "Japan" : `Country ${idx + 1}`,
  heroImage: null,
  about: `About Country ${idx + 1}`,
  continent: idx < 5 ? "Asia" : "Europe",
  region: "Region",
  totalVisaTypes: 3,
  avgProcessingTime: 5,
  minVisaFee: 50,
  hasVisaFreeOptions: true,
}));

jest.mock("@/lib/services/country-service", () => ({
  getDestinationContinents: jest.fn(async () => ["Asia", "Europe"]),
  getDestinationsListWithMetadata: jest.fn(async () => mockDestinations),
  // The catalog page reads the whole list through its own entry point.
  getCatalogDestinations: jest.fn(async () => mockDestinations),
}));

describe("DestinationsPage ISR page", () => {
  beforeEach(() => {
    mockSearchParams = new URLSearchParams();
    mockPush.mockClear();
  });

  it("exports daily revalidate TTL and static locale params", () => {
    expect(revalidate).toBe(86400);
    const params = generateStaticParams();
    expect(params).toEqual(
      expect.arrayContaining([{ locale: "en" }, { locale: "ar" }])
    );
  });

  it("generates metadata without reading searchParams", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en" }),
    });
    expect(metadata.title).toEqual({
      absolute: "All Travel Destinations | site.name",
    });
  });

  it("renders all destinations on single page", async () => {
    const ui = await DestinationsPage({
      params: Promise.resolve({ locale: "en" }),
    });

    render(ui);

    expect(screen.getByText("Explore Global Destinations")).toBeInTheDocument();
    expect(screen.getByText("Japan")).toBeInTheDocument();
    expect(screen.getByText("Country 25")).toBeInTheDocument();
    expect(
      screen.getByText("Showing 25 of 25 destinations")
    ).toBeInTheDocument();
  });

  it("renders letter index bar", async () => {
    const ui = await DestinationsPage({
      params: Promise.resolve({ locale: "en" }),
    });

    render(ui);

    expect(screen.getByText("Japan")).toBeInTheDocument();
    // Verify letter index contains A for "Asia" region countries
    expect(screen.getByText("A")).toBeInTheDocument();
  });
});

describe("DestinationsPage D1 build fallback", () => {
  it("rethrows service failures when D1 is configured", async () => {
    const dbHandle = globalThis as { DB?: unknown };
    dbHandle.DB = {};
    const { getCatalogDestinations } =
      await import("@/lib/services/country-service");
    (getCatalogDestinations as jest.Mock).mockRejectedValueOnce(
      new Error("D1 unavailable")
    );

    try {
      await expect(
        DestinationsPage({ params: Promise.resolve({ locale: "en" }) })
      ).rejects.toThrow("D1 unavailable");
    } finally {
      delete dbHandle.DB;
    }
  });

  it("renders an empty catalog when the service fails on a build without D1", async () => {
    const dbHandle = globalThis as { DB?: unknown };
    delete dbHandle.DB;
    const { getCatalogDestinations } =
      await import("@/lib/services/country-service");
    (getCatalogDestinations as jest.Mock).mockRejectedValueOnce(
      new Error("no binding during build")
    );
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    try {
      const ui = await DestinationsPage({
        params: Promise.resolve({ locale: "en" }),
      });

      render(ui);

      expect(
        screen.getByText("Showing 0 of 0 destinations")
      ).toBeInTheDocument();
    } finally {
      consoleError.mockRestore();
    }
  });
});

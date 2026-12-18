import { render, screen } from "@testing-library/react";

import { getDestinationsListWithMetadataPaginated } from "@/lib/services/country-service";

import DestinationsPaginatedPage, {
  generateMetadata,
  generateStaticParams,
  revalidate,
} from "../page";

const mockGetDestinations =
  getDestinationsListWithMetadataPaginated as jest.MockedFunction<
    typeof getDestinationsListWithMetadataPaginated
  >;

const mockRedirect = jest.fn((url: string) => {
  throw new Error(`NEXT_REDIRECT:${url}`);
});
const mockNotFound = jest.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => "/en/d/page/2",
  useSearchParams: () => new URLSearchParams(),
  redirect: (url: string) => mockRedirect(url),
  notFound: () => mockNotFound(),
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
  getDestinationsListWithMetadataPaginated: jest.fn(async () => ({
    destinations: mockDestinations,
    total: mockDestinations.length,
    hasMore: false,
    currentPage: 1,
    totalPages: 2,
  })),
}));

describe("Destinations path-based pagination page", () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockNotFound.mockClear();
    (globalThis as { DB?: object }).DB = {};
    mockGetDestinations.mockResolvedValue({
      destinations: mockDestinations,
      total: mockDestinations.length,
      hasMore: false,
      currentPage: 1,
      totalPages: 2,
    });
  });

  afterAll(() => {
    delete (globalThis as { DB?: object }).DB;
  });

  it("exports daily revalidate TTL", () => {
    expect(revalidate).toBe(86400);
  });

  it("generateStaticParams includes page 2+ only", async () => {
    const params = await generateStaticParams();
    expect(params).toEqual(expect.arrayContaining([{ locale: "en", n: "2" }]));
    expect(params.some(p => p.n === "1")).toBe(false);
  });

  it("metadata includes Page N and self-canonical", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en", n: "2" }),
    });
    expect(metadata.title).toEqual({
      absolute: "All Travel Destinations – Page 2 | site.name",
    });
    expect(metadata.alternates?.canonical).toContain("/en/d/page/2");
  });

  it("renders page 2 destination codes distinct from page 1", async () => {
    const ui = await DestinationsPaginatedPage({
      params: Promise.resolve({ locale: "en", n: "2" }),
    });
    render(ui);

    expect(screen.getByText("Country 21")).toBeInTheDocument();
    expect(screen.getByText("Country 25")).toBeInTheDocument();
    expect(screen.queryByText("Japan")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1" })).toHaveAttribute(
      "href",
      "/en/d"
    );
    expect(screen.getByRole("link", { name: "2" })).toHaveAttribute(
      "href",
      "/en/d/page/2"
    );
  });

  it("redirects /page/1 to the destinations index", async () => {
    await expect(
      DestinationsPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "1" }),
      })
    ).rejects.toThrow("NEXT_REDIRECT:/en/d");
    expect(mockRedirect).toHaveBeenCalledWith("/en/d");
  });

  it("notFounds pages past the last destinations page", async () => {
    // 25 destinations / 20 per page => 2 pages.
    await expect(
      DestinationsPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "3" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(
      DestinationsPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "999" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalled();
  });

  it("generateMetadata notFounds out-of-range pages", async () => {
    await expect(
      generateMetadata({
        params: Promise.resolve({ locale: "en", n: "999" }),
      })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("rethrows catalog load failures when a D1 binding is configured", async () => {
    mockGetDestinations
      .mockResolvedValueOnce({
        destinations: mockDestinations,
        total: mockDestinations.length,
        hasMore: false,
        currentPage: 1,
        totalPages: 2,
      })
      .mockRejectedValueOnce(new Error("catalog down"));

    await expect(
      DestinationsPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "2" }),
      })
    ).rejects.toThrow("catalog down");
    expect(mockNotFound).not.toHaveBeenCalled();
  });

  it("rethrows DB errors when a D1 binding is configured instead of 404ing", async () => {
    mockGetDestinations.mockRejectedValueOnce(new Error("db down"));
    await expect(
      DestinationsPaginatedPage({
        params: Promise.resolve({ locale: "en", n: "2" }),
      })
    ).rejects.toThrow("db down");
    expect(mockNotFound).not.toHaveBeenCalled();
  });
});

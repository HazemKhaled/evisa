import { render, screen } from "@testing-library/react";
import { notFound } from "next/navigation";
import * as React from "react";

import { languages } from "@/app/i18n/settings";

import PassportHubPage, {
  generateMetadata,
  generateStaticParams,
} from "../page";

const mockGetPassportMobility = jest.fn();
const mockGetDestinationsListWithMetadata = jest.fn();

jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

jest.mock("../../../../../lib/services/country-service", () => ({
  getDestinationsListWithMetadata: (...args: unknown[]) =>
    mockGetDestinationsListWithMetadata(...args),
}));

jest.mock("../../../../../components/passports/passport-hub-client", () => ({
  PassportHubClient: ({
    locale,
    passportCode,
    destinations,
    translations,
  }: {
    locale: string;
    passportCode: string;
    destinations: { destinationCode: string }[];
    translations: { tabs: { all: string } };
  }) => (
    <div
      data-testid="passport-hub-client"
      data-locale={locale}
      data-passport={passportCode}
      data-destination-count={destinations.length}
      data-tab-all={translations.tabs.all}
    />
  ),
}));

jest.mock("../../../../../lib/services/visa-service", () => ({
  getPassportMobility: (...args: unknown[]) => mockGetPassportMobility(...args),
  // Cross-links: one other passport is enough for the block to render.
  getPassportIndex: jest.fn(async () => [
    {
      passportCode: "FR",
      passportName: "France",
      destinationCount: 190,
      mobilityScore: 150,
    },
  ]),
}));

jest.mock("../../../../i18n", () => ({
  getTranslation: jest.fn(
    async (locale: string, _ns?: string, options?: { keyPrefix?: string }) => ({
      t: (key: string, vars?: Record<string, unknown>) => {
        const prefix = options?.keyPrefix ? `${options.keyPrefix}.` : "";
        const fullKey = `${prefix}${key}`;
        if (vars && Object.keys(vars).length > 0) {
          const varString = Object.entries(vars)
            .map(([k, v]) => `${k}=${String(v)}`)
            .join(",");
          return `[${locale}] ${fullKey}: ${varString}`;
        }
        return `[${locale}] ${fullKey}`;
      },
    })
  ),
}));

const mobilityFixture = {
  passportCode: "US",
  passportName: "United States",
  mobilityScore: 3,
  sourcedDestinationCount: 3,
  unsourcedDestinationCount: 0,
  statusCounts: {
    visa_free: 2,
    on_arrival: 1,
    eta: 0,
    required: 1,
    not_allowed: 0,
  },
  destinations: [
    {
      destinationCode: "AE",
      destinationName: "United Arab Emirates",
      continent: "Asia",
      eligibilityStatus: "visa_free" as const,
      maxStayDays: 90,
    },
    {
      destinationCode: "EG",
      destinationName: "Egypt",
      continent: "Africa",
      eligibilityStatus: "on_arrival" as const,
    },
    {
      destinationCode: "GB",
      destinationName: "United Kingdom",
      continent: "Europe",
      eligibilityStatus: "required" as const,
    },
    {
      destinationCode: "DE",
      destinationName: "Germany",
      continent: "Europe",
      eligibilityStatus: "visa_free" as const,
      maxStayDays: 90,
    },
  ],
};

describe("PassportHubPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPassportMobility.mockResolvedValue(mobilityFixture);
    mockGetDestinationsListWithMetadata.mockResolvedValue([{ code: "AE" }]);
  });

  const makeParams = (locale = "en", iso = "us") => ({
    params: Promise.resolve({ locale, iso }),
  });

  describe("generateStaticParams", () => {
    it("returns hub params for every high-priority passport in every locale", async () => {
      const params = await generateStaticParams();

      expect(params).toHaveLength(languages.length * 15);
      const usPaths = params.filter(p => p.iso === "US");
      expect(usPaths.map(p => p.locale).sort()).toEqual([...languages].sort());
    });

    it("returns no params when the database is unreachable at build time", async () => {
      mockGetDestinationsListWithMetadata.mockRejectedValue(
        new Error("DATABASE_URL is not set")
      );

      const params = await generateStaticParams();

      expect(params).toEqual([]);
    });
  });

  describe("generateMetadata", () => {
    it("builds localized metadata with canonical and hreflang alternates", async () => {
      for (const locale of languages) {
        const metadata = await generateMetadata(makeParams(locale, "us"));

        const expectedCanonical = `https://gettravelvisa.com/${locale}/passport/US`;
        expect(metadata.alternates?.canonical).toBe(expectedCanonical);

        const languageAlternates = metadata.alternates?.languages as Record<
          string,
          string
        >;
        for (const lang of languages) {
          expect(languageAlternates[lang]).toBe(
            `https://gettravelvisa.com/${lang}/passport/US`
          );
        }
        expect(languageAlternates["x-default"]).toBe(
          "https://gettravelvisa.com/en/passport/US"
        );

        // The hub title bypasses the layout template so buildDocumentTitle can
        // hold it inside the SERP limit, so it arrives as an absolute title.
        expect((metadata.title as { absolute: string }).absolute).toContain(
          "passportHubPage.meta.title"
        );
        expect(metadata.description).toContain(
          "passportHubPage.meta.description"
        );
      }
    });

    it("returns notFound title for an invalid passport code", async () => {
      const metadata = await generateMetadata(makeParams("en", "xyz"));
      expect(metadata.title).toContain("passportHubPage.meta.notFound");
    });

    it("returns notFound title when the passport country is unknown", async () => {
      mockGetPassportMobility.mockResolvedValue(null);
      const metadata = await generateMetadata(makeParams("en", "us"));
      expect(metadata.title).toContain("passportHubPage.meta.notFound");
    });
  });

  describe("page rendering", () => {
    it("renders hero, mobility score, and status counters", async () => {
      const Page = await PassportHubPage(makeParams("en", "us"));
      render(Page);

      expect(
        screen.getByTestId("passport-hub-mobility-score")
      ).toHaveTextContent("3");
      expect(
        screen.getByTestId("passport-hub-count-visa_free")
      ).toHaveTextContent("2");
      expect(
        screen.getByTestId("passport-hub-count-on_arrival")
      ).toHaveTextContent("1");
      expect(
        screen.getByTestId("passport-hub-count-required")
      ).toHaveTextContent("1");
    });

    it("passes destinations and translations to the client filter", async () => {
      const Page = await PassportHubPage(makeParams("en", "us"));
      render(Page);

      const client = screen.getByTestId("passport-hub-client");
      expect(client).toHaveAttribute("data-locale", "en");
      expect(client).toHaveAttribute("data-passport", "US");
      expect(client).toHaveAttribute("data-destination-count", "4");
    });

    it("emits BreadcrumbList, CollectionPage, and FAQPage JSON-LD", async () => {
      const Page = await PassportHubPage(makeParams("en", "us"));
      const { container } = render(Page);

      const scripts = container.querySelectorAll(
        'script[type="application/ld+json"]'
      );
      expect(scripts.length).toBeGreaterThan(0);

      const payload = JSON.parse(scripts[0].textContent ?? "{}");
      expect(payload["@context"]).toBe("https://schema.org");
      const types = payload["@graph"].map(
        (node: { "@type": string }) => node["@type"]
      );
      expect(types).toContain("BreadcrumbList");
      expect(types).toContain("CollectionPage");
      expect(types).toContain("FAQPage");

      const collection = payload["@graph"].find(
        (node: { "@type": string }) => node["@type"] === "CollectionPage"
      );
      expect(collection.mainEntity.itemListElement).toHaveLength(4);
      // Cards link to P1-1 destination-passport pages
      expect(collection.mainEntity.itemListElement[0].url).toBe(
        "https://gettravelvisa.com/en/d/AE/p/US"
      );
    });

    it("calls notFound for an invalid passport code", async () => {
      await expect(PassportHubPage(makeParams("en", "xyz"))).rejects.toThrow(
        "NEXT_NOT_FOUND"
      );
      expect(notFound).toHaveBeenCalled();
    });

    it("calls notFound when the passport country is unknown", async () => {
      mockGetPassportMobility.mockResolvedValue(null);
      await expect(PassportHubPage(makeParams("en", "us"))).rejects.toThrow(
        "NEXT_NOT_FOUND"
      );
    });
  });
});

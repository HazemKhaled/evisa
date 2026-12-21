/* eslint-disable @typescript-eslint/no-require-imports --
 * jest.mock factories are hoisted above the imports, so the locale files are
 * read with require() inside the factory rather than through module bindings
 * that do not exist yet at that point. */
import { render, screen } from "@testing-library/react";

import { languages } from "@/app/i18n/settings";
import { buildDocumentTitle } from "@/lib/seo-metadata";

import PassportHubPage, { generateMetadata } from "../[iso]/page";

const mockLocalesRoot = require("node:path").resolve(
  __dirname,
  "../../../../../public/locales"
);

const mockGetPassportMobility = jest.fn();

jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

jest.mock("@/lib/services/visa-service", () => ({
  getPassportMobility: (...args: unknown[]) => mockGetPassportMobility(...args),
  getPassportCodesWithEligibility: jest.fn(async () => []),
  getPassportIndex: jest.fn(async () => []),
}));

jest.mock("@/lib/services/country-service", () => ({
  getDestinationsListWithMetadata: jest.fn(async () => []),
}));

/**
 * The real translator: reads the locale files the site ships, so this test
 * fails when a page renders English copy under a non-English locale instead of
 * only when a key is missing.
 */
jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(
    async (
      locale: string,
      namespace: string,
      options?: { keyPrefix?: string }
    ) => {
      const fs = require("node:fs");
      const path = require("node:path");
      const data = JSON.parse(
        fs.readFileSync(
          path.join(mockLocalesRoot, locale, `${namespace}.json`),
          "utf8"
        )
      );

      return {
        t: (key: string, vars?: Record<string, unknown>) => {
          const fullKey = options?.keyPrefix
            ? `${options.keyPrefix}.${key}`
            : key;
          const value = fullKey
            .split(".")
            .reduce<unknown>(
              (current, part) =>
                current && typeof current === "object"
                  ? (current as Record<string, unknown>)[part]
                  : undefined,
              data
            );

          if (typeof value !== "string") {
            throw new Error(
              `Missing translation ${locale}:${namespace}:${key}`
            );
          }

          return vars
            ? value.replace(/\{\{(\w+)\}\}/g, (_match, name: string) =>
                String(vars[name] ?? "")
              )
            : value;
        },
      };
    }
  ),
}));

function loadNamespace(locale: string, namespace: string) {
  const fs = require("node:fs");
  const path = require("node:path");
  return JSON.parse(
    fs.readFileSync(
      path.join(mockLocalesRoot, locale, `${namespace}.json`),
      "utf8"
    )
  );
}

function interpolate(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name: string) =>
    String(vars[name] ?? "")
  );
}

/** Localized passport name, the way countries_i18n supplies it. */
const PASSPORT_NAMES: Record<string, string> = {
  en: "United States",
  es: "Estados Unidos",
  ar: "الولايات المتحدة",
  pt: "Estados Unidos",
  ru: "Соединённые Штаты",
  de: "Vereinigte Staaten",
  fr: "États-Unis",
  it: "Stati Uniti",
};

/** Copy that only the English file carries; none of it may appear elsewhere. */
const ENGLISH_ONLY_MARKERS = [
  "Where Can",
  "Mobility Score",
  "Max stay",
  "View details",
  "No destinations match",
  "All Regions",
  "Visa on Arrival",
  "Visa Required",
];

function mobilityFixture(locale: string) {
  return {
    passportCode: "US",
    passportName: PASSPORT_NAMES[locale],
    mobilityScore: 3,
    sourcedDestinationCount: 3,
    unsourcedDestinationCount: 0,
    statusCounts: {
      visa_free: 2,
      on_arrival: 1,
      eta: 0,
      required: 1,
      unknown: 0,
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
        destinationCode: "DE",
        destinationName: "Germany",
        continent: "Europe",
        eligibilityStatus: "visa_free" as const,
        maxStayDays: 90,
      },
    ],
  };
}

describe("passport hub localisation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPassportMobility.mockImplementation(
      async (code: string, locale: string) => mobilityFixture(locale)
    );
  });

  const makeParams = (locale: string) => ({
    params: Promise.resolve({ locale, iso: "us" }),
  });

  it.each(languages)(
    "renders the %s hub body from that locale's own copy",
    async locale => {
      const Page = await PassportHubPage(makeParams(locale));
      const { container } = render(Page);

      const dict = loadNamespace(locale, "destination-page");
      const heading = interpolate(dict.passportHubPage.hero.heading, {
        passport: PASSPORT_NAMES[locale],
        year: new Date().getFullYear(),
      });
      const subheading = interpolate(dict.passportHubPage.hero.subheading, {
        passport: PASSPORT_NAMES[locale],
        total: 3,
      });

      const h1 = screen.getByRole("heading", { level: 1 });
      expect(h1).toHaveTextContent(heading);
      expect(container.textContent).toContain(subheading);
      expect(container.textContent).toContain(
        dict.passportHubPage.tabs.visaFree
      );
      expect(container.textContent).toContain(
        interpolate(dict.passportHubPage.faq.mobilityQuestion, {
          passport: PASSPORT_NAMES[locale],
        })
      );

      if (locale !== "en") {
        for (const marker of ENGLISH_ONLY_MARKERS) {
          expect(container.textContent).not.toContain(marker);
        }
      }
    }
  );

  it("renders the Arabic heading in Arabic script with an Arabic question mark", async () => {
    const Page = await PassportHubPage(makeParams("ar"));
    const { container } = render(Page);

    const h1 = screen.getByRole("heading", { level: 1 });
    const text = h1.textContent ?? "";

    expect(text).not.toMatch(/[A-Za-z]/);
    expect(text.trimEnd().endsWith("؟")).toBe(true);
    expect(container.textContent).not.toMatch(/[\u{1F1E6}-\u{1F1FF}]/u);
  });

  it("renders flags as images, not emoji, in the heading and the cards", async () => {
    const Page = await PassportHubPage(makeParams("en"));
    render(Page);

    const cards = screen.getAllByTestId("passport-hub-destination-card");
    const cardFlags = cards.map(card =>
      card.querySelector("img")?.getAttribute("src")
    );

    expect(cardFlags).toEqual(
      expect.arrayContaining([
        expect.stringContaining("flagcdn.com/w80/ae.png"),
        expect.stringContaining("flagcdn.com/w80/eg.png"),
        expect.stringContaining("flagcdn.com/w80/de.png"),
      ])
    );

    for (const card of cards) {
      expect(card.textContent).not.toMatch(/[\u{1F1E6}-\u{1F1FF}]/u);
    }
  });

  it("shows max stay where it exists and nothing where it does not", async () => {
    const Page = await PassportHubPage(makeParams("en"));
    render(Page);

    const cards = screen.getAllByTestId("passport-hub-destination-card");
    const byCode = (code: string) =>
      cards.find(card => card.getAttribute("data-destination") === code);

    expect(byCode("AE")?.textContent).toContain("Max stay: 90 days");
    // No permitted stay on record: the slot stays empty rather than showing a
    // region where the reader expects a duration.
    expect(byCode("EG")?.textContent).not.toContain("Africa");
    expect(byCode("EG")?.textContent).not.toContain("Max stay");
  });

  it.each(languages)(
    "keeps hub titles inside the SERP limit for %s",
    async locale => {
      const dict = loadNamespace(locale, "destination-page");
      const common = loadNamespace(locale, "common");
      const brandName = common.site.name;

      for (const passport of ["United States", "United Arab Emirates"]) {
        const title = buildDocumentTitle(
          interpolate(dict.passportHubPage.meta.title, { passport }),
          brandName
        );

        expect(title.length).toBeLessThanOrEqual(65);
        expect(title).not.toContain("...");
      }

      // The real page wires the same template through buildDocumentTitle.
      const metadata = await generateMetadata(makeParams(locale));
      const absolute = (metadata.title as { absolute: string }).absolute;
      expect(absolute).toBe(
        buildDocumentTitle(
          interpolate(dict.passportHubPage.meta.title, {
            passport: PASSPORT_NAMES[locale],
          }),
          brandName
        )
      );
      expect(absolute.length).toBeLessThanOrEqual(65);
    }
  );
});

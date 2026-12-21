/* eslint-disable @typescript-eslint/no-require-imports --
 * jest.mock factories are hoisted above the imports, so the locale files are
 * read with require() inside the factory rather than through module bindings
 * that do not exist yet at that point. */
import { render, screen } from "@testing-library/react";

import { languages } from "@/app/i18n/settings";

import PassportIndexPage, { generateMetadata } from "../page";

const mockLocalesRoot = require("node:path").resolve(
  __dirname,
  "../../../../../public/locales"
);

const mockGetPassportIndex = jest.fn();

jest.mock("@/lib/services/visa-service", () => ({
  getPassportIndex: (...args: unknown[]) => mockGetPassportIndex(...args),
}));

jest.mock("@/lib/database-render", () => ({
  requireDatabaseBackedRender: jest.fn(),
  rethrowIfDatabaseConfigured: jest.fn(),
}));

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

const indexFixture = [
  {
    passportCode: "DE",
    passportName: "Germany",
    destinationCount: 190,
    mobilityScore: 190,
  },
  {
    passportCode: "US",
    passportName: "United States",
    destinationCount: 188,
    mobilityScore: 141,
  },
];

describe("PassportIndexPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetPassportIndex.mockResolvedValue(indexFixture);
  });

  const makeParams = (locale: string) => ({
    params: Promise.resolve({ locale }),
  });

  it.each(languages)(
    "lists passport hubs with this locale's own copy for %s",
    async locale => {
      const Page = await PassportIndexPage(makeParams(locale));
      const { container } = render(Page);

      const dict = loadNamespace(locale, "destination-page");
      const nav = loadNamespace(locale, "navigation");

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        dict.passportIndexPage.hero.heading
      );
      expect(container.textContent).toContain(
        dict.passportIndexPage.hero.subheading
      );
      expect(container.textContent).toContain(
        dict.passportIndexPage.list.title
      );

      const cards = screen.getAllByTestId("passport-index-card");
      expect(cards).toHaveLength(2);
      expect(cards[0]).toHaveAttribute("href", `/${locale}/passport/DE`);
      expect(cards[1]).toHaveAttribute("href", `/${locale}/passport/US`);

      // The hub index is reachable from the destination catalog, and the
      // cards render flags as images rather than emoji letter pairs.
      const destinationsLink = container.querySelector(
        `a[href="/${locale}/d"]`
      );
      expect(destinationsLink).toHaveTextContent(nav.breadcrumb.destinations);
      expect(cards[0].querySelector("img")?.getAttribute("src")).toContain(
        "flagcdn.com/w80/de.png"
      );
    }
  );

  it("asks for a per-request render so the build cannot bake an empty index", async () => {
    const { requireDatabaseBackedRender } = require("@/lib/database-render");
    requireDatabaseBackedRender.mockClear();

    await PassportIndexPage(makeParams("en"));

    expect(requireDatabaseBackedRender).toHaveBeenCalledTimes(1);
  });

  it("renders an empty state when no passport has data", async () => {
    mockGetPassportIndex.mockResolvedValue([]);

    const Page = await PassportIndexPage(makeParams("en"));
    render(Page);

    expect(screen.getByTestId("passport-index-empty")).toBeInTheDocument();
  });

  it("keeps the index title inside the SERP limit in every locale", async () => {
    for (const locale of languages) {
      const metadata = await generateMetadata(makeParams(locale));
      const absolute = (metadata.title as { absolute: string }).absolute;

      expect(absolute.length).toBeLessThanOrEqual(65);
      expect(absolute).not.toContain("...");
      expect(metadata.alternates?.canonical).toBe(
        `https://gettravelvisa.com/${locale}/passport`
      );
    }
  });

  it("emits BreadcrumbList and CollectionPage JSON-LD", async () => {
    const Page = await PassportIndexPage(makeParams("en"));
    const { container } = render(Page);

    const script = container.querySelector(
      'script[type="application/ld+json"]'
    );
    const payload = JSON.parse(script?.textContent ?? "{}");
    const types = payload["@graph"].map(
      (node: { "@type": string }) => node["@type"]
    );

    expect(types).toContain("BreadcrumbList");
    expect(types).toContain("CollectionPage");
  });
});

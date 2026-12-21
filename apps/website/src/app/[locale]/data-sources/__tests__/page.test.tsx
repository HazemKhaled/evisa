/**
 * @jest-environment node
 */
import { default as DataSourcesPage, generateMetadata } from "../page";

jest.mock("@/app/i18n", () => ({
  getTranslation: jest.fn(async () => ({
    t: (key: string) => key,
  })),
}));

jest.mock("@/lib/json-ld", () => ({
  generateBreadcrumbData: (items: unknown) => items,
  generateBreadcrumbListJsonLd: () => ({}),
  generateWebPageJsonLd: () => ({}),
}));

jest.mock("@/lib/consts", () => ({
  env: { baseUrl: "https://example.com" },
}));

jest.mock("@/lib/seo-metadata", () => ({
  defaultOpenGraphImages: () => [],
}));

jest.mock("@/lib/utils", () => ({
  generateAlternatesMetadata: () => ({
    canonical: "https://example.com/en/data-sources",
  }),
}));

jest.mock("@/components/json-ld", () => ({
  JsonLd: () => null,
}));

jest.mock("@/components/ui/page-breadcrumb", () => ({
  PageBreadcrumb: () => null,
}));

describe("data sources page", () => {
  it("carries the title and description in metadata", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en" }),
    });

    expect(metadata.title).toBe("dataSources.title");
    expect(metadata.description).toBe("dataSources.subtitle");
    expect(metadata.alternates?.canonical).toBe(
      "https://example.com/en/data-sources"
    );
  });

  it("renders every source and the licence", async () => {
    const element = await DataSourcesPage({
      params: Promise.resolve({ locale: "en" }),
    });
    const html = JSON.stringify(element);

    expect(html).toContain("https://travelnow.info/open-data/");
    expect(html).toContain("https://riedel-david.github.io/Visa-requirements/");
    expect(html).toContain(
      "https://github.com/ilyankou/passport-index-dataset"
    );
    expect(html).toContain("https://creativecommons.org/licenses/by-sa/4.0/");
    expect(html).toContain("dataSources.licenceBody");
    expect(html).toContain("dataSources.governmentHeading");
    expect(html).toContain("dataSources.governmentBody");
  });
});

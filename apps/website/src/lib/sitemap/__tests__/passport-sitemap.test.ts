import { languages } from "@/app/i18n/settings";

import { buildPassportSitemapEntries } from "../build-passport-sitemap";
import { sitemapEntriesToXml } from "../xml";

const mockPassports = ["AE", "GB", "US"];

jest.mock("@/lib/services/visa-service", () => ({
  getPassportCodesWithEligibility: jest.fn(async () => mockPassports),
}));

jest.mock("@/lib/consts", () => ({
  env: { baseUrl: "https://gettravelvisa.com" },
}));

jest.mock("@/app/i18n/settings", () => ({
  languages: ["en", "es", "ar"],
  fallbackLng: "en",
  cookieName: "i18next",
}));

describe("buildPassportSitemapEntries", () => {
  it("emits one hub URL per high-priority passport with hreflang alternates", async () => {
    const entries = await buildPassportSitemapEntries("en");

    expect(entries).toHaveLength(mockPassports.length);

    const first = entries[0];
    expect(first.loc).toBe(
      `https://gettravelvisa.com/en/passport/${mockPassports[0]}`
    );
    expect(first.priority).toBe(0.8);
    expect(first.changeFrequency).toBe("weekly");

    // Alternates cover every locale (sitemap convention: language set only,
    // x-default lives in the page metadata, matching the destination sitemap)
    for (const lang of languages) {
      expect(first.alternates?.[lang]).toBe(
        `https://gettravelvisa.com/${lang}/passport/${mockPassports[0]}`
      );
    }
  });

  it("builds per-locale loc values that stay uppercase", async () => {
    const entries = await buildPassportSitemapEntries("ar");

    for (const [index, entry] of entries.entries()) {
      expect(entry.loc).toBe(
        `https://gettravelvisa.com/ar/passport/${mockPassports[index]}`
      );
    }
  });

  it("serializes to XML containing the hub URLs", async () => {
    const entries = await buildPassportSitemapEntries("en");
    const xml = sitemapEntriesToXml(entries);

    expect(xml).toContain(
      `<loc>https://gettravelvisa.com/en/passport/${mockPassports[0]}</loc>`
    );
    expect(xml).toContain(
      `hreflang="en" href="https://gettravelvisa.com/en/passport/${mockPassports[0]}"`
    );
  });
});

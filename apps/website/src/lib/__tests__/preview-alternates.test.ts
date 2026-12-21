import { buildAlternatesMetadata } from "@/lib/utils";

const BASE = "https://gettravelvisa.com";

describe("buildAlternatesMetadata", () => {
  it("emits the production canonical and hreflang set when not previewing", () => {
    const result = buildAlternatesMetadata(
      BASE,
      "about",
      "de",
      undefined,
      false
    );

    expect(result.canonical).toBe(`${BASE}/de/about`);
    expect(result.languages?.de).toBe(`${BASE}/de/about`);
    // x-default points at the default locale, not at the locale being read:
    // generateLanguageAlternates picks "en" whenever English is in the set, so
    // a German page still advertises the English URL as its fallback. This is
    // the convention the existing language-alternates tests assert, and it is
    // not a bug to "fix" here.
    expect(result.languages?.en).toBe(`${BASE}/en/about`);
    expect(result.languages?.["x-default"]).toBe(`${BASE}/en/about`);
  });

  it("emits no canonical and no hreflang on a preview deployment", () => {
    const result = buildAlternatesMetadata(
      BASE,
      "about",
      "de",
      undefined,
      true
    );

    expect(result.canonical).toBeUndefined();
    expect(result.languages).toBeUndefined();
    expect(Object.keys(result)).toEqual([]);
  });
});

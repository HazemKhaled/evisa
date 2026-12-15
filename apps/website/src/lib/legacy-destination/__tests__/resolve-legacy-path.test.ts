/**
 * @jest-environment node
 */
import { languages } from "@/app/i18n/settings";

import { resolveLegacyDestinationPath } from "../resolve-legacy-path";

const opts = { fallbackLocale: "en", locales: languages };

describe("resolveLegacyDestinationPath", () => {
  it.each([
    ["japan", "JP"],
    ["south-korea", "KR"],
    ["saudi-arabia", "SA"],
    ["united-arab-emirates", "AE"],
    ["uae", "AE"],
    ["united-states", "US"],
    ["united-kingdom", "GB"],
    ["egypt", "EG"],
    ["pakistan", "PK"],
  ] as const)("maps slug /d/%s → /en/d/%s", (slug, iso2) => {
    expect(resolveLegacyDestinationPath(`/d/${slug}`, opts)).toEqual({
      pathname: `/en/d/${iso2}`,
    });
    expect(resolveLegacyDestinationPath(`/en/d/${slug}`, opts)).toEqual({
      pathname: `/en/d/${iso2}`,
    });
  });

  it("preserves trailing destination paths on slug redirects", () => {
    expect(resolveLegacyDestinationPath("/en/d/japan/v/tourist", opts)).toEqual(
      { pathname: "/en/d/JP/v/tourist" }
    );
    expect(resolveLegacyDestinationPath("/d/japan/blog", opts)).toEqual({
      pathname: "/en/d/JP/blog",
    });
  });

  it("maps alpha-3 codes case-insensitively", () => {
    expect(resolveLegacyDestinationPath("/en/d/SAU", opts)).toEqual({
      pathname: "/en/d/SA",
    });
    expect(resolveLegacyDestinationPath("/en/d/JPN", opts)).toEqual({
      pathname: "/en/d/JP",
    });
    expect(resolveLegacyDestinationPath("/en/d/jpn", opts)).toEqual({
      pathname: "/en/d/JP",
    });
    expect(resolveLegacyDestinationPath("/en/d/ARE/v/tourist", opts)).toEqual({
      pathname: "/en/d/AE/v/tourist",
    });
  });

  it("rewrites retired /d/{x}/a/{slug} article paths to /blog/{slug}", () => {
    expect(
      resolveLegacyDestinationPath(
        "/d/japan/a/japan-visa-for-indians-guide",
        opts
      )
    ).toEqual({ pathname: "/en/blog/japan-visa-for-indians-guide" });
    expect(
      resolveLegacyDestinationPath(
        "/es/d/egypt/a/egyptian-passport-global-visa-guide",
        opts
      )
    ).toEqual({ pathname: "/es/blog/egyptian-passport-global-visa-guide" });
  });

  it("redirects schengen-area and EU to the schengen blog article", () => {
    expect(resolveLegacyDestinationPath("/d/schengen-area", opts)).toEqual({
      pathname: "/en/blog/schengen-visa-requirements",
    });
    expect(resolveLegacyDestinationPath("/en/d/EU", opts)).toEqual({
      pathname: "/en/blog/schengen-visa-requirements",
    });
  });

  it("does not redirect already-correct ISO2 destinations", () => {
    expect(resolveLegacyDestinationPath("/en/d/SA", opts)).toBeNull();
    expect(resolveLegacyDestinationPath("/en/d/SA/v/tourist", opts)).toBeNull();
    expect(resolveLegacyDestinationPath("/en/d/JP", opts)).toBeNull();
  });

  it("returns null for unknown slugs/codes so callers can 404", () => {
    expect(
      resolveLegacyDestinationPath("/en/d/not-a-country", opts)
    ).toBeNull();
    expect(resolveLegacyDestinationPath("/en/d/XXX", opts)).toBeNull();
  });

  it("uses the request locale when the path has no locale prefix", () => {
    expect(
      resolveLegacyDestinationPath("/d/japan", {
        fallbackLocale: "ar",
        locales: languages,
      })
    ).toEqual({ pathname: "/ar/d/JP" });
  });
});

import fs from "fs";
import path from "path";

import { languages } from "@/app/i18n/settings";
import {
  buildRegionLabels,
  CONTINENT_VALUES,
  GEOGRAPHIC_REGION_VALUES,
  localizeRegion,
  REGION_VALUES,
  regionLabelKey,
} from "@/lib/i18n/region-labels";

// Resolve from this file, not from process.cwd(): the repo-root jest run
// (test:ci) starts at the repository root, where "public/locales" does not exist.
const localesDir = path.resolve(__dirname, "../../../../public/locales");

function readCommon(locale: string): Record<string, unknown> {
  const file = path.join(localesDir, locale, "common.json");
  return JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
}

function regionsOf(locale: string): Record<string, string> {
  const common = readCommon(locale);
  return (common.regions ?? {}) as Record<string, string>;
}

describe("region labels", () => {
  it("normalizes stored values to locale keys", () => {
    expect(regionLabelKey("South-Eastern Asia")).toBe("south-eastern-asia");
    expect(regionLabelKey("Western Asia")).toBe("western-asia");
    expect(regionLabelKey("Australia and New Zealand")).toBe(
      "australia-and-new-zealand"
    );
    expect(regionLabelKey("Northern America")).toBe("northern-america");
  });

  it("covers every continent the database can store", () => {
    expect(CONTINENT_VALUES).toHaveLength(6);
    expect(REGION_VALUES.length).toBeGreaterThan(20);
  });

  // The guard: a region added to the database, or a locale file that loses a
  // label, fails here instead of shipping an English region name on a
  // translated page.
  it.each(languages)(
    "has a label for every continent and region in %s",
    locale => {
      const regions = regionsOf(locale);
      const missing = GEOGRAPHIC_REGION_VALUES.filter(
        value => !regions[regionLabelKey(value)]?.trim()
      );

      expect(missing).toEqual([]);
    }
  );

  // Arabic copy comes from the project's translator; the other locales still
  // carry the English source strings until that batch lands, so only `ar` is
  // held to the native-script rule here.
  it.each(["ar"])("does not fall back to English in %s", locale => {
    const regions = regionsOf(locale);
    const script = /[\u0600-\u06FF]/;

    for (const value of GEOGRAPHIC_REGION_VALUES) {
      expect(regions[regionLabelKey(value)]).toMatch(script);
    }
  });

  it("resolves a stored value through the translator", () => {
    const labels = buildRegionLabels(
      (key, options) => {
        if (key === "regions.western-asia") return "غرب آسيا";
        return (options?.defaultValue as string) ?? key;
      },
      ["Western Asia", "Nowhere Land"]
    );

    expect(labels["Western Asia"]).toBe("غرب آسيا");
    // An unknown value renders as stored rather than blank.
    expect(labels["Nowhere Land"]).toBe("Nowhere Land");
  });

  it("returns null for an empty region", () => {
    expect(localizeRegion(() => "x", null)).toBeNull();
    expect(localizeRegion(() => "x", "")).toBeNull();
  });
});

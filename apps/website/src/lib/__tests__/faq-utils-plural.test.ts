import fs from "node:fs";
import path from "node:path";

import i18next, { type InitOptions } from "i18next";

import { generateFAQItems } from "../faq-utils";

/**
 * The FAQ answers are plural templates, and only `_one` exists next to the base
 * key. That looked like a gap: a guard that demanded every CLDR category would
 * call German's missing `answer_other` a bug. It is not one, because i18next
 * falls back to the base key when the plural form for a count is absent, and
 * the base key carries the plural wording.
 *
 * This file pins the behaviour against the real bundles rather than a stub: a
 * visa with a 90-day stay must produce an FAQ entry in German and in Arabic,
 * not an empty list. It fails if a future edit deletes a base key and leaves
 * only plural forms behind.
 */
const LOCALES_ROOT = path.resolve(__dirname, "../../../public/locales");

function translatorFor(locale: string) {
  const resources = JSON.parse(
    fs.readFileSync(
      path.join(LOCALES_ROOT, locale, "destination-page.json"),
      "utf8"
    )
  );
  const instance = i18next.createInstance();
  return instance
    .init({
      lng: locale,
      fallbackLng: "en",
      defaultNS: "destination-page",
      resources: { [locale]: { "destination-page": resources } },
      initImmediate: false,
    } as InitOptions)
    .then(() => instance.getFixedT(locale, "destination-page"));
}

const visa = {
  type: "tourist",
  duration: null,
  maxStay: 90,
  processingTime: 3,
  fee: 35,
  currency: "USD",
  requirements: ["Valid passport"],
  documents: null,
};

describe.each(["de", "ar"])("FAQ entries in %s", locale => {
  it.each([1, 2, 90])(
    "renders an entry when the day count is %i",
    async count => {
      const t = await translatorFor(locale);
      const items = generateFAQItems(
        t,
        [{ ...visa, maxStay: count, processingTime: count }],
        locale === "ar" ? "تركيا" : "Türkei"
      );

      const answers = items.map(item => item.answer);
      // Four entries: fee, processing time, max stay, requirements. The day
      // counts are the two that used to be doubted.
      expect(answers.length).toBeGreaterThanOrEqual(3);
      // A missing template would publish the key itself; nothing may leak.
      expect(answers.join(" ")).not.toContain("faq.field.");
      // Arabic spells out one and two in words rather than numerals, so the
      // number is only asserted where the language states it.
      if (!(locale === "ar" && count < 3)) {
        expect(answers.join(" ")).toContain(String(count));
      }
    }
  );
});

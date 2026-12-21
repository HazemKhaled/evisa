import fs from "node:fs";
import path from "node:path";

const LOCALES_ROOT = path.resolve(__dirname, "../../../../public/locales");
const LOCALES = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"] as const;
const SRC_ROOT = path.resolve(__dirname, "../../..");

const REQUIRED_KEYS: Record<string, string[]> = {
  navigation: [
    "header.home",
    "header.destinations",
    "header.passports",
    "footer.passports",
    "breadcrumb.passports",
  ],
  blog: ["meta.post_not_found", "meta.post_not_found_description"],
  "destination-page": [
    "documents.passport_copy",
    "documents.photos",
    "documents.flight_booking",
    "documents.hotel_reservation",
    "documents.invitation_letter",
    "documents.company_registration",
    "documents.bank_statement",
    "documents.insurance",
    "visaCard.visaType",
    "visaTypes.tourist",
    "visaTypes.business",
    "visaTypes.student",
    "visaTypes.work",
    "visaTypes.transit",
    "visaTypes.residence",
    "visaTypes.medical",
    "visaTypes.other",
    // HAZ-31: passport hub + status label keys used by /p/[passport]
    "meta.visaFreeStatus",
    "meta.visaOnArrivalStatus",
    "meta.etaStatus",
    "meta.visaRequiredStatus",
    "meta.notAllowedStatus",
    "meta.unknownStatus",
    "passportHubPage.meta.title",
    "passportHubPage.meta.description",
    "passportHubPage.meta.notFound",
    "passportHubPage.hero.heading",
    "passportHubPage.hero.subheading",
    "passportHubPage.hero.mobilityScoreLabel",
    "passportHubPage.tabs.all",
    "passportHubPage.tabs.visaFree",
    "passportHubPage.tabs.onArrival",
    "passportHubPage.tabs.eta",
    "passportHubPage.tabs.required",
    "passportHubPage.tabs.notAllowed",
    "passportHubPage.list.title",
    "passportHubPage.card.viewDetails",
    "passportHubPage.regions.label",
    "passportHubPage.regions.all",
    "passportHubPage.regions.africa",
    "passportHubPage.regions.asia",
    "passportHubPage.regions.europe",
    "passportHubPage.regions.north_america",
    "passportHubPage.regions.south_america",
    "passportHubPage.regions.oceania",
    "passportHubPage.regions.antarctica",
    "passportHubPage.list.empty",
    "passportHubPage.list.resultsTemplate",
    "passportHubPage.card.maxStayLabel",
    "passportHubPage.card.daysTemplate",
    "passportHubPage.faq.title",
    "passportHubPage.faq.mobilityQuestion",
    "passportHubPage.faq.mobilityAnswer",
    "passportHubPage.faq.visaFreeQuestion",
    "passportHubPage.faq.visaFreeAnswer",
    "passportHubPage.faq.updatesQuestion",
    "passportHubPage.faq.updatesAnswer",
    // HAZ-31 follow-up: passport index, hub cross-link and nav entry
    "passportIndexPage.meta.title",
    "passportIndexPage.meta.description",
    "passportIndexPage.hero.heading",
    "passportIndexPage.hero.subheading",
    "passportIndexPage.hero.imageAlt",
    "passportIndexPage.list.title",
    "passportIndexPage.card.mobilityLabel",
    "passportIndexPage.card.destinationsTemplate",
    "passportIndexPage.card.viewHub",
    "passportIndexPage.empty",
    "passportHubLink.title",
    "passportHubLink.description",
    "passportHubLink.cta",
    "passportDestinationPage.allDestinationsForPassport",
  ],
};

/** Source files whose hard-coded translation keys must resolve. */
const SCANNED_FILES: { file: string; namespace: string }[] = [
  {
    file: "app/[locale]/page.tsx",
    namespace: "navigation",
  },
  {
    file: "app/[locale]/d/[destination]/v/[visaType]/page.tsx",
    namespace: "navigation",
  },
  {
    file: "app/[locale]/blog/[slug]/page.tsx",
    namespace: "blog",
  },
];

function loadNamespace(locale: string, namespace: string): unknown {
  const filePath = path.join(LOCALES_ROOT, locale, `${namespace}.json`);
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function resolveKey(data: unknown, keyPath: string): unknown {
  return keyPath.split(".").reduce<unknown>((current, part) => {
    if (current && typeof current === "object" && part in current) {
      return (current as Record<string, unknown>)[part];
    }
    return undefined;
  }, data);
}

function extractQuotedKeys(source: string, prefixes: string[]): string[] {
  const keys = new Set<string>();
  for (const prefix of prefixes) {
    const pattern = new RegExp(
      `${prefix}\\(\\s*["'\`]([A-Za-z0-9_.]+)["'\`]`,
      "g"
    );
    for (const match of source.matchAll(pattern)) {
      const key = match[1];
      if (key) {
        keys.add(key);
      }
    }
  }
  return [...keys];
}

describe("locale key guard", () => {
  it.each(LOCALES)("contains required HAZ-69 keys for locale %s", locale => {
    const missing: string[] = [];

    for (const [namespace, keys] of Object.entries(REQUIRED_KEYS)) {
      const data = loadNamespace(locale, namespace);
      for (const key of keys) {
        const value = resolveKey(data, key);
        if (typeof value !== "string" || value.trim() === "") {
          missing.push(`${namespace}:${key}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it("resolves scanned t()/tNav() keys in touched source files for every locale", () => {
    const missing: string[] = [];

    for (const { file, namespace } of SCANNED_FILES) {
      const source = fs.readFileSync(path.join(SRC_ROOT, file), "utf8");
      const keys = extractQuotedKeys(source, [
        "t",
        "tNav",
        "tCommon",
        "tDestination",
        "tDocs",
        "tJsonLd",
        "tHero",
        "tFeatures",
      ]);

      // Only assert keys that belong to the namespace under test.
      // Nested calls like tDestination("visaDetailPage.title") stay in
      // destination-page; navigation scans only header.* keys.
      const relevant =
        namespace === "navigation"
          ? keys.filter(key => key.startsWith("header."))
          : namespace === "blog"
            ? keys.filter(key => key.startsWith("meta."))
            : keys;

      for (const locale of LOCALES) {
        const data = loadNamespace(locale, namespace);
        for (const key of relevant) {
          const value = resolveKey(data, key);
          if (typeof value !== "string" || value.trim() === "") {
            missing.push(`${locale}:${namespace}:${key} (${file})`);
          }
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it("fails when a required key is deliberately missing (sanity)", () => {
    const data = loadNamespace("en", "destination-page");
    expect(resolveKey(data, "documents.does_not_exist")).toBeUndefined();
  });
});

/**
 * Key parity across every namespace, not only the curated list above.
 *
 * A key that exists in `en` and nowhere else does not fail anything at runtime:
 * i18next falls back to English and the page ships an English string to a
 * visitor reading another language. That is the failure this catches.
 */
function leafKeys(data: unknown, prefix = ""): string[] {
  if (!data || typeof data !== "object") return [];
  const keys: string[] = [];
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const path_ = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") {
      keys.push(...leafKeys(value, path_));
    } else {
      keys.push(path_);
    }
  }
  return keys;
}

const NAMESPACES = fs
  .readdirSync(path.join(LOCALES_ROOT, "en"))
  .filter(file => file.endsWith(".json"))
  .map(file => file.replace(/\.json$/, ""))
  .sort();

/** The CLDR categories each locale's plural rules can select. */
const PLURAL_CATEGORIES: Record<string, string[]> = {
  en: ["one", "other"],
  de: ["one", "other"],
  es: ["one", "other"],
  fr: ["one", "other"],
  it: ["one", "other"],
  pt: ["one", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
  ru: ["one", "few", "many", "other"],
};

describe("locale key parity", () => {
  it.each(NAMESPACES)(
    "every %s key in en exists in every other locale",
    namespace => {
      const enKeys = leafKeys(loadNamespace("en", namespace));
      const missing: string[] = [];

      for (const locale of LOCALES) {
        if (locale === "en") continue;
        const localeKeys = new Set(leafKeys(loadNamespace(locale, namespace)));
        for (const key of enKeys) {
          if (!localeKeys.has(key)) {
            missing.push(`${locale}:${namespace}:${key}`);
          }
        }
      }

      expect(missing).toEqual([]);
    }
  );

  it.each(NAMESPACES)(
    "every plural base in %s carries the forms its locale needs",
    namespace => {
      const bases = new Set<string>();
      for (const locale of LOCALES) {
        for (const key of leafKeys(loadNamespace(locale, namespace))) {
          const match = key.match(/^(.*)_(zero|one|two|few|many|other)$/);
          if (match) bases.add(match[1]);
        }
      }

      /**
       * Pre-existing gaps this PR does not fix, each with what is missing.
       *
       * `faq.field.maxStay.answer` and `faq.field.processingTime.answer` carry
       * only a `_one` form in every locale, so `lib/faq-utils.ts` finds no
       * template for any count above one and silently drops the FAQ entry.
       * Adding the missing `_other` (and, for ar/ru, the rest of their
       * categories) means writing new sentences in eight languages, which is
       * content work, not a parity fix.
       *
       * `pages:contact.form.reason` carries only `_other`; its `_one` form is
       * missing in every locale.
       *
       * Follow-up: one task to write the missing forms, then delete this list.
       */
      const KNOWN_PLURAL_GAPS = new Set([
        "faq.field.maxStay.answer",
        "faq.field.processingTime.answer",
        "contact.form.reason",
      ]);

      const missing: string[] = [];
      for (const base of bases) {
        if (KNOWN_PLURAL_GAPS.has(base)) continue;
        for (const locale of LOCALES) {
          const keys = new Set(leafKeys(loadNamespace(locale, namespace)));
          for (const category of PLURAL_CATEGORIES[locale] ?? [
            "one",
            "other",
          ]) {
            if (!keys.has(`${base}_${category}`)) {
              missing.push(`${locale}:${namespace}:${base}_${category}`);
            }
          }
        }
      }

      expect(missing).toEqual([]);
    }
  );
});

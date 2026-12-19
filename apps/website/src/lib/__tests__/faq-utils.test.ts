import fs from "node:fs";
import path from "node:path";

import i18next from "i18next";

import { generateFAQItems } from "../faq-utils";

const LOCALES = ["en", "es", "ar", "pt", "ru", "de", "fr", "it"] as const;
const LOCALES_ROOT = path.resolve(__dirname, "../../../public/locales");

/** Spanish templates, mirroring `public/locales/es/destination-page.json`. */
const TEMPLATES: Record<string, string> = {
  "visaTypes.tourist": "turista",
  "visaTypes.business": "negocios",
  "visaTypes.work": "trabajo",
  "faq.field.fee.question":
    "¿Cuál es el precio de la visa {{visaType}} para {{destination}}?",
  "faq.field.fee.answer":
    "El precio de la visa {{visaType}} para {{destination}} es {{fee}} {{currency}}.",
  "faq.field.processingTime.question":
    "¿Cuánto tarda el trámite de la visa {{visaType}} para {{destination}}?",
  "faq.field.processingTime.answer":
    "El trámite de la visa {{visaType}} para {{destination}} tarda {{days}} días.",
  "faq.field.processingTime.answer_one":
    "El trámite de la visa {{visaType}} para {{destination}} tarda {{days}} día.",
  "faq.field.maxStay.question":
    "¿Cuál es la estancia máxima permitida con la visa {{visaType}} para {{destination}}?",
  "faq.field.maxStay.answer":
    "La estancia máxima permitida con la visa {{visaType}} para {{destination}} es de {{days}} días.",
  "faq.field.maxStay.answer_one":
    "La estancia máxima permitida con la visa {{visaType}} para {{destination}} es de {{days}} día.",
  "faq.field.requirements.question":
    "¿Cuáles son los requisitos de la visa {{visaType}} para {{destination}}?",
  "faq.field.requirements.answer": "{{requirements}}",
};

/**
 * Stand-in for the server translator of a locale: resolves the keys it knows,
 * appends the plural suffix i18next derives from `count`, and interpolates
 * `{{name}}` placeholders. An unknown key resolves to itself, the way i18next
 * does without `parseMissingKeyHandler`.
 */
function createTranslator(
  templates: Record<string, string> = TEMPLATES,
  locale = "es"
) {
  const rules = new Intl.PluralRules(locale);

  return jest.fn((key: string, options?: Record<string, unknown>) => {
    const localized =
      options && typeof options.count === "number"
        ? (templates[`${key}_${rules.select(options.count)}`] ?? templates[key])
        : templates[key];
    if (localized === undefined) return key;

    return localized.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
      options && options[name] !== undefined ? String(options[name]) : ""
    );
  });
}

const visaType = {
  type: "tourist",
  fee: 30,
  currency: "USD",
  processingTime: 5,
  maxStay: 30,
  requirements: ["Valid passport", "Return ticket"],
};

describe("generateFAQItems", () => {
  it("returns no entries without visa records", () => {
    const t = createTranslator();

    expect(generateFAQItems(t, [], "España")).toEqual([]);
    expect(generateFAQItems(t, null, "España")).toEqual([]);
    expect(generateFAQItems(t, undefined, "España")).toEqual([]);
    expect(t).not.toHaveBeenCalled();
  });

  it("phrases questions from the locale's faq.field templates", () => {
    const t = createTranslator();

    const items = generateFAQItems(t, [visaType], "España");

    expect(items.map(item => item.question)).toEqual([
      "¿Cuál es el precio de la visa turista para España?",
      "¿Cuánto tarda el trámite de la visa turista para España?",
      "¿Cuál es la estancia máxima permitida con la visa turista para España?",
      "¿Cuáles son los requisitos de la visa turista para España?",
    ]);
  });

  it("interpolates the localized visa-type name, never the stored slug", () => {
    const t = createTranslator();

    const items = generateFAQItems(t, [visaType], "España");

    expect(items.some(item => item.question.includes("tourist"))).toBe(false);
    expect(t).toHaveBeenCalledWith("visaTypes.tourist", {
      defaultValue: "Tourist",
    });
  });

  it("falls back to a readable label when the locale has no visa-type name", () => {
    const withoutLabel = { ...TEMPLATES };
    delete withoutLabel["visaTypes.tourist"];

    const items = generateFAQItems(
      createTranslator(withoutLabel),
      [visaType],
      "España"
    );

    expect(items[0].question).toBe(
      "¿Cuál es el precio de la visa Tourist para España?"
    );
  });

  it("asks the translator for every template it uses", () => {
    const t = createTranslator();

    generateFAQItems(t, [visaType], "España");

    expect(t.mock.calls.map(([key]) => key)).toEqual([
      "visaTypes.tourist",
      "faq.field.fee.question",
      "faq.field.fee.answer",
      "faq.field.processingTime.question",
      "faq.field.processingTime.answer",
      "faq.field.maxStay.question",
      "faq.field.maxStay.answer",
      "faq.field.requirements.question",
      "faq.field.requirements.answer",
    ]);
  });

  it("passes the record values to be interpolated", () => {
    const t = createTranslator();

    generateFAQItems(t, [visaType], "España");

    const params = Object.fromEntries(
      t.mock.calls.map(([key, options]) => [key, options])
    );
    expect(params["faq.field.fee.question"]).toEqual({
      visaType: "turista",
      visaTypeTitle: "Tourist visa",
      article: "a",
      destination: "España",
      interpolation: { escapeValue: false },
    });
    expect(params["faq.field.fee.answer"]).toEqual({
      visaType: "turista",
      visaTypeTitle: "Tourist visa",
      article: "a",
      destination: "España",
      fee: 30,
      currency: "USD",
      interpolation: { escapeValue: false },
    });
    expect(params["faq.field.processingTime.answer"]).toEqual({
      visaType: "turista",
      visaTypeTitle: "Tourist visa",
      article: "a",
      destination: "España",
      days: 5,
      count: 5,
      interpolation: { escapeValue: false },
    });
    expect(params["faq.field.maxStay.answer"]).toEqual({
      visaType: "turista",
      visaTypeTitle: "Tourist visa",
      article: "a",
      destination: "España",
      days: 30,
      count: 30,
      interpolation: { escapeValue: false },
    });
    expect(params["faq.field.requirements.answer"]).toEqual({
      visaType: "turista",
      visaTypeTitle: "Tourist visa",
      article: "a",
      destination: "España",
      requirements: "Valid passport; Return ticket",
      interpolation: { escapeValue: false },
    });
  });

  it("answers from the localized templates with the record values", () => {
    const t = createTranslator();

    const items = generateFAQItems(t, [visaType], "España");

    expect(items.map(item => item.answer)).toEqual([
      "El precio de la visa turista para España es 30 USD.",
      "El trámite de la visa turista para España tarda 5 días.",
      "La estancia máxima permitida con la visa turista para España es de 30 días.",
      "Valid passport; Return ticket",
    ]);
  });

  it("uses the singular day form when the value is one", () => {
    const t = createTranslator();

    const items = generateFAQItems(
      t,
      [{ ...visaType, processingTime: 1, maxStay: 1 }],
      "España"
    );

    expect(items.map(item => item.answer)).toEqual([
      "El precio de la visa turista para España es 30 USD.",
      "El trámite de la visa turista para España tarda 1 día.",
      "La estancia máxima permitida con la visa turista para España es de 1 día.",
      "Valid passport; Return ticket",
    ]);
  });

  it("skips entries whose templates the locale does not have", () => {
    const withoutFee = { ...TEMPLATES };
    delete withoutFee["faq.field.fee.question"];
    delete withoutFee["faq.field.fee.answer"];
    const warn = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);

    const items = generateFAQItems(
      createTranslator(withoutFee),
      [visaType],
      "España"
    );

    expect(items.map(item => item.question)).toEqual([
      "¿Cuánto tarda el trámite de la visa turista para España?",
      "¿Cuál es la estancia máxima permitida con la visa turista para España?",
      "¿Cuáles son los requisitos de la visa turista para España?",
    ]);
    expect(items.some(item => item.question.includes("faq.field"))).toBe(false);
    expect(warn).toHaveBeenCalledWith(
      "Missing faq.field.fee template for visa type tourist"
    );
    warn.mockRestore();
  });

  it("keeps one entry per distinct question", () => {
    const sharedQuestion = {
      ...TEMPLATES,
      "faq.field.fee.question": "¿Cuál es el precio para {{destination}}?",
    };
    const t = createTranslator(sharedQuestion);

    const items = generateFAQItems(
      t,
      [
        visaType,
        {
          ...visaType,
          type: "business",
          fee: 150,
          processingTime: 3,
          maxStay: 90,
        },
      ],
      "España"
    );

    const feeQuestions = items.filter(item =>
      item.question.startsWith("¿Cuál es el precio para")
    );
    expect(feeQuestions).toHaveLength(1);
    expect(feeQuestions[0].answer).toBe(
      "El precio de la visa turista para España es 30 USD."
    );
  });

  it("skips zero and null values", () => {
    const t = createTranslator();

    const items = generateFAQItems(
      t,
      [
        {
          type: "visa_free",
          fee: 0,
          currency: "USD",
          processingTime: 0,
          maxStay: 0,
          requirements: null,
        },
      ],
      "España"
    );

    expect(items).toEqual([]);
    expect(t).not.toHaveBeenCalled();
  });

  it("ignores requirements that carry no text", () => {
    const t = createTranslator();

    const items = generateFAQItems(
      t,
      [
        {
          ...visaType,
          fee: 0,
          processingTime: 0,
          maxStay: null,
          requirements: [" "],
        },
        {
          ...visaType,
          type: "work",
          fee: 0,
          processingTime: 0,
          maxStay: null,
          requirements: [" ", " Work permit ", ""],
        },
      ],
      "España"
    );

    expect(items).toHaveLength(1);
    expect(items[0].answer).toBe("Work permit");
  });
});

/**
 * Resolves the same templates through i18next against the shipped locale
 * files, the way the destination route does.
 */
async function translateForLocale(locale: string) {
  const instance = i18next.createInstance();
  await new Promise<void>(resolve =>
    instance.init(
      {
        resources: {
          [locale]: {
            "destination-page": JSON.parse(
              fs.readFileSync(
                path.join(LOCALES_ROOT, locale, "destination-page.json"),
                "utf8"
              )
            ),
          },
        },
        lng: locale,
        fallbackLng: "en",
        supportedLngs: [...LOCALES],
        defaultNS: "destination-page",
        ns: "destination-page",
        interpolation: { escapeValue: false },
      },
      () => resolve()
    )
  );

  return instance.getFixedT(locale, ["destination-page"]) as (
    key: string,
    options?: Record<string, unknown>
  ) => string;
}

describe("FAQ wording of the shipped locale files", () => {
  /** Day answers for one day and for five days, in both day fields. */
  async function dayAnswers(locale: string) {
    const t = await translateForLocale(locale);
    const records = { ...visaType, fee: 0, requirements: null };

    const singular = generateFAQItems(
      t,
      [{ ...records, processingTime: 1, maxStay: 1 }],
      "destination"
    );
    const plural = generateFAQItems(
      t,
      [{ ...records, processingTime: 5, maxStay: 5 }],
      "destination"
    );

    expect(singular).toHaveLength(plural.length);
    return singular.map((item, index) => ({
      singular: item.answer,
      plural: plural[index].answer,
    }));
  }

  it.each(LOCALES)(
    "phrases a one-day value differently from five days for locale %s",
    async locale => {
      for (const { singular, plural } of await dayAnswers(locale)) {
        expect(plural).toContain("5");
        // Same sentence, different number agreement
        expect(singular.replace(/\d+/g, "#")).not.toBe(
          plural.replace(/\d+/g, "#")
        );
      }
    }
  );

  it.each([
    // Russian agrees the day noun with the value: 1 день, 2 дня, 5 дней, 21 день
    ["ru", 1, "оформляется 1 день"],
    ["ru", 2, "оформляется 2 дня"],
    ["ru", 5, "оформляется 5 дней"],
    ["ru", 11, "оформляется 11 дней"],
    ["ru", 21, "оформляется 21 день"],
    ["ru", 101, "оформляется 101 день"],
    ["ru", 111, "оформляется 111 дней"],
    // Arabic distinguishes one, two, three to ten (أيام), and the rest (يوماً)
    ["ar", 1, "هي يوم واحد"],
    ["ar", 2, "هي يومان"],
    ["ar", 3, "هي 3 أيام"],
    ["ar", 11, "هي 11 يوماً"],
    ["ar", 21, "هي 21 يوماً"],
  ] as const)(
    "%s states a %s-day processing time as %s",
    async (locale, days, form) => {
      const t = await translateForLocale(locale);

      const items = generateFAQItems(
        t,
        [
          {
            ...visaType,
            fee: 0,
            maxStay: null,
            requirements: null,
            processingTime: days,
          },
        ],
        "destination"
      );

      expect(items).toHaveLength(1);
      expect(items[0].answer).toContain(form);
    }
  );

  it.each([
    // `до` takes the genitive: до 1 дня, до 2 дней, до 5 дней, до 21 дня
    ["ru", 1, "до 1 дня"],
    ["ru", 2, "до 2 дней"],
    ["ru", 5, "до 5 дней"],
    ["ru", 21, "до 21 дня"],
    ["ru", 111, "до 111 дней"],
    ["ar", 1, "هي يوم واحد"],
    ["ar", 5, "هي 5 أيام"],
    ["ar", 21, "هي 21 يوماً"],
  ] as const)(
    "%s states a %s-day maximum stay as %s",
    async (locale, days, form) => {
      const t = await translateForLocale(locale);

      const items = generateFAQItems(
        t,
        [
          {
            ...visaType,
            fee: 0,
            processingTime: 0,
            requirements: null,
            maxStay: days,
          },
        ],
        "destination"
      );

      expect(items).toHaveLength(1);
      expect(items[0].answer).toContain(form);
    }
  );
});

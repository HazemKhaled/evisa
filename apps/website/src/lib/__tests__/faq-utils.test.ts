import { generateFAQItems } from "../faq-utils";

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
  "faq.field.maxStay.question":
    "¿Cuál es la estancia máxima permitida con la visa {{visaType}} para {{destination}}?",
  "faq.field.maxStay.answer":
    "La estancia máxima permitida con la visa {{visaType}} para {{destination}} es de {{days}} días.",
  "faq.field.requirements.question":
    "¿Cuáles son los requisitos de la visa {{visaType}} para {{destination}}?",
  "faq.field.requirements.answer": "{{requirements}}",
};

/**
 * Stand-in for the server translator of a locale: resolves the keys it knows
 * and interpolates `{{name}}` placeholders. An unknown key resolves to itself,
 * the way i18next does without `parseMissingKeyHandler`.
 */
function createTranslator(templates: Record<string, string> = TEMPLATES) {
  return jest.fn((key: string, options?: Record<string, unknown>) => {
    const template = templates[key];
    if (template === undefined) return key;

    return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) =>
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
      destination: "España",
      interpolation: { escapeValue: false },
    });
    expect(params["faq.field.fee.answer"]).toEqual({
      visaType: "turista",
      destination: "España",
      fee: 30,
      currency: "USD",
      interpolation: { escapeValue: false },
    });
    expect(params["faq.field.processingTime.answer"]).toEqual({
      visaType: "turista",
      destination: "España",
      days: 5,
      interpolation: { escapeValue: false },
    });
    expect(params["faq.field.maxStay.answer"]).toEqual({
      visaType: "turista",
      destination: "España",
      days: 30,
      interpolation: { escapeValue: false },
    });
    expect(params["faq.field.requirements.answer"]).toEqual({
      visaType: "turista",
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

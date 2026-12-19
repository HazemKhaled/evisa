import { humanizeKey, translateWithFallback } from "@/lib/utils/humanize-key";
import {
  formatVisaTypeTitle,
  visaTypeArticle,
} from "@/lib/utils/visa-type-utils";

export interface VisaTypeFaqSource {
  type: string;
  fee: number | null;
  currency: string;
  processingTime: number | null;
  maxStay?: number | null;
  requirements?: string[] | null;
}

export interface FAQItem {
  question: string;
  answer: string;
}

/** Server translator for the destination namespace, as returned by `getTranslation`. */
export type FaqTranslator = (
  key: string,
  options?: Record<string, unknown>
) => string;

type FaqField = "fee" | "processingTime" | "maxStay" | "requirements";
type TemplatePart = "question" | "answer";

/**
 * Translates one `faq.field.<field>.<part>` template for the current locale.
 *
 * Day answers pass `count` so i18next selects the locale's plural form
 * (`answer_one`, `answer_few`, `answer_many`, …) instead of always publishing
 * the plural wording next to a value of one.
 *
 * i18next answers a missing key with the key itself, which would otherwise be
 * published as structured data, so that result counts as absent and the entry
 * is skipped. Value escaping is off because the text is serialized as JSON-LD
 * rather than rendered as HTML.
 */
function translateTemplate(
  t: FaqTranslator,
  field: FaqField,
  part: TemplatePart,
  values: Record<string, unknown>
): string | null {
  const key = `faq.field.${field}.${part}`;
  const template = t(key, { ...values, interpolation: { escapeValue: false } });

  return template === key ? null : template;
}

/**
 * Generates localized FAQ entries from real visa record fields.
 *
 * Wording comes from the locale's `faq.field.*` templates; only record values
 * (`visaType`, `destination`, `fee`, `currency`, `days`, `requirements`) are
 * interpolated. Questions are deduplicated so records that resolve to the same
 * text produce one entry.
 */
export function generateFAQItems(
  t: FaqTranslator,
  visaTypes: VisaTypeFaqSource[] | undefined | null,
  destination: string
): FAQItem[] {
  if (!visaTypes || visaTypes.length === 0) return [];

  const faqItems: FAQItem[] = [];
  const seenQuestions = new Set<string>();
  const labelCache = new Map<string, string>();

  /**
   * Localized name of a stored visa-type slug, matching the label the visa
   * cards render. Never interpolate the raw slug: it would put English text
   * inside templates written for another language.
   */
  const visaTypeLabel = (slug: string) => {
    const cached = labelCache.get(slug);
    if (cached !== undefined) return cached;
    const label = translateWithFallback(
      t,
      `visaTypes.${slug}`,
      humanizeKey(slug)
    );
    labelCache.set(slug, label);
    return label;
  };

  const addEntry = (
    field: FaqField,
    visa: VisaTypeFaqSource,
    answerValues: Record<string, unknown>
  ) => {
    // `visaType` stays the bare label so the other locales' templates, which
    // put the word "visa" before the label, keep working. English templates
    // take the full title plus its article instead, so "evisa" reads "an
    // Evisa" rather than "a Evisa visa".
    const title = formatVisaTypeTitle(visa.type);
    const subject = {
      visaType: visaTypeLabel(visa.type),
      visaTypeTitle: title,
      article: visaTypeArticle(title),
      destination,
    };
    const question = translateTemplate(t, field, "question", subject);
    const answer = translateTemplate(t, field, "answer", {
      ...subject,
      ...answerValues,
    });
    if (question === null || answer === null) {
      console.warn(
        `Missing faq.field.${field} template for visa type ${visa.type}`
      );
      return;
    }
    if (seenQuestions.has(question)) return;

    seenQuestions.add(question);
    faqItems.push({ question, answer });
  };

  for (const visa of visaTypes) {
    if (visa.fee !== null && visa.fee > 0) {
      addEntry("fee", visa, { fee: visa.fee, currency: visa.currency });
    }

    if (visa.processingTime !== null && visa.processingTime > 0) {
      // `count` is what makes i18next pick the locale's plural day form
      addEntry("processingTime", visa, {
        days: visa.processingTime,
        count: visa.processingTime,
      });
    }

    if (
      visa.maxStay !== null &&
      visa.maxStay !== undefined &&
      visa.maxStay > 0
    ) {
      addEntry("maxStay", visa, {
        days: visa.maxStay,
        count: visa.maxStay,
      });
    }

    // Blank entries carry no information an answer could state
    const trimmedRequirements = visa.requirements
      ?.map(requirement => requirement.trim())
      .filter(requirement => requirement.length > 0);
    if (trimmedRequirements && trimmedRequirements.length > 0) {
      addEntry("requirements", visa, {
        requirements: trimmedRequirements.join("; "),
      });
    }
  }

  return faqItems;
}

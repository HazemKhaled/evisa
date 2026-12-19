import { humanizeKey, translateWithFallback } from "@/lib/utils/humanize-key";

export type Translate = (
  key: string,
  options?: Record<string, unknown>
) => string;

/**
 * Display label for a stored visa type ("tourist" -> "سياحية").
 *
 * `visa_types_i18n.name` is only populated for English, so the database name
 * prints "Tourist" on every translated page. The locale files already carry the
 * label under `visaTypes.<type>`; this resolves that first and only falls back
 * to a readable form of the stored value for a type the files do not know.
 *
 * `t` must be bound to the `destination-page` namespace.
 */
export function visaTypeLabel(t: Translate, type: string): string {
  return translateWithFallback(t, `visaTypes.${type}`, humanizeKey(type));
}

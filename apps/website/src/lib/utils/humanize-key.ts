/**
 * Turns a snake_case / kebab-case / spaced slug into a readable label.
 * Used as a last-resort display fallback when an i18n key is missing.
 */
export function humanizeKey(key: string): string {
  return key
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, char => char.toUpperCase());
}

/**
 * Title case is for a short label, never for a sentence.
 *
 * A requirement that arrives as prose ("A Schengen visa does not allow entry to
 * New Caledonia. You need a French overseas visa.") used to be humanized like a
 * key, which title-cased every word and made a fact read like a headline. A
 * string with a full stop and a space in it, or longer than 60 characters, is
 * prose: it is rendered exactly as written. Arabic has no case, so nothing is
 * touched there either.
 */
export function labelOrSentence(value: string): string {
  const trimmed = value.trim();
  const looksLikeProse =
    trimmed.includes(". ") ||
    trimmed.length > 60 ||
    /[\u0600-\u06FF]/.test(trimmed);
  return looksLikeProse ? trimmed : humanizeKey(trimmed);
}

/**
 * Resolves an i18n label, falling back to a humanized key when the
 * translation is missing (i18next returns the key path unchanged).
 */
export function translateWithFallback(
  t: (key: string, options?: Record<string, unknown>) => string,
  key: string,
  fallback: string = humanizeKey(key)
): string {
  const value = t(key, { defaultValue: fallback });
  return !value || value === key ? fallback : value;
}

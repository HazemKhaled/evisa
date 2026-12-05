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

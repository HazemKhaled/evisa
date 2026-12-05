/**
 * Prefer a localized DB name; when it is missing or only the ISO code,
 * fall back to Intl region display names for the request locale.
 */
export function resolveDestinationDisplayName(
  code: string,
  localizedName: string | null | undefined,
  locale: string
): string {
  const trimmed = localizedName?.trim();
  if (trimmed && trimmed.toUpperCase() !== code.toUpperCase()) {
    return trimmed;
  }

  try {
    const display = new Intl.DisplayNames([locale], { type: "region" }).of(
      code.toUpperCase()
    );
    if (display) {
      return display;
    }
  } catch {
    // Unsupported locale/code — fall through.
  }

  return trimmed || code;
}

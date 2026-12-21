import { languages } from "@/app/i18n/settings";
import { isPreview } from "@/lib/consts";

/**
 * Re-export cn from @repo/utils for backwards compatibility
 */
export { cn } from "@repo/utils";

/**
 * Format currency value for display
 */
export function formatCurrency(
  amount: number,
  currency = "USD",
  locale = "en-US"
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  }).format(amount);
}

/**
 * Format date for display with internationalization support
 */
export function formatDate(
  date: Date | string,
  locale = "en-US",
  options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "long",
    day: "numeric",
  }
): string {
  const dateObj = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat(locale, options).format(dateObj);
}

/**
 * Truncate text to specified length with ellipsis
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength).replace(/\s+\S*$/, "") + "...";
}

/**
 * Generate initials from a name
 */
export function getInitials(name: string): string {
  return name
    .split(" ")
    .map(word => word.charAt(0))
    .join("")
    .toUpperCase()
    .substring(0, 2);
}

/**
 * Determine text direction for RTL languages
 */
export function getTextDirection(locale: string): "ltr" | "rtl" {
  const rtlLanguages = ["ar", "he", "fa", "ur"];
  const language = locale.split("-")[0];
  return rtlLanguages.includes(language) ? "rtl" : "ltr";
}

/**
 * Check if a locale is RTL
 */
export function isRTL(locale: string): boolean {
  return getTextDirection(locale) === "rtl";
}

/**
 * Get the language code from locale
 */
export function getLanguageFromLocale(locale: string): string {
  return locale.split("-")[0];
}

/**
 * Sleep utility for async operations
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Debounce function for performance optimization
 */
export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: NodeJS.Timeout;
  return function (...args: Parameters<T>) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

/**
 * Check if a string is a valid email
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Generate a random ID with guaranteed length
 * Uses a more reliable approach than Math.random().toString(36)
 */
export function generateId(length = 8): string {
  if (length <= 0) return "";

  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";

  // Generate exactly the requested length
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }

  return result;
}

/**
 * Safe JSON parse that returns null on error
 */
export function safeJsonParse<T = unknown>(json: string): T | null {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/**
 * Generate canonical URL for SEO purposes
 * Standardizes URLs to use https://gettravelvisa.com (no www)
 */
export function generateCanonicalUrl(
  baseUrl: string,
  path = "",
  locale?: string
): string {
  // Ensure baseUrl doesn't have trailing slash and uses the standard domain
  const standardBaseUrl = baseUrl
    .replace(/\/$/, "")
    .replace(/^https?:\/\/www\./, "https://")
    .replace(/^https?:\/\//, "https://");

  // Ensure path starts with slash if not empty
  const normalizedPath = path && !path.startsWith("/") ? `/${path}` : path;

  // Build the canonical URL
  if (locale) {
    return `${standardBaseUrl}/${locale}${normalizedPath}`;
  }

  return `${standardBaseUrl}${normalizedPath}`;
}

/**
 * Generate language alternates for international SEO.
 * When `availableLocales` is provided, emits hreflang only for those locales
 * (intersected with supported languages). x-default prefers `en` when present,
 * otherwise the first available locale; omitted when the list is empty.
 */
export function generateLanguageAlternates(
  baseUrl: string,
  path = "",
  availableLocales?: readonly string[]
): Record<string, string> {
  const standardBaseUrl = baseUrl
    .replace(/\/$/, "")
    .replace(/^https?:\/\/www\./, "https://")
    .replace(/^https?:\/\//, "https://");

  const normalizedPath = path && !path.startsWith("/") ? `/${path}` : path;

  const localesToEmit =
    availableLocales === undefined
      ? languages
      : languages.filter(lang => availableLocales.includes(lang));

  const alternates: Record<string, string> = {};

  localesToEmit.forEach(lang => {
    alternates[lang] = `${standardBaseUrl}/${lang}${normalizedPath}`;
  });

  if (localesToEmit.length > 0) {
    const defaultLocale = localesToEmit.includes("en")
      ? "en"
      : localesToEmit[0];
    alternates["x-default"] =
      `${standardBaseUrl}/${defaultLocale}${normalizedPath}`;
  }

  return alternates;
}

/**
 * Generate complete alternates object with canonical and languages
 * Combines canonical URL and language alternates for comprehensive SEO
 */
export function buildAlternatesMetadata(
  baseUrl: string,
  path: string,
  currentLocale: string,
  availableLocales: readonly string[] | undefined,
  preview: boolean
): { canonical?: string; languages?: Record<string, string> } {
  // A preview deployment must never claim the production canonical or hreflang
  // set: doing so tells a search engine that a page it cannot trust is the
  // production URL for that path. On a preview we emit neither and the page is
  // marked noindex, so nothing competes with production.
  if (preview) return {};

  return {
    canonical: generateCanonicalUrl(baseUrl, path, currentLocale),
    languages: generateLanguageAlternates(baseUrl, path, availableLocales),
  };
}

export function generateAlternatesMetadata(
  baseUrl: string,
  path = "",
  currentLocale: string,
  availableLocales?: readonly string[]
): { canonical?: string; languages?: Record<string, string> } {
  return buildAlternatesMetadata(
    baseUrl,
    path,
    currentLocale,
    availableLocales,
    isPreview
  );
}

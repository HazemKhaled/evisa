/**
 * Flag utility functions for country flags
 * Uses flagcdn.com CDN for SVG flags (free, no attribution required for non-commercial)
 * In production, consider self-hosting or using a sprite sheet as per DESIGN.md
 */

const FLAG_CDN_BASE = "https://flagcdn.com";

/**
 * Get the flag URL for a country code
 * Returns SVG format for best quality at any size
 */
export function getCountryFlagUrl(
  code: string,
  size?:
    | "16x12"
    | "24x18"
    | "32x24"
    | "48x36"
    | "64x48"
    | "96x72"
    | "128x96"
    | "256x192"
): string {
  if (!/^[A-Z]{2}$/i.test(code)) {
    return `${FLAG_CDN_BASE}/w320/xx.png`; // Unknown flag placeholder
  }
  const lowerCode = code.toLowerCase();
  if (size) {
    return `${FLAG_CDN_BASE}/${size}/${lowerCode}.svg`;
  }
  return `${FLAG_CDN_BASE}/w320/${lowerCode}.svg`; // Default to 320px wide SVG
}

/**
 * Get multiple flag URLs for a list of country codes
 */
export function getCountryFlagUrls(codes: string[]): Map<string, string> {
  const map = new Map<string, string>();
  codes.forEach(code => {
    map.set(code, getCountryFlagUrl(code));
  });
  return map;
}

/**
 * Preload flag images for better performance
 */
export function preloadFlags(codes: string[]): void {
  if (typeof window === "undefined") return;
  codes.forEach(code => {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = getCountryFlagUrl(code);
    document.head.appendChild(link);
  });
}

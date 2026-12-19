/**
 * Flag utility functions for country flags
 * Uses flagcdn.com CDN (free, no attribution required for non-commercial)
 * In production, consider self-hosting or using a sprite sheet as per DESIGN.md
 *
 * flagcdn only serves size-prefixed flags as PNG: `/w320/us.svg` and
 * `/64x48/us.svg` return 404, while `/w320/us.png` and `/64x48/us.png` resolve.
 * SVG is available only without a size prefix (`/us.svg`).
 */

import { ALPHA3_TO_ISO2 } from "@/lib/legacy-destination/alpha3-to-iso2";

const FLAG_CDN_BASE = "https://flagcdn.com";

/** Codes flagcdn serves that are not in ISO 3166-1: Kosovo uses XK by convention. */
const NON_ISO_CODES = ["XK"];

/**
 * Country codes flagcdn can actually render. A well-formed but unknown code such
 * as `XX` would otherwise build `/w320/xx.png`, which is a 404 like the SVG form.
 */
const SUPPORTED_CODES = new Set([
  ...Object.values(ALPHA3_TO_ISO2),
  ...NON_ISO_CODES,
]);

function isSupportedCode(code: string): boolean {
  const upper = code.toUpperCase();
  return /^[A-Z]{2}$/.test(upper) && SUPPORTED_CODES.has(upper);
}

/**
 * Get the flag URL for a country code
 * Returns a PNG from flagcdn, which is the only format it serves at a fixed size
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
  if (!isSupportedCode(code)) {
    // flagcdn has no generic placeholder: `/w320/xx.png` is a 404. The United
    // Nations flag is a neutral stand-in that actually resolves.
    return `${FLAG_CDN_BASE}/w320/un.png`;
  }
  const lowerCode = code.toLowerCase();
  if (size) {
    return `${FLAG_CDN_BASE}/${size}/${lowerCode}.png`;
  }
  return `${FLAG_CDN_BASE}/w320/${lowerCode}.png`; // Default to 320px wide PNG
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

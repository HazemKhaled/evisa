import { notFound } from "next/navigation";

/**
 * Catch-all for paths under a locale that no route claims.
 *
 * Without it, `/ar/<missing>` never reaches the `[locale]` segment's
 * not-found boundary: Next serves the root not-found, which sits outside the
 * locale and can only render English. Calling `notFound()` here keeps the miss
 * inside the locale, so the 404 renders server-side in the visitor's language
 * with no flash and no dependence on the client bundle.
 *
 * It also gives an unknown destination code (`/ar/d/ZZZZ`) the styled
 * localized 404 instead of Next's bare "Not Found" body.
 */
export default function LocaleCatchAll(): never {
  notFound();
}

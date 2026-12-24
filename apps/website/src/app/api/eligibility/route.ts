import { type NextRequest, NextResponse } from "next/server";

import { checkVisaEligibility } from "@/lib/services/visa-service";

/**
 * Eligibility is public, identical for every visitor, and backed by a 24h
 * unstable_cache, so it can be cached by browsers and shared caches for a
 * short window. Without an explicit header, browsers fall back to heuristic
 * caching, which is what this replaces.
 */
const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=300, stale-while-revalidate=86400",
} as const;

/** Errors are not worth caching: a 400 or 404 can be a transient miss. */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const passport = searchParams.get("passport")?.toUpperCase().trim() || "";
  const destination =
    searchParams.get("destination")?.toUpperCase().trim() || "";
  const locale = searchParams.get("locale") || "en";

  if (!passport || !destination) {
    return NextResponse.json(
      {
        error:
          "Both 'passport' and 'destination' query parameters are required.",
      },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const result = await checkVisaEligibility(passport, destination, locale);
    if (!result) {
      return NextResponse.json(
        {
          error: `Eligibility data not found for passport '${passport}' and destination '${destination}'.`,
        },
        { status: 404, headers: NO_STORE }
      );
    }
    return NextResponse.json(result, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error("Eligibility endpoint error:", error);
    return NextResponse.json(
      { error: "Internal server error during eligibility check." },
      { status: 500, headers: NO_STORE }
    );
  }
}

import { type NextRequest, NextResponse } from "next/server";

import { searchCountries } from "@/lib/services/country-service";

/**
 * Search is public and depends only on the query, the locale and the limit,
 * so the response can be cached by browsers and shared caches for a short
 * window. Without an explicit header, browsers fall back to heuristic
 * caching, which is what this replaces.
 */
const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=300, stale-while-revalidate=86400",
} as const;

/** Errors are not worth caching: a 400 can be a transient client mistake. */
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") || searchParams.get("query") || "";
  const locale = searchParams.get("locale") || "en";
  const limitParam = searchParams.get("limit");
  const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : 10;
  const limit =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, 100)
      : 10;

  if (!query.trim()) {
    return NextResponse.json(
      { error: "Query parameter 'q' or 'query' is required." },
      { status: 400, headers: NO_STORE }
    );
  }

  try {
    const results = await searchCountries(query, locale, limit);
    return NextResponse.json(results, { headers: CACHE_HEADERS });
  } catch (error) {
    console.error("Destination search error:", error);
    return NextResponse.json(
      { error: "Internal server error during destination search." },
      { status: 500, headers: NO_STORE }
    );
  }
}

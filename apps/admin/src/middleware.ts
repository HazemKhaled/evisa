import { clerkMiddleware } from "@repo/auth/server";
import { type NextRequest, NextResponse } from "next/server";

import {
  isHealthPath,
  isMcpPath,
  isOAuthMetadataPath,
} from "@/lib/mcp/middleware-paths";

export { isHealthPath, isMcpPath, isOAuthMetadataPath };

/**
 * The admin app is headless: it serves the MCP endpoint, the OAuth discovery
 * documents that a client reads before it can hold a token, and a health probe.
 * There are no pages, so nothing here protects a session.
 *
 * Clerk middleware still runs on `/api/mcp` so the route has request context,
 * but no session `protect()` runs: MCP authenticates with an OAuth access token
 * in the route handler (`clerkInstrumentHandler`), and a Bearer request must not
 * be redirected to a sign-in page.
 */
const clerkHandler = clerkMiddleware(() => {
  // No session protection. Every remaining route either verifies its own
  // OAuth token or is public by design.
});

/**
 * Missing CLERK_SECRET_KEY fails closed for the discovery documents (503); MCP
 * still reaches its route handler, which answers 401 with the OAuth challenge
 * rather than a 503 that a client cannot interpret.
 */
export default function middleware(
  request: NextRequest,
  event: unknown
): unknown {
  const pathname = request.nextUrl.pathname;

  if (isHealthPath(pathname)) {
    return NextResponse.next();
  }

  if (!isMcpPath(pathname) && !isOAuthMetadataPath(pathname)) {
    // No pages are left, so answer plainly instead of letting Clerk redirect a
    // visitor to a sign-in screen that no longer has anywhere to return to.
    return new NextResponse(null, { status: 404 });
  }

  if (!process.env.CLERK_SECRET_KEY?.trim()) {
    if (isMcpPath(pathname)) {
      return NextResponse.next();
    }

    return new NextResponse("Service Unavailable: Clerk is not configured", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  return (clerkHandler as (req: NextRequest, evt: unknown) => unknown)(
    request,
    event
  );
}

export const config = {
  matcher: [
    // Skip Next.js internals, static files, and the health probe — MCP stays in.
    "/((?!_next|api/health(?:/.*)?$|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes except /api/health
    "/(api|trpc)((?!/health(?:/|$)).*)",
  ],
};

import { clerkMiddleware, createRouteMatcher } from "@repo/auth/server";
import { type NextRequest, NextResponse } from "next/server";

import {
  isHealthPath,
  isMcpPath,
  isOAuthMetadataPath,
  shouldSkipSessionProtect,
} from "@/lib/mcp/middleware-paths";

export {
  isHealthPath,
  isMcpPath,
  isOAuthMetadataPath,
  shouldSkipSessionProtect,
};

const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/.well-known/(.*)",
  "/robots.txt",
]);

const clerkHandler = clerkMiddleware(async (auth, request) => {
  if (shouldSkipSessionProtect(request.nextUrl.pathname)) {
    return;
  }

  if (!isPublicRoute(request)) {
    await auth.protect();
  }
});

/**
 * Missing CLERK_SECRET_KEY always fails closed (503). There is no bypass, in
 * previews or anywhere else: a preview needs the same Clerk secrets as
 * production, and without them every admin page answers 503 rather than
 * serving unauthenticated.
 *
 * MCP stays in the matcher so Clerk can verify OAuth tokens in the route
 * handler, but session protect is skipped. Without a secret, MCP gets next() so
 * the route answers with its own 401/5xx (not 503). Health stays
 * matcher-excluded.
 */
export default function middleware(
  request: NextRequest,
  event: unknown
): unknown {
  const pathname = request.nextUrl.pathname;

  if (isHealthPath(pathname)) {
    return NextResponse.next();
  }

  if (!process.env.CLERK_SECRET_KEY?.trim()) {
    // MCP: let the route handler answer through clerkInstrumentHandler.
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
    // Skip Next.js internals, static files, and health probe — MCP stays in.
    "/((?!_next|api/health(?:/.*)?$|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes except /api/health
    "/(api|trpc)((?!/health(?:/|$)).*)",
  ],
};

import { clerkMiddleware, createRouteMatcher } from "@repo/auth/server";
import { type NextRequest, NextResponse } from "next/server";

import { shouldSkipSessionProtect } from "@/lib/mcp/middleware-paths";

export { shouldSkipSessionProtect };

const isPublicRoute = createRouteMatcher([
  "/sign-in(.*)",
  "/sign-up(.*)",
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
 * Cloudflare Previews do not inherit production secrets. When Clerk is not
 * configured, fall through so the Worker does not 500 before a page can render
 * (MCP/health are already excluded from the matcher).
 */
export default function middleware(
  request: NextRequest,
  event: unknown
): unknown {
  if (shouldSkipSessionProtect(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  if (!process.env.CLERK_SECRET_KEY) {
    return NextResponse.next();
  }

  return (clerkHandler as (req: NextRequest, evt: unknown) => unknown)(
    request,
    event
  );
}

export const config = {
  matcher: [
    // Skip Next.js internals, static files, MCP, and health probe.
    "/((?!_next|api/(?:mcp|health)(?:/.*)?$|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes except /api/mcp and /api/health
    "/(api|trpc)((?!/(?:mcp|health)(?:/|$)).*)",
  ],
};

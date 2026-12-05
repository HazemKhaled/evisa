import { clerkMiddleware, createRouteMatcher } from "@repo/auth/server";
import { type NextRequest, NextResponse } from "next/server";

import {
  isPreviewClerkBypassEnabled,
  missingClerkSecretMode,
  shouldSkipSessionProtect,
} from "@/lib/mcp/middleware-paths";

export {
  isPreviewClerkBypassEnabled,
  missingClerkSecretMode,
  shouldSkipSessionProtect,
};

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
 * Missing CLERK_SECRET_KEY fails closed (503) unless
 * ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW is explicitly set (Workers Preview only).
 * MCP/health stay matcher-excluded either way.
 */
export default function middleware(
  request: NextRequest,
  event: unknown
): unknown {
  if (shouldSkipSessionProtect(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  if (!process.env.CLERK_SECRET_KEY?.trim()) {
    if (missingClerkSecretMode() === "bypass") {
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
    // Skip Next.js internals, static files, MCP, and health probe.
    "/((?!_next|api/(?:mcp|health)(?:/.*)?$|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes except /api/mcp and /api/health
    "/(api|trpc)((?!/(?:mcp|health)(?:/|$)).*)",
  ],
};

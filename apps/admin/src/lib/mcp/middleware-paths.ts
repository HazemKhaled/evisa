/**
 * Path helpers for admin middleware.
 *
 * MCP authenticates with a Clerk OAuth access token in the route handler via
 * `clerkInstrumentHandler`. Clerk middleware must still *run* on `/api/mcp` so
 * the route has request context, but session `protect()` must not run or Bearer
 * token requests are rejected before the route handler.
 *
 * Health stays fully outside Clerk (matcher + early return).
 */

export function isMcpPath(pathname: string): boolean {
  return pathname === "/api/mcp" || pathname.startsWith("/api/mcp/");
}

export function isHealthPath(pathname: string): boolean {
  return pathname === "/api/health" || pathname.startsWith("/api/health/");
}

/**
 * OAuth discovery documents. An MCP client reads these before it can hold a
 * token, so they must answer without a session.
 */
export function isOAuthMetadataPath(pathname: string): boolean {
  return pathname.startsWith("/.well-known/oauth-");
}

/**
 * Skip Clerk session `protect()` for machine-auth and probe routes.
 * Does not mean Clerk middleware should be skipped for MCP.
 */
export function shouldSkipSessionProtect(pathname: string): boolean {
  return (
    isMcpPath(pathname) ||
    isHealthPath(pathname) ||
    isOAuthMetadataPath(pathname)
  );
}

type EnvLike = Record<string, string | undefined>;

/**
 * Hosts that serve the production admin app. The unauthenticated preview
 * bypass must never be reachable here, whatever the deployed environment says.
 */
const PRODUCTION_ADMIN_HOSTS = new Set(["admin.gettravelvisa.com"]);

/** True when the request host is the production admin host (port and case ignored). */
export function isProductionAdminHost(hostname?: string): boolean {
  if (!hostname) {
    return false;
  }
  const host = hostname.trim().toLowerCase().split(":")[0] ?? "";
  return PRODUCTION_ADMIN_HOSTS.has(host);
}

/**
 * Explicit opt-in for Cloudflare Workers Previews that lack Clerk secrets.
 * Must never be set on production — without it, missing CLERK_SECRET_KEY fails closed.
 */
export function isPreviewClerkBypassEnabled(
  env: EnvLike = process.env as EnvLike
): boolean {
  const flag = (env.ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW ?? "")
    .trim()
    .toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes";
}

/**
 * When Clerk secret is missing: only Previews with the explicit flag may bypass.
 * Everywhere else must fail closed (503).
 */
export function missingClerkSecretMode(
  env: EnvLike = process.env as EnvLike,
  hostname?: string
): "bypass" | "fail_closed" {
  if (env.CLERK_SECRET_KEY?.trim()) {
    throw new Error(
      "missingClerkSecretMode called while CLERK_SECRET_KEY is set"
    );
  }

  // The bypass exists for Workers Previews, which serve on *.workers.dev. A
  // production host keeps failing closed even if the flag is set there by
  // mistake or by a promoted preview deployment.
  if (isProductionAdminHost(hostname)) {
    return "fail_closed";
  }

  return isPreviewClerkBypassEnabled(env) ? "bypass" : "fail_closed";
}

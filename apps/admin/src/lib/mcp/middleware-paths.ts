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

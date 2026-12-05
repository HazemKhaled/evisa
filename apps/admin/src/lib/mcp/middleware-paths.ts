/**
 * Path helpers for admin middleware.
 *
 * MCP authenticates with Clerk M2M tokens in the route handler via
 * `requireMachineAuth()`. Clerk middleware must still *run* on `/api/mcp` so
 * `auth()` has request context, but session `protect()` must not run or Bearer
 * M2M requests are rejected before the route handler.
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
 * Skip Clerk session `protect()` for machine-auth and probe routes.
 * Does not mean Clerk middleware should be skipped for MCP.
 */
export function shouldSkipSessionProtect(pathname: string): boolean {
  return isMcpPath(pathname) || isHealthPath(pathname);
}

type EnvLike = Record<string, string | undefined>;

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
  env: EnvLike = process.env as EnvLike
): "bypass" | "fail_closed" {
  if (env.CLERK_SECRET_KEY?.trim()) {
    throw new Error(
      "missingClerkSecretMode called while CLERK_SECRET_KEY is set"
    );
  }
  return isPreviewClerkBypassEnabled(env) ? "bypass" : "fail_closed";
}

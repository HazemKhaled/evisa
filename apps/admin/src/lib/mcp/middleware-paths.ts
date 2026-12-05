/**
 * MCP authenticates with Clerk M2M tokens in the route handler.
 * Clerk session middleware must not run on this path (matcher + runtime
 * skip) or Bearer M2M requests can be rejected before `requireMachineAuth()`.
 */
export function shouldSkipSessionProtect(pathname: string): boolean {
  return (
    pathname === "/api/mcp" ||
    pathname.startsWith("/api/mcp/") ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/health/")
  );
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

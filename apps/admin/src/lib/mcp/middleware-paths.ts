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

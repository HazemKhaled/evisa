/**
 * MCP authenticates with Clerk M2M tokens in the route handler.
 * Session `auth.protect()` must not run on this path or Bearer M2M
 * requests are rejected before `requireMachineAuth()` runs.
 */
export function shouldSkipSessionProtect(pathname: string): boolean {
  return pathname === "/api/mcp" || pathname.startsWith("/api/mcp/");
}

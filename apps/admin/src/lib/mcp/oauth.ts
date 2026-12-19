/**
 * Clerk OAuth settings for the admin MCP endpoint.
 *
 * `MCP_RESOURCE_URL` is the audience every access token must carry. It must
 * match the URL registered for this server in the Clerk dashboard under
 * Agents -> MCP servers, byte for byte.
 */
export const MCP_RESOURCE_URL =
  process.env.MCP_RESOURCE_URL?.trim() ||
  "https://admin.gettravelvisa.com/api/mcp";

/** Scopes the MCP client asks for and the server requires on the token. */
export const MCP_REQUIRED_SCOPES = ["profile", "email"] as const;

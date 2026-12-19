import { clerkInstrumentHandler } from "@clerk/mcp-tools/next";
import { type NextRequest, NextResponse } from "next/server";

import { MCP_REQUIRED_SCOPES, MCP_RESOURCE_URL } from "@/lib/mcp/oauth";

import type { McpAuthInfo } from "./handle-post";

export function GET(request: NextRequest) {
  const accept = request.headers.get("accept") ?? "";
  if (accept.includes("text/event-stream")) {
    return new NextResponse(null, {
      status: 405,
      headers: { Allow: "POST" },
    });
  }

  return NextResponse.json({
    status: "ok",
    message:
      "evisa-admin MCP streamable endpoint. Authenticate with a Clerk OAuth access token.",
  });
}

/**
 * Clerk verifies the OAuth access token, including that its audience is this
 * endpoint, and answers 401 with the resource-metadata challenge when it is
 * missing or invalid. There is no static token.
 */
const authedPost = clerkInstrumentHandler(
  async (request, { authInfo }) => {
    const { handleMcpPost } = await import("./handle-post");
    return handleMcpPost(request as NextRequest, {
      authInfo: authInfo as unknown as McpAuthInfo | undefined,
    });
  },
  {
    resourceUrl: MCP_RESOURCE_URL,
    requiredScopes: [...MCP_REQUIRED_SCOPES],
  }
);

export async function POST(request: NextRequest) {
  return authedPost(request);
}

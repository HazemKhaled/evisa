import { clerkInstrumentHandler } from "@clerk/mcp-tools/next";
import { type NextRequest, NextResponse } from "next/server";

import { MCP_REQUIRED_SCOPES, MCP_RESOURCE_URL } from "@/lib/mcp/oauth";
import { verifyServiceToken } from "@/lib/mcp/service-token";

import type { McpAuthInfo } from "./handle-post";

/**
 * Status read for an authenticated client. Clerk answers 401 with the
 * resource-metadata challenge before this runs when the token is missing or
 * invalid, which is what MCP clients and Clerk's own connection check expect.
 */
const authedGet = clerkInstrumentHandler(
  request => {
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
  },
  {
    resourceUrl: MCP_RESOURCE_URL,
    requiredScopes: [...MCP_REQUIRED_SCOPES],
  }
);

export async function GET(request: NextRequest) {
  return authedGet(request);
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

/**
 * Service-token requests are answered here, before Clerk sees them, so the
 * OAuth path stays exactly as it was for every other caller. A request without
 * the service prefix falls through to `authedPost` unchanged.
 */
export async function POST(request: NextRequest) {
  const serviceIdentity = await verifyServiceToken(request);
  if (serviceIdentity) {
    const { handleMcpPost } = await import("./handle-post");
    return handleMcpPost(request, {
      authInfo: {
        // The label, not the row id: the audit line should name the agent that
        // acted (`client:service:publisher-agent`). The id stays in `extra` so
        // a row can still be found from a log line when one is disputed.
        clientId: `service:${serviceIdentity.label}`,
        extra: {
          serviceTokenId: serviceIdentity.tokenId,
          serviceTokenScopes: serviceIdentity.scopes,
        },
      } as unknown as McpAuthInfo,
    });
  }

  return authedPost(request);
}

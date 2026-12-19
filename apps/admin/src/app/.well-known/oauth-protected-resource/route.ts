import {
  metadataCorsHandler,
  protectedResourceMetadataHandler,
} from "@clerk/mcp-tools/next";

import { MCP_RESOURCE_URL } from "@/lib/mcp/oauth";

const cors = metadataCorsHandler();

// Built on the first request, not at import: the handler factory reads Clerk
// keys, and a missing key must not break the build.
let handler: ((request: Request) => Response) | undefined;

export function GET(request: Request) {
  handler ??= protectedResourceMetadataHandler({
    resourceUrl: MCP_RESOURCE_URL,
  });

  return handler(request);
}

export function OPTIONS() {
  return cors();
}

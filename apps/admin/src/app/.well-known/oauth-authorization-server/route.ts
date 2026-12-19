import {
  authorizationServerMetadataHandler,
  metadataCorsHandler,
} from "@clerk/mcp-tools/next";

const cors = metadataCorsHandler();

let handler: (() => Promise<Response>) | undefined;

export function GET() {
  handler ??= authorizationServerMetadataHandler();

  return handler();
}

export function OPTIONS() {
  return cors();
}

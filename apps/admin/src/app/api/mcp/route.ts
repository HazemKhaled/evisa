import { type NextRequest, NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({
    status: "ok",
    message:
      "evisa-admin MCP streamable endpoint. Authenticate with a Clerk M2M Bearer token.",
  });
}

export async function POST(request: NextRequest) {
  const { handleMcpPost } = await import("./handle-post");
  return handleMcpPost(request);
}

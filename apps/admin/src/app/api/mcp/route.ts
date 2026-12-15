import { type NextRequest, NextResponse } from "next/server";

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
      "evisa-admin MCP streamable endpoint. Authenticate with a Clerk M2M Bearer token.",
  });
}

export async function POST(request: NextRequest) {
  const { handleMcpPost } = await import("./handle-post");
  return handleMcpPost(request);
}

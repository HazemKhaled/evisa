/**
 * @jest-environment node
 */
import { NextRequest } from "next/server";

import { MCP_TOOL_NAMES } from "../../../lib/mcp/tool-defs";
import { GET, POST } from "../mcp/route";

interface McpTestResponse {
  status?: string;
  error?: string | { code: number; message: string };
  result?: {
    tools?: { name: string }[];
  };
}

const callMcpTool = jest.fn();

// The route builds its wrapper at import time, before this file's consts are
// initialised, so the recorded options live on a global instead.
interface ClerkWrapperGlobal {
  __clerkMcpWrapper?: { options: unknown[] };
}

function clerkWrapperCalls(): { options: unknown[] } | undefined {
  return (globalThis as unknown as ClerkWrapperGlobal).__clerkMcpWrapper;
}

jest.mock("@clerk/mcp-tools/next", () => ({
  clerkInstrumentHandler: (
    handler: (req: Request, opts: { authInfo?: unknown }) => unknown,
    options: unknown
  ) => {
    const store = globalThis as unknown as ClerkWrapperGlobal;
    store.__clerkMcpWrapper ??= { options: [] };
    store.__clerkMcpWrapper.options.push(options);
    // Stands in for Clerk's token check: a request to `?noauth=1` arrives
    // unverified, everything else carries a verified user.
    // Stands in for Clerk's token check, challenge included.
    return (req: Request) => {
      if (new URL(req.url).searchParams.has("noauth")) {
        return new Response(
          JSON.stringify({
            error: "Unauthorized: OAuth access token required",
          }),
          { status: 401, headers: { "content-type": "application/json" } }
        );
      }

      return handler(req, {
        authInfo: {
          clientId: "clt_test",
          scopes: ["profile", "email"],
          extra: { userId: "user_test" },
        },
      });
    };
  },
}));

jest.mock("../../../lib/mcp/tools", () => ({
  callMcpTool: (...args: unknown[]) => callMcpTool(...args),
}));

describe("admin MCP API route", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("GET", () => {
    it("returns 401 for an unauthenticated GET (OAuth challenge)", async () => {
      const response = await GET(
        new NextRequest("http://localhost/api/mcp?noauth=1")
      );
      expect(response.status).toBe(401);
    });

    it("returns ok with a verified token", async () => {
      const response = await GET(new NextRequest("http://localhost/api/mcp"));
      const body = (await response.json()) as McpTestResponse;
      expect(response.status).toBe(200);
      expect(body.status).toBe("ok");
    });

    it("returns 405 for SSE Accept negotiation", async () => {
      const response = await GET(
        new NextRequest("http://localhost/api/mcp", {
          headers: { Accept: "text/event-stream" },
        })
      );
      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("POST");
    });
  });

  describe("auth", () => {
    it("configures Clerk OAuth for the registered MCP URL", () => {
      expect(clerkWrapperCalls()?.options).toContainEqual({
        resourceUrl: "https://admin.gettravelvisa.com/api/mcp",
        requiredScopes: ["profile", "email"],
      });
    });

    it("returns 401 when the request carries no verified token", async () => {
      const request = new NextRequest("http://localhost/api/mcp?noauth=1", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/list",
          id: 1,
        }),
      });

      const response = await POST(request);
      expect(response.status).toBe(401);
      const body = (await response.json()) as McpTestResponse;
      expect(String(body.error)).toMatch(/OAuth/i);
    });

    it("returns 200 for tools/list with a verified token", async () => {
      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/list",
          id: 2,
        }),
      });

      const response = await POST(request);
      const body = (await response.json()) as McpTestResponse;

      expect(response.status).toBe(200);
      const names = (body.result?.tools ?? []).map(
        (t: { name: string }) => t.name
      );
      expect(names).toEqual([...MCP_TOOL_NAMES]);
      expect(names).toContain("create_country");
      expect(names).toContain("update_visa_type");
      expect(names).toContain("create_eligibility");
      expect(names).toContain("publish_blog_post");
      expect(names).toContain("unpublish_blog_post");
      expect(names).toContain("create_tag");
      expect(names).toContain("revalidate_public_paths");
      expect(names).toContain("delete_country");
      expect(names).toContain("delete_visa_type");
      expect(names).toContain("bulk_create_eligibility");
      expect(names).toContain("delete_eligibility");
      expect(names).toContain("delete_blog_post");
      expect(names).not.toContain("count_countries");
      expect(names).not.toContain("propose_change_to_country");
      expect(names).not.toContain("approve");
    });
  });

  describe("tools/call", () => {
    it("rejects a tool name that is not in the registry", async () => {
      callMcpTool.mockResolvedValue({
        ok: false,
        error: "Tool 'drop_country_table' not found",
      });

      const request = new NextRequest("http://localhost/api/mcp", {
        method: "POST",
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/call",
          id: 3,
          params: { name: "drop_country_table", arguments: {} },
        }),
      });

      const response = await POST(request);
      const body = (await response.json()) as McpTestResponse;
      expect(typeof body.error === "object" ? body.error.code : undefined).toBe(
        -32601
      );
    });
  });
});

describe("JSON-RPC methods", () => {
  it("handles initialize", async () => {
    const request = new NextRequest("http://localhost/api/mcp", {
      method: "POST",
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "initialize",
        id: 10,
      }),
    });
    const response = await POST(request);
    const body = (await response.json()) as {
      result?: { serverInfo?: { name: string } };
    };
    expect(body.result?.serverInfo?.name).toBe("evisa-admin");
  });

  it("rejects invalid jsonrpc version", async () => {
    const request = new NextRequest("http://localhost/api/mcp", {
      method: "POST",
      body: JSON.stringify({ jsonrpc: "1.0", method: "initialize", id: 11 }),
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("rejects JSON null body as invalid request (not 500)", async () => {
    const request = new NextRequest("http://localhost/api/mcp", {
      method: "POST",
      body: "null",
      headers: { "Content-Type": "application/json" },
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
    const body = (await response.json()) as {
      id: unknown;
      error?: { code: number };
    };
    expect(body.error?.code).toBe(-32600);
    expect(body.id).toBeNull();
  });

  it("rejects null request id as invalid request", async () => {
    const request = new NextRequest("http://localhost/api/mcp", {
      method: "POST",
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "initialize",
        id: null,
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error?: { code: number } };
    expect(body.error?.code).toBe(-32600);
  });

  it("returns 202 for notifications (id omitted)", async () => {
    const request = new NextRequest("http://localhost/api/mcp", {
      method: "POST",
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "notifications/initialized",
      }),
    });
    const response = await POST(request);
    expect(response.status).toBe(202);
    expect(await response.text()).toBe("");
  });

  it("rejects invalid JSON", async () => {
    const request = new NextRequest("http://localhost/api/mcp", {
      method: "POST",
      body: "{not-json",
      headers: { "Content-Type": "application/json" },
    });
    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it("returns tool call content for known tools", async () => {
    callMcpTool.mockResolvedValue({
      ok: true,
      data: { id: 1, isPublished: false },
    });
    const request = new NextRequest("http://localhost/api/mcp", {
      method: "POST",
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "tools/call",
        id: 12,
        params: {
          name: "create_blog_post",
          arguments: { slug: "x" },
        },
      }),
    });
    const response = await POST(request);
    const body = (await response.json()) as {
      result?: { content?: { text: string }[]; isError?: boolean };
    };
    expect(body.result?.isError).toBe(false);
    expect(body.result?.content?.[0]?.text).toContain("isPublished");
  });
});

/**
 * @jest-environment node
 */
import { type NextRequest, NextRequest as NextRequestCtor } from "next/server";

import { handleMcpPost } from "../handle-post";

jest.mock("@repo/auth/server", () => ({
  requireMachineAuth: jest.fn(),
}));

jest.mock("../../../../lib/mcp/tools", () => ({
  callMcpTool: jest.fn(),
}));

jest.mock("../../../../lib/mcp/tool-defs", () => ({
  MCP_TOOLS: [{ name: "list_countries" }, { name: "get_country" }],
}));

const { requireMachineAuth } = jest.requireMock("@repo/auth/server") as {
  requireMachineAuth: jest.Mock;
};
const { callMcpTool } = jest.requireMock("../../../../lib/mcp/tools") as {
  callMcpTool: jest.Mock;
};

function post(body: unknown, raw?: string): NextRequest {
  return new NextRequestCtor("https://admin.gettravelvisa.com/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw !== undefined ? raw : JSON.stringify(body),
  });
}

async function json(response: Response) {
  return (await response.json()) as {
    jsonrpc?: string;
    id?: string | number | null;
    result?: unknown;
    error?: { code: number; message: string };
  };
}

describe("POST /api/mcp", () => {
  let consoleSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    jest.spyOn(console, "info").mockImplementation(() => undefined);
    requireMachineAuth.mockResolvedValue({
      success: true,
      machineId: "mch_test",
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns 401 when the machine is not authenticated", async () => {
    requireMachineAuth.mockResolvedValue({
      success: false,
      error: "Unauthorized: Machine is not allowlisted for MCP access",
    });

    const response = await handleMcpPost(post({ jsonrpc: "2.0", id: 1 }));

    expect(response.status).toBe(401);
    expect(await json(response)).toEqual({
      error: "Unauthorized: Machine is not allowlisted for MCP access",
    });
    expect(callMcpTool).not.toHaveBeenCalled();
  });

  it("returns 401 when the auth helper throws", async () => {
    requireMachineAuth.mockRejectedValue(new Error("clerk unavailable"));

    const response = await handleMcpPost(post({ jsonrpc: "2.0", id: 1 }));

    expect(response.status).toBe(401);
    expect((await json(response)).error).toContain("auth unavailable");
  });

  it("answers a malformed body with a JSON-RPC parse error", async () => {
    const response = await handleMcpPost(post(null, "{not json"));

    expect(response.status).toBe(400);
    expect((await json(response)).error?.code).toBe(-32700);
  });

  it.each([
    ["a non-object body", [1, 2]],
    ["a missing jsonrpc version", { id: 1, method: "initialize" }],
    ["a missing method", { jsonrpc: "2.0", id: 1 }],
    ["a non-object params", { jsonrpc: "2.0", id: 1, method: "x", params: [] }],
    ["a null id", { jsonrpc: "2.0", id: null, method: "initialize" }],
  ])("rejects %s with -32600", async (_label, body) => {
    const response = await handleMcpPost(post(body));

    expect(response.status).toBe(400);
    expect((await json(response)).error?.code).toBe(-32600);
  });

  it("accepts a notification with no id and answers 202", async () => {
    const response = await handleMcpPost(
      post({ jsonrpc: "2.0", method: "notifications/initialized" })
    );

    expect(response.status).toBe(202);
    expect(await response.text()).toBe("");
  });

  it("answers initialize with the protocol version", async () => {
    const response = await handleMcpPost(
      post({ jsonrpc: "2.0", id: "a", method: "initialize" })
    );
    const body = await json(response);

    expect(body.id).toBe("a");
    expect(body.result).toMatchObject({
      protocolVersion: "2025-06-18",
      serverInfo: { name: "evisa-admin" },
    });
  });

  it("lists the tools", async () => {
    const response = await handleMcpPost(
      post({ jsonrpc: "2.0", id: 2, method: "tools/list" })
    );
    const body = (await json(response)) as {
      result: { tools: { name: string }[] };
    };

    expect(body.result.tools.map(tool => tool.name)).toEqual([
      "list_countries",
      "get_country",
    ]);
  });

  it("runs a tool and returns its data as text content", async () => {
    callMcpTool.mockResolvedValue({ ok: true, data: { countries: 3 } });

    const response = await handleMcpPost(
      post({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "list_countries", arguments: { limit: 3 } },
      })
    );
    const body = (await json(response)) as {
      result: { content: { text: string }[]; isError: boolean };
    };

    expect(callMcpTool).toHaveBeenCalledWith(
      "list_countries",
      { limit: 3 },
      { machineId: "mch_test" }
    );
    expect(body.result.isError).toBe(false);
    expect(JSON.parse(body.result.content[0].text)).toEqual({ countries: 3 });
  });

  it("marks a failed tool result as an error", async () => {
    callMcpTool.mockResolvedValue({ ok: false, error: "Country not found" });

    const response = await handleMcpPost(
      post({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "get_country", arguments: { code: "ZZ" } },
      })
    );
    const body = (await json(response)) as {
      result: { content: { text: string }[]; isError: boolean };
    };

    expect(body.result.isError).toBe(true);
    expect(JSON.parse(body.result.content[0].text)).toEqual({
      error: "Country not found",
    });
  });

  it("answers an unknown tool with -32601", async () => {
    callMcpTool.mockResolvedValue({ ok: false, error: "Tool not found" });

    const response = await handleMcpPost(
      post({
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "delete_everything" },
      })
    );

    expect((await json(response)).error).toEqual({
      code: -32601,
      message: "Tool 'delete_everything' not found",
    });
  });

  it("rejects tools/call without a tool name", async () => {
    const response = await handleMcpPost(
      post({ jsonrpc: "2.0", id: 6, method: "tools/call", params: {} })
    );

    expect((await json(response)).error?.code).toBe(-32602);
  });

  it("answers an unknown method with -32601", async () => {
    const response = await handleMcpPost(
      post({ jsonrpc: "2.0", id: 7, method: "resources/list" })
    );

    expect((await json(response)).error).toEqual({
      code: -32601,
      message: "Method 'resources/list' not found",
    });
  });

  it.each([
    ["duplicate key value violates unique constraint", -32602, 400],
    ["FOREIGN KEY constraint failed", -32602, 400],
    ["CHECK constraint failed", -32602, 400],
    ["payload too large", -32602, 400],
    ["operation timed out", -32603, 500],
    ["D1_ERROR: no such column: secret", -32603, 500],
  ])(
    "classifies a thrown %s without leaking internals",
    async (message, code, status) => {
      callMcpTool.mockRejectedValue(new Error(message));

      const response = await handleMcpPost(
        post({
          jsonrpc: "2.0",
          id: 8,
          method: "tools/call",
          params: { name: "list_countries" },
        })
      );
      const body = await json(response);

      expect(response.status).toBe(status);
      expect(body.error?.code).toBe(code);
      expect(body.error?.message).not.toContain("secret");
      expect(body.error?.message).not.toContain("D1_ERROR");
      expect(consoleSpy).toHaveBeenCalled();
    }
  );
});

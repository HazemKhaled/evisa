import { requireMachineAuth } from "@repo/auth/server";
import { type NextRequest, NextResponse } from "next/server";

import { MCP_TOOLS } from "@/lib/mcp/tool-defs";
import { callMcpTool } from "@/lib/mcp/tools";

interface JsonRpcRequest {
  jsonrpc?: string;
  method?: string;
  params?: {
    name?: string;
    arguments?: Record<string, unknown>;
  };
  id?: string | number | null;
}

async function requireMcpAuth(): Promise<
  { ok: true; machineId: string } | { ok: false; response: NextResponse }
> {
  let authCheck: Awaited<ReturnType<typeof requireMachineAuth>>;
  try {
    authCheck = await requireMachineAuth();
  } catch (error) {
    console.error("MCP machine auth failed", error);
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Unauthorized: Valid Clerk M2M token required (auth unavailable)",
        },
        { status: 401 }
      ),
    };
  }

  if (!authCheck.success || !authCheck.machineId) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: authCheck.error ?? "Unauthorized" },
        { status: 401 }
      ),
    };
  }

  console.info(
    JSON.stringify({
      type: "mcp_auth",
      machineId: authCheck.machineId,
      ts: new Date().toISOString(),
    })
  );

  return { ok: true, machineId: authCheck.machineId };
}

export async function handleMcpPost(request: NextRequest) {
  const authResult = await requireMcpAuth();
  if (!authResult.ok) {
    return authResult.response;
  }

  let body: JsonRpcRequest;
  try {
    body = (await request.json()) as JsonRpcRequest;
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error (Invalid JSON)" },
      },
      { status: 400 }
    );
  }

  try {
    const { jsonrpc, method, params, id } = body;

    if (jsonrpc !== "2.0") {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: id ?? null,
          error: {
            code: -32600,
            message: "Invalid request (only JSON-RPC 2.0 is supported)",
          },
        },
        { status: 400 }
      );
    }

    switch (method) {
      case "initialize":
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2025-06-18",
            capabilities: { tools: {} },
            serverInfo: {
              name: "evisa-admin",
              version: "1.0.0",
            },
          },
        });

      case "tools/list":
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: { tools: MCP_TOOLS },
        });

      case "tools/call": {
        const name = params?.name;
        if (!name) {
          return NextResponse.json({
            jsonrpc: "2.0",
            id,
            error: {
              code: -32602,
              message: "Invalid params (missing tool name)",
            },
          });
        }

        const result = await callMcpTool(name, params?.arguments ?? {}, {
          machineId: authResult.machineId,
        });

        if (!result.ok && result.error?.includes("not found") && name) {
          const known = MCP_TOOLS.some(t => t.name === name);
          if (!known) {
            return NextResponse.json({
              jsonrpc: "2.0",
              id,
              error: {
                code: -32601,
                message: `Tool '${name}' not found`,
              },
            });
          }
        }

        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  result.ok
                    ? result.data
                    : { error: result.error ?? "Tool call failed" },
                  null,
                  2
                ),
              },
            ],
            isError: !result.ok,
          },
        });
      }

      default:
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          error: {
            code: -32601,
            message: `Method '${method}' not found`,
          },
        });
    }
  } catch (error) {
    console.error("Admin MCP endpoint error:", error);
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal server error during MCP request processing",
        },
      },
      { status: 500 }
    );
  }
}

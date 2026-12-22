import { type NextRequest, NextResponse } from "next/server";

import { MCP_TOOLS } from "@/lib/mcp/tool-defs";
import { callMcpTool } from "@/lib/mcp/tools";

type JsonRpcId = string | number;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  method: string;
  params?: {
    name?: string;
    arguments?: Record<string, unknown>;
  };
  id?: JsonRpcId;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validate the JSON-RPC envelope. `null` body → invalid request (not 500).
 * Notifications omit `id`; requests require string|number id (JSON null rejected).
 */
function parseJsonRpcEnvelope(
  body: unknown
):
  | { ok: true; request: JsonRpcRequest; isNotification: boolean }
  | { ok: false; response: NextResponse } {
  if (body === null || body === undefined || !isPlainObject(body)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: {
            code: -32600,
            message: "Invalid request (JSON-RPC body must be an object)",
          },
        },
        { status: 400 }
      ),
    };
  }

  const { jsonrpc, method, params, id } = body;

  if (jsonrpc !== "2.0") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          jsonrpc: "2.0",
          id: typeof id === "string" || typeof id === "number" ? id : null,
          error: {
            code: -32600,
            message: "Invalid request (only JSON-RPC 2.0 is supported)",
          },
        },
        { status: 400 }
      ),
    };
  }

  if (typeof method !== "string" || !method.trim()) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          jsonrpc: "2.0",
          id: typeof id === "string" || typeof id === "number" ? id : null,
          error: {
            code: -32600,
            message: "Invalid request (method must be a non-empty string)",
          },
        },
        { status: 400 }
      ),
    };
  }

  if (params !== undefined && !isPlainObject(params)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          jsonrpc: "2.0",
          id: typeof id === "string" || typeof id === "number" ? id : null,
          error: {
            code: -32600,
            message: "Invalid request (params must be an object when present)",
          },
        },
        { status: 400 }
      ),
    };
  }

  // Notification: id omitted entirely
  if (!("id" in body)) {
    return {
      ok: true,
      isNotification: true,
      request: {
        jsonrpc: "2.0",
        method,
        params: params as JsonRpcRequest["params"],
      },
    };
  }

  // JSON null id (and other non string/number) → invalid request
  if (typeof id !== "string" && typeof id !== "number") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: {
            code: -32600,
            message:
              "Invalid request (id must be a string or number; null is not allowed)",
          },
        },
        { status: 400 }
      ),
    };
  }

  return {
    ok: true,
    isNotification: false,
    request: {
      jsonrpc: "2.0",
      method,
      params: params as JsonRpcRequest["params"],
      id,
    },
  };
}

/** Minimal shape of the auth info `clerkInstrumentHandler` attaches. */
export interface McpAuthInfo {
  clientId?: string;
  scopes?: string[];
  extra?: Record<string, unknown>;
}

/**
 * The Clerk user behind the OAuth token. Tool calls are audited against it, so
 * it must be stable and must never contain the token itself.
 */
function authActor(authInfo: McpAuthInfo): string {
  const userId = authInfo.extra?.["userId"];
  if (typeof userId === "string" && userId.trim()) {
    return `user:${userId.trim()}`;
  }

  if (authInfo.clientId?.trim()) {
    return `client:${authInfo.clientId.trim()}`;
  }

  return "unknown";
}

function requireOAuthAuth(
  authInfo: McpAuthInfo | undefined
): { ok: true; actor: string } | { ok: false; response: NextResponse } {
  // The route wrapper answers 401 before this runs; this is the guard for a
  // handler reached without it.
  if (!authInfo) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized: OAuth access token required" },
        { status: 401 }
      ),
    };
  }

  const actor = authActor(authInfo);

  console.info(
    JSON.stringify({
      type: "mcp_auth",
      actor,
      scopes: authInfo.scopes ?? [],
      ts: new Date().toISOString(),
    })
  );

  return { ok: true, actor };
}

export async function handleMcpPost(
  request: NextRequest,
  options: { authInfo?: McpAuthInfo } = {}
) {
  const authResult = requireOAuthAuth(options.authInfo);
  if (!authResult.ok) {
    return authResult.response;
  }

  let raw: unknown;
  try {
    raw = await request.json();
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

  const parsed = parseJsonRpcEnvelope(raw);
  if (!parsed.ok) {
    return parsed.response;
  }

  const { request: body, isNotification } = parsed;
  const { method, params, id } = body;

  // MCP Streamable HTTP: notification-only POST → 202 with empty body
  if (isNotification) {
    return new NextResponse(null, { status: 202 });
  }

  try {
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

        // A service token carries its allowlist here; a Clerk caller carries
        // none, so the dispatch point leaves it unrestricted as before.
        const serviceScopes = options.authInfo?.extra?.["serviceTokenScopes"];
        const allowedTools = Array.isArray(serviceScopes)
          ? serviceScopes.filter(
              (scope): scope is string => typeof scope === "string"
            )
          : undefined;

        const result = await callMcpTool(name, params?.arguments ?? {}, {
          actor: authResult.actor,
          allowedTools,
        });

        if (result.forbidden) {
          return NextResponse.json(
            {
              jsonrpc: "2.0",
              id,
              error: {
                code: -32003,
                message: result.error ?? `Forbidden: tool '${name}'`,
              },
            },
            { status: 403 }
          );
        }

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
    // Log full stack trace for debugging
    console.error("Admin MCP endpoint error:", {
      method,
      tool: params?.name,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    // Classify the error for the caller without echoing database internals,
    // SQL fragments, table or column names. The full error and stack stay in
    // the log above.
    let code = -32603;
    let message = "Internal server error";

    if (error instanceof Error) {
      const detail = error.message.toLowerCase();

      if (
        detail.includes("duplicate key") ||
        detail.includes("unique constraint")
      ) {
        code = -32602;
        message = "Validation error: a record with these values already exists";
      } else if (detail.includes("foreign key constraint")) {
        code = -32602;
        message = "Validation error: a referenced record does not exist";
      } else if (detail.includes("check constraint")) {
        code = -32602;
        message = "Validation error: a value is outside the allowed range";
      } else if (
        detail.includes("payload") ||
        detail.includes("size") ||
        detail.includes("too large")
      ) {
        code = -32602;
        message = "Payload too large";
      } else if (detail.includes("timeout") || detail.includes("timed out")) {
        code = -32603;
        message = "Request timeout";
      }
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: id ?? null,
        error: {
          code,
          message,
        },
      },
      { status: code === -32603 ? 500 : 400 }
    );
  }
}

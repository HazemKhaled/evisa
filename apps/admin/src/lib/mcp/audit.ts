export interface McpAuditEntry {
  actor: string;
  tool: string;
  entity: string;
  id?: string | number | null;
  result: "ok" | "error";
  error?: string;
}

/** Structured audit log for MCP tool calls. Never logs tokens. */
export function logMcpAudit(entry: McpAuditEntry): void {
  console.info(
    JSON.stringify({
      type: "mcp_audit",
      ts: new Date().toISOString(),
      machineId: entry.actor,
      tool: entry.tool,
      entity: entry.entity,
      id: entry.id ?? null,
      result: entry.result,
      ...(entry.error ? { error: entry.error } : {}),
    })
  );
}

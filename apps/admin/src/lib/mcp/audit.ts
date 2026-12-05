export interface McpAuditEntry {
  actor: string;
  tool: string;
  targetIds?: Record<string, string | number | null | undefined>;
  result: "ok" | "error";
  error?: string;
  /** Free-text human approver name for publish/unpublish tools. */
  approvedBy?: string;
}

/** Structured audit log for MCP tool calls. Never logs tokens. */
export function logMcpAudit(entry: McpAuditEntry): void {
  console.info(
    JSON.stringify({
      type: "mcp_audit",
      ts: new Date().toISOString(),
      actor: entry.actor,
      tool: entry.tool,
      targetIds: entry.targetIds ?? {},
      result: entry.result,
      ...(entry.approvedBy ? { approvedBy: entry.approvedBy } : {}),
      ...(entry.error ? { error: entry.error } : {}),
    })
  );
}

import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Long-lived service tokens for the admin MCP endpoint.
 *
 * Only the SHA-256 hash of a token is stored; the token itself is shown once
 * when it is minted and is never persisted, logged or returned by any route.
 * Revocation is a row update (`revoked_at`), not a deploy.
 */
export const mcpServiceTokens = sqliteTable("mcp_service_tokens", {
  id: text("id").primaryKey(),
  tokenHash: text("token_hash").notNull().unique(),
  label: text("label").notNull(),
  /**
   * Tool names this token may call. Enforced at the MCP dispatch point; an
   * empty list allows nothing. JSON text, like the other array columns here.
   */
  scopes: text("scopes", { mode: "json" }).$type<string[]>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .default(sql`(strftime('%s', 'now'))`)
    .notNull(),
  lastUsedAt: integer("last_used_at", { mode: "timestamp" }),
  revokedAt: integer("revoked_at", { mode: "timestamp" }),
});

export type McpServiceToken = typeof mcpServiceTokens.$inferSelect;
export type NewMcpServiceToken = typeof mcpServiceTokens.$inferInsert;

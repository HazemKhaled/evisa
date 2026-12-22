/**
 * Mint a long-lived service token for the admin MCP endpoint.
 *
 * Server-side only: this runs where the operator has the database, prints the
 * token exactly once, and writes the matching INSERT statement to a file. The
 * token is never stored by this script, never sent to the API, and there is no
 * HTTP endpoint that mints tokens.
 *
 * Usage:
 *   node --experimental-strip-types packages/database/scripts/mint-mcp-service-token.ts "publisher-agent"
 *   wrangler d1 execute <DB> --remote --file ./mint-mcp-service-token.sql
 *   rm ./mint-mcp-service-token.sql
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";

const PREFIX = "mt_svc_";
const label = process.argv[2]?.trim();

if (!label) {
  console.error('Usage: mint-mcp-service-token.ts "<label>"');
  process.exit(1);
}

const token = PREFIX + randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token).digest("hex");
const id = randomUUID();

const sql = [
  "INSERT INTO mcp_service_tokens (id, token_hash, label) VALUES (",
  `'${id}', '${tokenHash}', '${label.replace(/'/g, "''")}'`,
  ");",
].join("");

writeFileSync("mint-mcp-service-token.sql", sql + "\n", { mode: 0o600 });

console.log("Service token (shown once, store it now):");
console.log(token);
console.log("");
console.log(`id:    ${id}`);
console.log(`label: ${label}`);
console.log(`hash:  ${tokenHash}`);
console.log("");
console.log("Insert statement written to mint-mcp-service-token.sql");
console.log(
  "Apply it, then delete the file: wrangler d1 execute <DB> --remote --file ./mint-mcp-service-token.sql"
);

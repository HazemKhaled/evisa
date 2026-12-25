/**
 * Mint a long-lived service token for the admin MCP endpoint.
 *
 * Server-side only: this runs where the operator has the database, prints the
 * token exactly once, and writes the matching INSERT statement to a file. The
 * token is never stored by this script, never sent to the API, and there is no
 * HTTP endpoint that mints tokens.
 *
 * A token carries a scope list: the tool names it may call. The MCP dispatch
 * point refuses anything outside it with a 403, and a token with no scopes may
 * call nothing, so minting without a list is never useful.
 *
 * Usage:
 *   node --experimental-strip-types packages/database/scripts/mint-mcp-service-token.ts "<label>" publisher
 *   node --experimental-strip-types packages/database/scripts/mint-mcp-service-token.ts "<label>" "list_countries,get_country"
 *   wrangler d1 execute <DB> --remote --file ./mint-mcp-service-token.sql
 *   rm ./mint-mcp-service-token.sql
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";

const PREFIX = "mt_svc_";

/**
 * Named scope sets, one per agent shape. A token's row stores the tool names,
 * not the preset name, so a preset is only how a token is minted: changing one
 * here changes nothing for tokens already minted.
 *
 * Keep this list short and general. An agent whose needs differ from a preset
 * by a tool or two should be minted with an explicit comma-separated list
 * rather than growing a preset of its own, or this turns into a registry of
 * one-agent special cases that nobody can review.
 */
const PRESETS: Record<string, readonly string[]> = {
  /**
   * What the Publisher agent's instructions say it uses: the content tools for
   * countries, visa types, eligibility and tags, the blog tools it needs to
   * read a post, write it, write its locale rows and publish it, and the public
   * revalidation tool. No delete tools, no bulk create, no cache tools other
   * than revalidate_public_paths, and no admin writes outside this list.
   */
  publisher: [
    "list_countries",
    "get_country",
    "create_country",
    "update_country",
    "list_visa_types",
    "get_visa_type",
    "create_visa_type",
    "update_visa_type",
    "list_eligibility",
    "get_eligibility",
    "create_eligibility",
    "update_eligibility",
    // The proposal queue: read what the two live sources disagree about, and
    // record an approve or reject decision. Approving writes the chosen
    // source's values into visa eligibility.
    "list_visa_eligibility_proposals",
    "count_visa_eligibility_proposals",
    "approve_visa_eligibility_proposal",
    "reject_visa_eligibility_proposal",
    "list_tags",
    "get_tag",
    "create_tag",
    "update_tag",
    "list_blog_posts",
    "get_blog_post",
    "create_blog_post",
    "update_blog_post",
    "upsert_blog_post_locale",
    "publish_blog_post",
    "unpublish_blog_post",
    "revalidate_public_paths",
  ],

  /**
   * Read-only: what an autopilot needs to see what is already published and
   * what countries exist before it briefs anything. No write, update, publish
   * or cache tool at all.
   */
  reader: ["list_blog_posts", "get_blog_post", "list_countries", "get_country"],
};

const label = process.argv[2]?.trim();
const scopeArg = process.argv[3]?.trim();

if (!label || !scopeArg) {
  console.error(
    `Usage: mint-mcp-service-token.ts "<label>" <${Object.keys(PRESETS).join("|")}|"tool_one,tool_two">`
  );
  process.exit(1);
}

const preset = PRESETS[scopeArg];
const scopes = preset
  ? [...preset]
  : scopeArg
      .split(",")
      .map(scope => scope.trim())
      .filter(Boolean);

if (scopes.length === 0) {
  console.error("A token with no scopes may call nothing; pass at least one.");
  process.exit(1);
}

const token = PREFIX + randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token).digest("hex");
const id = randomUUID();

const sql = [
  "INSERT INTO mcp_service_tokens (id, token_hash, label, scopes) VALUES (",
  `'${id}', '${tokenHash}', '${label.replace(/'/g, "''")}', '${JSON.stringify(scopes).replace(/'/g, "''")}'`,
  ");",
].join("");

writeFileSync("mint-mcp-service-token.sql", sql + "\n", { mode: 0o600 });

console.log("Service token (shown once, store it now):");
console.log(token);
console.log("");
console.log(`id:    ${id}`);
console.log(`label: ${label}`);
console.log(`hash:  ${tokenHash}`);
console.log(`tools: ${scopes.length} (${scopes.join(", ")})`);
console.log("");
console.log("Insert statement written to mint-mcp-service-token.sql");
console.log(
  "Apply it, then delete the file: wrangler d1 execute <DB> --remote --file ./mint-mcp-service-token.sql"
);

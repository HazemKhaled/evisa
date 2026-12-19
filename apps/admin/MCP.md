# evisa-admin MCP

Authenticated MCP server for AI agents to manage admin entities on the admin Worker. Writes apply **immediately** (no draft/revision/approval queue).

- **URL:** `https://admin.gettravelvisa.com/api/mcp`
- **Transport:** Streamable HTTP (JSON-RPC 2.0 over `POST`)
- **Health:** `GET /api/mcp` → `{ status: "ok" }` **with** a valid access token; without one it answers `401` with the OAuth challenge. `Accept: text/event-stream` → `405`.

The public website MCP at `https://www.gettravelvisa.com/api/mcp` stays read-only and separate.

## Auth (Clerk OAuth)

There is no static token. A client authenticates with a Clerk OAuth access token it obtained by
completing the OAuth flow, and the token's audience must be this endpoint:

```http
Authorization: Bearer <clerk_oauth_access_token>
```

Discovery documents (public, CORS-enabled, no token needed):

| Document             | URL                                                                      |
| -------------------- | ------------------------------------------------------------------------ |
| Protected resource   | `https://admin.gettravelvisa.com/.well-known/oauth-protected-resource`   |
| Authorization server | `https://admin.gettravelvisa.com/.well-known/oauth-authorization-server` |

The server is registered in the Clerk dashboard under **Agents → MCP servers** with the URL
`https://admin.gettravelvisa.com/api/mcp`. `MCP_RESOURCE_URL` sets that audience; it defaults to the
URL above and must match the registered value exactly.

Server env:

| Variable           | Purpose                                                                    |
| ------------------ | -------------------------------------------------------------------------- |
| `CLERK_SECRET_KEY` | Required. Missing → MCP returns **401** (fail closed).                     |
| `MCP_RESOURCE_URL` | Optional. Audience the access token must carry. Defaults to the URL above. |

`clerkInstrumentHandler` from `@clerk/mcp-tools` verifies the token on every request: missing,
invalid or wrong-audience tokens get **401** with the resource-metadata challenge, and a token
without the required scopes gets **403**.

`/api/mcp` runs through Clerk middleware so the route has request context, but session `protect()`
is skipped; `.well-known` stays public. `/api/health` stays matcher-excluded and returns
`{ status: "ok" }` only.

## Entities (from `apps/admin/src/actions`)

| Entity                       | Tools                                                                                                                  |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Countries                    | `list_countries`, `get_country`, `create_country`, `update_country`                                                    |
| Visa types                   | `list_visa_types`, `get_visa_type`, `create_visa_type`, `update_visa_type`                                             |
| Eligibility (passport rules) | `list_eligibility`, `get_eligibility`, `create_eligibility`, `update_eligibility`                                      |
| Blog posts                   | `list_blog_posts`, `get_blog_post`, `create_blog_post`, `update_blog_post`, `publish_blog_post`, `unpublish_blog_post` |
| Tags (categories)            | `list_tags`, `get_tag`, `create_tag`, `update_tag`                                                                     |

No delete tools.

## Audit

Every write logs one JSON line to stdout:

```json
{
  "type": "mcp_audit",
  "ts": "...",
  "actor": "user:user_...",
  "tool": "update_country",
  "entity": "country",
  "id": "JP",
  "result": "ok"
}
```

Public blog / destination / visa caches are invalidated after relevant writes.

## Example

Get an access token by completing the OAuth flow against the authorization server published at
`/.well-known/oauth-authorization-server`, then:

```bash
curl -sS -X POST https://admin.gettravelvisa.com/api/mcp \
  -H "Authorization: Bearer $MCP_OAUTH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

```bash
curl -sS -X POST https://admin.gettravelvisa.com/api/mcp \
  -H "Authorization: Bearer $MCP_OAUTH_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc":"2.0","id":2,"method":"tools/call",
    "params":{
      "name":"update_visa_type",
      "arguments":{"id":12,"fee":150,"currency":"USD"}
    }
  }'
```

## Schema note

This PR adds **no** database migrations. Pending-revision tables and the Approvals UI were removed from scope. HAZ-89 (#170) can keep migration `0004` (no renumber to 0006 for this PR).

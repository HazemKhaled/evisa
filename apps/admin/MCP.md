# evisa-admin MCP

Authenticated MCP server for AI agents to manage admin entities on the admin Worker. Writes apply **immediately** (no draft/revision/approval queue).

- **URL:** `https://admin.gettravelvisa.com/api/mcp`
- **Transport:** Streamable HTTP (JSON-RPC 2.0 over `POST`)
- **Health:** `GET /api/mcp` → `{ status: "ok" }` (no auth). `Accept: text/event-stream` → `405`.

The public website MCP at `https://www.gettravelvisa.com/api/mcp` stays read-only and separate.

## Auth (Clerk M2M)

All `POST /api/mcp` calls require a Clerk **machine-to-machine** Bearer token.

```http
Authorization: Bearer <clerk_m2m_token>
```

Server env:

| Variable                  | Purpose                                                                       |
| ------------------------- | ----------------------------------------------------------------------------- |
| `CLERK_SECRET_KEY`        | Required. Missing → MCP returns **401** (fail closed).                        |
| `MCP_ALLOWED_MACHINE_IDS` | Comma-separated Clerk machine IDs allowed to call tools. Empty → fail closed. |

Without a valid allowlisted M2M token, `POST /api/mcp` returns **401**.

`/api/mcp` runs through Clerk middleware so M2M `auth()` works, but session `protect()` is skipped (route-level `requireMachineAuth`). `/api/health` stays matcher-excluded and returns `{ status: "ok" }` only.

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
  "machineId": "mch_...",
  "tool": "update_country",
  "entity": "country",
  "id": "JP",
  "result": "ok"
}
```

Public blog / destination / visa caches are invalidated after relevant writes.

## Example

```bash
curl -sS -X POST https://admin.gettravelvisa.com/api/mcp \
  -H "Authorization: Bearer $M2M_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

```bash
curl -sS -X POST https://admin.gettravelvisa.com/api/mcp \
  -H "Authorization: Bearer $M2M_TOKEN" \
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

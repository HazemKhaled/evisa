# evisa-admin MCP

Authenticated MCP server for AI agents (e.g. Multica Publisher) to manage blog content through the admin Worker. Nothing goes live without a human approval on `/approvals`.

## Endpoint

- **URL:** `https://admin.gettravelvisa.com/api/mcp`
- **Transport:** Streamable HTTP (JSON-RPC 2.0 over `POST`)
- **Health:** `GET /api/mcp` → `{ status: "ok" }` (no auth required for health)

The public website MCP at `https://www.gettravelvisa.com/api/mcp` stays read-only and separate.

## Auth (Clerk M2M)

All `POST /api/mcp` calls require a Clerk **machine-to-machine** Bearer token.

```http
Authorization: Bearer <opaque_m2m_token>
```

### Machines

| Machine           | Role                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| **GTV Admin API** | Receiver (this admin Worker). Set its machine secret as `CLERK_MACHINE_SECRET_KEY` on the admin Worker. |
| **GTV Publisher** | Client (Multica / Alaa). Mints tokens and calls the MCP. Scope it so it may call GTV Admin API.         |

Prefer **opaque** (revocable) tokens. Create tokens with the Publisher machine secret via Clerk Dashboard or `clerkClient.m2m.createToken()`.

Without a valid M2M token, `POST /api/mcp` returns **401**.

Human session cookies are **not** accepted for MCP. The Approvals UI remains available for humans (`requireAdminAuth`). Publisher-machine MCP may also `publish_post` / `unpublish_post` after an explicit `approved_by` (policy: only after an "Approved by Alaa" comment).

## Tools

Exact tool list from `tools/list`:

### Read

| Tool              | Description                                              |
| ----------------- | -------------------------------------------------------- |
| `list_blog_posts` | Filters: `locale`, `tag`, `published`, `search`, `limit` |
| `get_blog_post`   | All locales / i18n fields (`id` or `slug`)               |
| `list_tags`       | All blog tags                                            |
| `get_country`     | Read-only country + i18n by ISO alpha-2 `code`           |
| `get_visa_type`   | Read-only visa type + i18n by `id`                       |

### Write (drafts / proposals)

| Tool                               | Description                                                 |
| ---------------------------------- | ----------------------------------------------------------- |
| `create_blog_draft`                | Creates a post with `isPublished=false` (forced)            |
| `update_blog_draft`                | Updates unpublished drafts only                             |
| `propose_change_to_published_post` | Stores a pending revision; **does not** change the live row |
| `get_preview_url`                  | Public / admin URL hints                                    |

### Publish (Publisher machine only)

| Tool             | Description                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `publish_post`   | Draft → published, or apply pending revision(s). Required `approved_by`. Optional `locale` / `revisionId`. |
| `unpublish_post` | Sets `isPublished=false` (rollback). Required `approved_by`. Does **not** delete.                          |

Restricted to machine ids in `MCP_PUBLISHER_MACHINE_IDS` (falls back to `MCP_ALLOWED_MACHINE_IDS`). There is **no** delete tool and **no** create-country tool.

### Country / visa (Publisher only; pending revisions)

| Tool                                                   | Description                                                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `propose_change_to_country`                            | Pending country content/i18n revision (live unchanged)                                                                       |
| `propose_change_to_visa_type`                          | Pending visa-type revision (fees, processing, requirements, documents, validity alias, sourceUrl/checkedAt recorded in diff) |
| `create_visa_type_draft`                               | Create inactive visa-type draft (`isActive=false`)                                                                           |
| `publish_country_revision`                             | Apply pending country revision(s); required `approved_by`                                                                    |
| `publish_visa_revision`                                | Apply pending visa revision(s) or activate draft; required `approved_by`                                                     |
| `rollback_country_revision` / `rollback_visa_revision` | Restore `before` values from an approved revision                                                                            |

Migration: `0005_country_visa_pending_revisions`.

## Approval queue

1. MCP drafts appear under **Approvals → Pending drafts**. Approve publishes; Reject soft-deletes.
2. Changes to live posts appear under **Approvals → Pending revisions** with a field diff. Approve applies the change set; Reject discards it.

Open: `https://admin.gettravelvisa.com/approvals` (signed-in human session required).

## Connect a client

Example `initialize` + `tools/list`:

```bash
TOKEN="<m2m_token>"

curl -sS -X POST https://admin.gettravelvisa.com/api/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize"}'

curl -sS -X POST https://admin.gettravelvisa.com/api/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'
```

Example draft create:

```bash
curl -sS -X POST https://admin.gettravelvisa.com/api/mcp \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc":"2.0",
    "id":3,
    "method":"tools/call",
    "params":{
      "name":"create_blog_draft",
      "arguments":{
        "slug":"example-draft",
        "author":"Publisher",
        "i18n":[{
          "locale":"en",
          "title":"Example",
          "description":"Desc",
          "content":"Body"
        }]
      }
    }
  }'
```

## Cloudflare Preview

Workers Previews do **not** inherit production secrets. For a working admin Preview (Approvals UI + MCP POST), set Preview Base secrets once:

```bash
npx wrangler preview base-config secret put CLERK_SECRET_KEY
npx wrangler preview base-config secret put DATABASE_URL
# plus NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY as a Preview Base var if not already inlined at build
```

Missing `CLERK_SECRET_KEY` **fails closed (503)** unless `ADMIN_ALLOW_UNAUTHENTICATED_PREVIEW=true` (set only under `wrangler.jsonc` → `previews.vars`). Production must never set that flag.

`/api/mcp` runs through Clerk middleware so M2M `auth()` works, but session `protect()` is skipped (route-level `requireMachineAuth`). `/api/health` stays matcher-excluded and returns `{ status: "ok" }` only (no secret presence flags).

## Audit & AI

- Each tool call logs `actor` (machine id), tool name, target ids, and result. Tokens are never logged.
- **Required** allowlist: set `MCP_ALLOWED_MACHINE_IDS` (comma-separated Clerk machine ids) on the admin Worker. MCP POST fails closed when unset.
- Publish tools: set `MCP_PUBLISHER_MACHINE_IDS` to the GTV Publisher machine id (falls back to `MCP_ALLOWED_MACHINE_IDS`). Audit logs include `approvedBy`, `actor` (machine id), and timestamp.
- Workers AI is not bound yet (keeps Cloudflare Preview URLs stable). If a future MCP tool needs LLM/embeddings, add the `AI` binding and use Workers AI only — no external LLM API keys.

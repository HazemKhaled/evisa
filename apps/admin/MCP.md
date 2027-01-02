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

## Entities

| Entity                       | Tools                                                                                                                                                                 |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Countries                    | `list_countries`, `get_country`, `create_country`, `update_country`, `delete_country`                                                                                 |
| Visa types                   | `list_visa_types`, `get_visa_type`, `create_visa_type`, `update_visa_type`, `delete_visa_type`                                                                        |
| Eligibility (passport rules) | `list_eligibility`, `get_eligibility`, `create_eligibility`, `bulk_create_eligibility`, `update_eligibility`, `delete_eligibility`                                    |
| Blog posts                   | `list_blog_posts`, `get_blog_post`, `create_blog_post`, `update_blog_post`, `upsert_blog_post_locale`, `publish_blog_post`, `unpublish_blog_post`, `delete_blog_post` |
| Tags (categories)            | `list_tags`, `get_tag`, `create_tag`, `update_tag`                                                                                                                    |
| Cache                        | `revalidate_paths`, `flush_all_caches`                                                                                                                                |

## Deleting: retire, never erase

There are delete tools, and every one of them is a **soft delete**: it sets `deletedAt` and `updatedAt`
and nothing else. No tool removes a row, and there is no restore tool.

This is deliberate, and it is the one place where the MCP had to grow when the admin panel was
deleted. The panel could retire a country, a visa type, an eligibility rule or a blog post; the MCP
could not, and an update that clears `isActive` is not the same thing: the record stays in every
query, it keeps its i18n rows, and nothing tells the public site to drop it. So the four delete tools
came in with the panel's removal rather than being lost with it.

What each one does:

- `delete_country` (`code`), `delete_visa_type` (`id`), `delete_blog_post` (`id`) retire a single
  record and invalidate exactly what the panel's action invalidated, plus, for a blog post, the
  purge of that post's own page.
- `delete_eligibility` takes `ids: number[]` so one call covers a single rule and a bulk retirement
  alike. It reports `deleted`, the ids it retired, and `missing` for ids that are unknown or already
  retired.
- `bulk_create_eligibility` is the counterpart of the panel's Bulk Create dialog: one rule applied to
  many passport countries, written in chunks that stay under D1's bound-parameter cap, with one cache
  invalidation instead of one per row.

Because nothing is erased, a retired code cannot be reused: `create_country` will fail on the primary
key. Decide carefully before retiring, and if a record was retired by mistake, the fix is a data
migration, not a tool call.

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

Public blog / destination / visa caches are invalidated before a write returns,
with two exceptions listed at the end of this section.

Every write expires the tags and route paths its data feeds
(`invalidatePublicBlog`, `invalidatePublicDestinations`,
`invalidatePublicVisaTypes`); that is what refreshes the data entries behind
the list and detail pages. A blog post write also expires the page tag for the
post's path in every published locale, which is what invalidates a page that
was cached as a 404 before the post was published, or cached with an older
render: the next request re-renders it.

A failed invalidation does not fail the write. When the website does not
confirm the purge, the response carries `cachePurgeFailed: true` and
`cachePurgeError` with the reason, and the write still reports `ok: true`. A
caller that sees those fields should retry the purge (or call
`revalidate_public_paths`) instead of assuming the public site has moved on:
the previous page, including a cached 404, can keep being served until a purge
lands.

Two exceptions:

- Destination and visa type writes do not purge page entries. A destination
  page that is already cached, including one cached as a 404, keeps its entry
  until it expires or `revalidate_public_paths` purges it.
- `approve_visa_eligibility_proposal` writes the eligibility row and returns
  without expiring any cache. The public site caches eligibility for 24 hours
  under the `visas` tag, so after approving a proposal that has to reach the
  site, call `revalidate_public_paths` with the affected path (for example
  `/en/d/<destination>`) and `tags: ["visas"]`; the call requires at least one
  path, a tag on its own is rejected.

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

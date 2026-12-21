# GetTravelVisa admin worker (headless)

**This app is intentionally headless.** It has no pages, no UI and no server actions. It exists to
serve the admin MCP endpoint and nothing else.

## Why

The owner does not use an admin UI, and the MCP covers everything it did: every country, visa type,
eligibility rule, blog post and tag is created and updated through MCP tools. Keeping a second
front end meant maintaining two implementations of the same writes, so the UI was deleted instead of
left to rot.

**A future admin is rebuilt from scratch on the design system (`@repo/ui`).** It is not restored
from git history: the old panel predates the current design system, and its dialogs, tables and
forms are not the pattern we want to bring back.

## What this worker serves

| Route                                         | Purpose                                                        |
| --------------------------------------------- | -------------------------------------------------------------- |
| `POST /api/mcp`                               | The MCP endpoint (JSON-RPC 2.0). Clerk OAuth access token only. |
| `GET /api/mcp`                                | Status read for an authenticated client.                       |
| `GET /.well-known/oauth-protected-resource`   | MCP resource metadata.                                         |
| `GET /.well-known/oauth-authorization-server` | MCP authorization-server metadata.                             |
| `GET /api/health`                             | Liveness probe. No Clerk involvement.                          |

Everything else answers **404** from `src/middleware.ts`. See [`MCP.md`](./MCP.md) for the endpoint
contract, auth, the tool list and the audit format.

There is no static token: a client completes Clerk OAuth and the access token's audience must be
`https://admin.gettravelvisa.com/api/mcp` (`MCP_RESOURCE_URL`).

## Where the logic lives now

| Concern                         | File                                               |
| ------------------------------- | -------------------------------------------------- |
| Tool definitions (JSON schema)  | `src/lib/mcp/tool-defs.ts`                         |
| Tool implementations (writes)   | `src/lib/mcp/tools.ts`                             |
| OAuth audience and scopes       | `src/lib/mcp/oauth.ts`                             |
| Audit log line per tool call    | `src/lib/mcp/audit.ts`                             |
| Public-site cache invalidation  | `src/lib/public-site-cache.ts`                     |
| Visa eligibility proposals      | `src/lib/visa-proposals.ts`                        |
| Daily eligibility ingest (cron) | `src/worker.ts` (03:10 UTC, from `wrangler.jsonc`) |

The MCP tools call `@repo/database` directly. They never depended on the deleted server actions in
`src/actions/`, which is why the UI could go without touching a single tool.

## Notes for whoever touches this next

- Adding a page? Then Clerk session protection has to come back to `src/middleware.ts` first. It is
  deliberately gone: `auth.protect()` on an app with no pages only redirects to a sign-in screen
  with nowhere to return to.
- The public site's ISR cache is invalidated from here. `apps/admin/wrangler.jsonc` and
  `apps/website/wrangler.jsonc` bind the same `NEXT_TAG_CACHE_D1` database, so a publish through MCP
  marks the live site stale. Do not point the two at different caches.
- Deletes are retirements. `delete_country`, `delete_visa_type`, `delete_blog_post` and
  `delete_eligibility` set `deletedAt` and never remove a row, and there is no restore tool, so a
  retired country code cannot be reused. That is on purpose: the panel could retire a record, an
  update that clears `isActive` is not the same thing, and hard deletes are not something an agent
  should be able to reach.

## Commands

```bash
pnpm dev          # next dev on :3001 (route handlers only)
pnpm build        # next build
pnpm type-check   # tsc --noEmit
pnpm lint         # eslint
pnpm test         # jest
pnpm deploy       # migrations check + opennextjs-cloudflare build + deploy
```

Environment: `CLERK_SECRET_KEY` is required (MCP answers 401 without it), `MCP_RESOURCE_URL` is
optional. See `.env.example`.

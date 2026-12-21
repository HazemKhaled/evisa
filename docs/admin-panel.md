# Admin worker (headless)

**Last Updated**: December 2026
**Status**: Headless, production deployed

`apps/admin` is a headless worker. It serves the admin MCP endpoint and nothing else: no pages, no
UI, no server actions.

- **URL**: `https://admin.gettravelvisa.com` (worker `gtv-admin`)
- **Served routes**: `POST /api/mcp`, `GET /api/mcp`, `/.well-known/oauth-protected-resource`,
  `/.well-known/oauth-authorization-server`, `GET /api/health`. Everything else is a 404.
- **Auth**: Clerk OAuth access token, audience `https://admin.gettravelvisa.com/api/mcp`
- **Deployment**: Cloudflare Workers via OpenNext.js

## Why there is no UI

The admin panel UI was deleted in December 2026. The owner does not use it, and the MCP covers
everything it did, so the panel was a second implementation of the same writes with no user. A
future admin is rebuilt from scratch on the design system (`@repo/ui`), not restored from history.

The full endpoint contract, tool list and audit format live in
[`apps/admin/MCP.md`](../apps/admin/MCP.md). Setup, commands and the map of where the logic lives
are in [`apps/admin/README.md`](../apps/admin/README.md).

## Operations

- **Migrations**: the deploy script refuses to run with pending migrations
  (`packages/database/scripts/check-pending-migrations.mjs`).
- **Cron**: `10 3 * * *` UTC (06:10 Asia/Riyadh) runs the visa eligibility ingest from
  `apps/admin/src/worker.ts`.
- **Cache**: every MCP write invalidates the public site's ISR entries through the shared
  `NEXT_TAG_CACHE_D1` D1 database.
- **Secrets**: `CLERK_SECRET_KEY`, plus the optional `MCP_RESOURCE_URL` and `CACHE_PURGE_SECRET`.
- **Sentry**: server and edge only (there is no browser bundle).

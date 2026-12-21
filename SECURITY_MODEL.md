# Threat model — HazemKhaled/evisa (GetTravelVisa.com)

## System overview

PNPM monorepo with two Next.js 16 apps deployed to Cloudflare Workers via OpenNext, sharing one Cloudflare D1 database (Drizzle ORM, `packages/database/src/connection.ts`, Workers binding `DB`).

## Components

| Name               | Code                                                                                | Notes                                                                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Website**        | `apps/website/src/app/**` (pages, `[locale]`, sitemaps, `middleware.ts`)            | Public, unauthenticated; `gettravelvisa.com` (worker `gtv`). Renders catalog + blog (markdown, JSON-LD).                                                            |
| **Public API**     | `apps/website/src/app/api/**`, `.well-known/**`, `apps/website/src/lib/services/**` | `/api/search`, `/api/eligibility`, `/api/mcp` (JSON-RPC tools), `/api/markdown-negotiation` (same-origin fetch, forwards cookies), `/api/health`. Read-only.        |
| **Admin**          | `apps/admin/src/**` (MCP route in `src/app/api/mcp/*`, `src/lib/mcp/*`, `middleware.ts`, `worker.ts`) | `admin.gettravelvisa.com` (worker `gtv-admin`); headless — no pages, no server actions. MCP read/write tools for countries, visa types, eligibility, blog posts, tags; invalidates public cache (`lib/public-site-cache.ts`). |
| **Auth**           | `packages/auth/**`, `apps/admin/src/middleware.ts`, `apps/admin/src/app/api/mcp/*`   | Clerk. The MCP route verifies an OAuth access token with `clerkInstrumentHandler` (audience + scopes); `middleware.ts` runs `clerkMiddleware()` for request context only and protects no route. |
| **Database**       | `packages/database/**`, `apps/website/migrations`                                   | Drizzle schema, seeds, migrations; Cloudflare D1 (SQLite).                                                                                                          |
| **Infrastructure** | `apps/*/wrangler.jsonc`, `apps/*/open-next.config.ts`, `.github/workflows/**`       | Workers, shared D1 tag cache `gtv-opennext-cache`, R2 incremental cache, preview URLs enabled with separate preview D1/R2. CI only runs checks; deploys are manual. |

## Trust boundaries & entry points

- Internet → Website / Public API: anyone, no auth.
- Internet → Admin: Clerk OAuth on `/api/mcp` only. **User: sign-up is disabled; only the owner and invited team members have accounts.** The MCP route verifies the token before any tool runs; there are no server actions or pages left to reach.
- Admin worker → shared D1 tag cache → Website cache (cross-worker invalidation).
- Workers → Cloudflare D1 (binding), Sentry, GTM, Jitsu (client-side).

## Assets (user: all matter equally)

- Admin access and Clerk credentials (`CLERK_SECRET_KEY`). The D1 `DB` binding is granted by the Worker configuration, not a connection string.
- Integrity of visa/eligibility data — wrong information harms travelers.
- Site availability and SEO (metadata, sitemaps, JSON-LD, cache correctness).
- Blog content integrity (stored content rendered on the public site).

## Attacker profiles

- **Anonymous internet user** (primary): hits public pages and APIs, and can POST directly to admin server actions/endpoints without a session.
- **Admin users**: per user, only the owner and invited team (sign-up disabled) — trusted; findings that need an outside attacker to hold an admin Clerk account are lower risk.
- Supply chain / CI: third-party GitHub Actions and npm deps (Dependabot configured).

## Existing controls

- Clerk session on admin write actions (`requireAdminAuth`).
- Same-origin check on `/api/markdown-negotiation`.
- JSON-LD rendered via `JSON.stringify` (check `</script>` escaping).
- Separate preview D1/R2 bindings to keep previews off production cache.
- `global_fetch_strictly_public` compatibility flag on both workers.

## Out of scope / accepted risk (user)

- DoS and missing rate limiting on the anonymous public read APIs: they answer without a credential, including `POST /api/mcp`, whose JSON-RPC tools run database queries on each call. The cache-purge route is the only public endpoint that authenticates, with a constant-time bearer check against `CACHE_PURGE_SECRET`.
- Disclosure of public catalog data (countries, visa types, eligibility, published blog posts) — it is public anyway.

## Known weaknesses

- Any valid Clerk OAuth token with this endpoint's audience can call every MCP tool: there is no per-user role check, so access rests on Clerk account issuance (sign-up disabled, invited accounts only).
- Formerly: admin read server actions (`get*` in `src/actions/*`) skipped `requireAdminAuth()`, so anonymous users could read drafts, unpublished posts and soft-deleted rows. Those actions were deleted in December 2026 along with the admin UI; this is closed by removal.

## Open questions

- Is sign-up also disabled for Clerk preview/dev instances used by preview URLs?

# 8. Epic 3: Post-Application Thank-You Page and Email Follow-Up Flow

## Epic Goal

Capture the traveler's identity and re-open the revenue path at the exact moment they leave the platform to apply with an affiliate partner, then follow up by email in their language until they return to finish, convert on an upsell, or opt out.

## Problem and Opportunity

GetTravelVisa.com is an affiliate-routing platform: the application itself happens on the partner site (iVisa, Veeza Portal, Airalo), not here. Today the affiliate CTA click — the highest-intent moment we ever own — is a dead end:

- **No identity capture.** The user leaves, we have no email, no way to follow up.
- **The eSIM offer only exists pre-click.** A traveler who just committed to a visa application is the single best eSIM (Airalo) audience we will ever have, and we show them nothing at that moment.
- **No return path.** If the user abandons the partner application, we never bring them back.

We cannot observe the partner-side application — there is no postback integration. The one moment we control is the click-out. This epic converts the click-out from a hand-off into a hand-shake: a first-party thank-you page that confirms the next step, captures email with consent, upsells the eSIM, and anchors a localized D0/D2/D7 email sequence.

## Product Decisions

| # | Decision | Rationale |
| --- | --- | --- |
| PD1 | Primary affiliate CTAs (visa detail page, passport page) route through a first-party thank-you page that opens in a new tab; the page's primary CTA continues to the partner. | `[ASSUMPTION]` No partner return-postback exists or is planned, so the click-out intercept is the only reliable trigger point we own. |
| PD2 | Email capture on the page is optional and never gates the "Continue to partner" CTA. | The partner click-out is the primary conversion; the page must protect it, not tax it. |
| PD3 | The partner URL is always recomputed server-side from context params — never accepted from a query string. | Open-redirect prevention; reuses `getAffiliateCtaUrl` routing logic. |
| PD4 | eSIM (Airalo) is the primary upsell for every lead; one fallback visa partner appears below the fold as a comparison card when one exists. | eSIM is universally relevant to the traveler; the fallback visa partner captures users who bounce off the primary partner. `[ASSUMPTION]` Cannibalization risk is acceptable below the fold — measure `thankyou_upsell_click` divert rate. |
| PD5 | Follow-up sequence is D0 (on consent), D2, D7 — maximum 3 emails per lead, then stop. | Smallest sequence that validates the assumption that email brings users back, without spam exposure. |
| PD6 | The page is transactional: `noindex`, excluded from the sitemap, no page-level JSON-LD, no canonical. | It has zero search value; AGENTS.md SEO rules for new pages are satisfied by documenting this intentional exclusion. |
| PD7 | No auto-redirect timer in v1; the continue CTA is manual and above the fold. | `[ASSUMPTION]` Auto-redirect risks a jarring UX and double-counted events; it is a backlog experiment after baseline funnel data exists. |

## Success Metrics

- **Click-out protection:** ≥ 85% of `thankyou_view` events progress to `thankyou_continue_click` (the partner CTA must not become a leak).
- **Email capture rate:** ≥ 25% of `thankyou_view` → `thankyou_email_submit` `[ASSUMPTION: target to validate]`.
- **eSIM upsell CTR:** ≥ 5% of `thankyou_view` → `thankyou_upsell_click` (partner=airalo).
- **Email engagement:** D0 open rate ≥ 40%, D2 ≥ 25%, unsubscribe ≤ 2% per sequence `[ASSUMPTION: targets to validate]`.
- **Return traffic:** ≥ 5% of email recipients return to the site with `utm_campaign=application-reminder` within 14 days.

## Requirements

Functional requirements are epic-scoped (`E3-FRn`) to avoid collisions with the main PRD's FR numbering.

- **E3-FR1**: The platform shall render a localized thank-you page at `/[locale]/thank-you` for all 8 supported languages with full RTL support, accepting context via query parameters: `dest` (ISO-2 destination), `passport` (ISO-2, optional), `visa` (visa type, optional), `partner` (partner slug, optional), `src` (source page, optional). Missing or unknown parameters shall render a generic variant (never a 404 or error).
- **E3-FR2**: The partner URL on the page shall be recomputed server-side via `getAffiliateCtaUrl` from the context parameters. Any `partner_url`-style query parameter shall be ignored (open-redirect guard). An unknown partner slug falls back to the default routing logic (eligibility-based).
- **E3-FR3**: The page shall present, in order: (1) confirmation copy naming the destination, visa type and partner; (2) the primary "Continue with {partner}" CTA above the fold, navigating the same tab to the partner URL with `dns-prefetch`/`preconnect` hints; (3) an optional email capture form (email + consent checkbox + submit); (4) the eSIM upsell card (Airalo, destination-aware) below the email form; (5) a fallback visa-partner comparison card below the fold, rendered only when `getAffiliatePartnersForVisaType` returns a fallback partner for the given visa type context.
- **E3-FR4**: Every CTA and card on the page shall fire analytics events through the existing affiliate-click push pattern (Jitsu + GTM dataLayer): `thankyou_view`, `thankyou_continue_click`, `thankyou_email_submit`, `thankyou_upsell_click` (with `partner` property), carrying the same context payload as `pushAffiliateClick` plus `source: "thank-you-page"`.
- **E3-FR5**: The email capture form shall validate input with the existing `isValidEmail` util, require an explicit consent checkbox, and persist an application lead (email lowercased, locale, destination, passport, visa type, partner slug, source page, consent timestamp/IP/user-agent) via a zod-validated Server Action following the documented backend architecture pattern. Duplicate handling: an existing active lead has its context updated without re-triggering the D0 email; a previously unsubscribed email stays unsubscribed and the page shows the already-subscribed copy.
- **E3-FR6**: On lead creation the system shall schedule exactly three localized emails in an outbox: `application-checklist` (immediately), `application-reminder` (+48h), `esim-offer` (+168h), each with the lead's locale and a per-lead unsubscribe token. Delivery shall be idempotent (unique per lead + template), respect unsubscribed status at send time, and stop permanently after the third email.
- **E3-FR7**: Every email shall render its subject, HTML and plain-text bodies from the shared `thank-you-page` translation namespace (`email.*` keys) in the lead's locale, carry a one-click localized unsubscribe link, `List-Unsubscribe` headers, and UTM parameters (`utm_campaign=application-reminder`, `utm_content=d0|d2|d7`, `utm_source=gettravelvisa`, `utm_medium=email`).
- **E3-FR8**: A localized unsubscribe page at `/[locale]/unsubscribe?token={token}` shall validate the token, set the lead to unsubscribed, cancel all pending outbox emails for that lead, and render a confirmation in the requested locale. The page is `noindex` and excluded from the sitemap.
- **E3-FR9**: All new user-facing strings — page copy, consent text, email subjects, email bodies, unsubscribe confirmations — shall live in a new `thank-you-page` namespace file added to all 8 locale folders (`public/locales/{lang}/thank-you-page.json`). No hardcoded strings anywhere (AGENTS.md rule).
- **E3-FR10**: The thank-you page and unsubscribe page shall be marked `noindex, follow` via robots meta, shall NOT be added to `src/app/sitemap.ts`, shall emit no page-level JSON-LD (sitewide layout JSON-LD only), and shall carry no canonical tag.

Non-functional requirements:

- **E3-NFR1**: The thank-you page shall be a fast static-first route (no blocking third-party calls) so the click-out path stays sub-second on Cloudflare Workers.
- **E3-NFR2**: Lead and outbox data shall follow existing Drizzle schema conventions: `serial` PKs, `created_at`/`updated_at` timestamps, `deleted_at` soft-delete flags, Drizzle migrations (`pnpm db:generate`), and typed service-layer queries with `unstable_cache` where reads allow.
- **E3-NFR3**: No PII (emails, IPs) in application logs; failures surface through Sentry per the existing integration.
- **E3-NFR4**: The email provider credentials shall live only in environment configuration (`docs/ui-architecture/10-environment-configuration.md` pattern); a missing configuration shall degrade gracefully (outbox rows remain pending, warning logged, site unaffected).

## Compatibility Requirements

- **E3-CR1**: Existing affiliate CTAs without application context (homepage hero "Start Your Application") shall keep their current direct-to-partner behavior.
- **E3-CR2**: The visa detail page (`VisaTypeAffiliateCta`) and passport page application CTAs shall change only their `href` (through the thank-you page); their visual design, placement and `target="_blank"` behavior shall remain unchanged.
- **E3-CR3**: Database additions shall be additive migrations only; no changes to existing tables.

## Stories

### Story 3.1: Thank-You Handoff Page with Partner Continue and Upsells

As a **traveler who just clicked "Start Your Application"**,
I want **a clear confirmation of my next step with my travel essentials in one place**,
so that **I know exactly what happens next and can prepare before continuing to the partner**.

**Acceptance Criteria:**

1. Route `/[locale]/thank-you` renders for all 8 locales with RTL support; unknown or missing query parameters render the generic variant without errors.
2. Server-side recomputation of the partner URL from query context via `getAffiliateCtaUrl`; `partner_url`-style query params are ignored; unknown slugs fall back to default routing.
3. Primary CTA "Continue with {partner name}" above the fold, same-tab navigation, with `dns-prefetch`/`preconnect` hints to the partner domain, firing `thankyou_continue_click`.
4. eSIM upsell card (Airalo via `getAffiliateCtaUrl` with `partnerSlug: "airalo"`, destination-aware) firing `thankyou_upsell_click`.
5. Fallback visa-partner comparison card below the fold, rendered only when a fallback partner exists for the visa-type context; hidden otherwise.
6. All copy from the new `thank-you-page` namespace × 8 locales; no hardcoded strings.
7. SEO treatment per E3-FR10: noindex meta, absent from sitemap, no page JSON-LD, no canonical.
8. Analytics events of E3-FR4 implemented and visible in Jitsu/GTM.

**Integration Verification:**

- IV1: Homepage hero CTA still links directly to the partner (E3-CR1).
- IV2: Visa detail page CTA opens the thank-you page in a new tab; passport page CTA behaves identically.
- IV3: RTL (Arabic) layout mirrors correctly; LTR locales unchanged.

### Story 3.2: Email Capture and Lead Storage

As a **traveler about to apply**,
I want **optional application reminders by email**,
so that **I get a checklist and gentle nudges without creating an account**.

**Acceptance Criteria:**

1. Email form (input + consent checkbox + submit) with `isValidEmail` validation and accessible inline errors (`aria-describedby`, `role="alert"`) per the documented accessibility pattern.
2. Zod-validated Server Action upserts `application_leads` (additive Drizzle migration; schema per NFR2 conventions and E3-FR5 field list).
3. Dedupe per E3-FR5: active lead → context update, no duplicate D0; unsubscribed → stays unsubscribed, already-subscribed copy shown.
4. Consent checkbox is required; consent text from i18n; `consent_at`, `consent_ip`, `consent_user_agent` stored.
5. Submit failure shows a graceful error and never blocks the partner continue CTA; failures report to Sentry.
6. Jest coverage for the upsert service: dedupe, unsubscribe-wins, context update, consent metadata.

**Integration Verification:**

- IV1: Existing pages unaffected; migration is reversible.
- IV2: No email or IP appears in server logs (NFR3).

### Story 3.3: Email Delivery Infrastructure and Localized Templates

As a **subscriber**,
I want **the emails in my language with a working unsubscribe**,
so that **the flow feels trustworthy and compliant**.

**Acceptance Criteria:**

1. API-based email provider integrated per the Architect's recorded decision (see Handoffs); sending domain DNS (SPF/DKIM/DMARC) configured; from-address set.
2. Localized templates for `application-checklist`, `application-reminder`, `esim-offer` rendered server-side from `thank-you-page` `email.*` keys × 8 locales; RTL-safe HTML plus plain-text alternative; no hardcoded strings.
3. Every email carries the one-click localized unsubscribe link, `List-Unsubscribe` headers, and the E3-FR7 UTM parameters.
4. One `email_outbox` row per scheduled email with status transitions (`pending → sent | failed | cancelled`); unique `(lead_id, template_key)` idempotency; failures increment `attempts`, record `last_error`, alert Sentry after repeated attempts.
5. Unsubscribe route per E3-FR8 implemented with confirmation page in locale, `noindex`.
6. Missing provider configuration degrades gracefully (NFR4).

**Integration Verification:**

- IV1: Site builds and runs with provider env vars absent.
- IV2: Unsubscribed leads receive no further sends (verified in outbox state).

### Story 3.4: Follow-Up Sequence Scheduling and Monitoring

As the **growth owner**,
I want **the D0/D2/D7 sequence delivered on schedule with suppression respected**,
so that **leads get timely nudges without spam**.

**Acceptance Criteria:**

1. Lead creation schedules exactly three outbox rows: `now`, `+48h`, `+168h` (timestamptz).
2. Scheduled delivery worker (mechanism per Architect handoff) processes due `pending` rows, skipping leads whose status is `unsubscribed` at send time.
3. Sequence caps at three emails; unsubscribe cancels all pending rows immediately.
4. Sentry alerts on delivery-failure rate above 5% in 24h and on worker failures.
5. Jest coverage for scheduler logic: due-row selection, suppression, idempotency.

**Integration Verification:**

- IV1: Worker disabled locally by default via env flag; behavior documented.
- IV2: Production cron verified in staging before release.

## Architect Handoffs

My boundary: these are technical design decisions I do not make. The PRD constrains them; the Architect decides and records:

1. **Email provider**: must be API-based (Cloudflare Workers cannot SMTP) with template support, suppression handling and deliverability reputation. Candidate hypothesis: Resend. Final choice, account setup and DNS records belong to the Architect.
2. **Delivery scheduling mechanism**: Cloudflare Cron Trigger polling the outbox vs. delayed queue. Constraint: runs on the existing OpenNext/Workers deployment without new infrastructure if possible.
3. **Final schema DDL** for `application_leads` and `email_outbox` (field list and indexes are specified above; exact Drizzle definitions, migrations and any additional indexes are theirs).
4. **From-address and reply-to** for the sending domain (needs owner input; see Open Questions).

## Out of Scope (v1)

- Partner postback/completion tracking (observing whether the application actually completed on the partner site).
- A/B testing framework; auto-continue redirect timer (backlog experiment after baseline data).
- Admin panel UI for browsing leads/outbox (Drizzle Studio access is acceptable for v1).
- Newsletter integration, SMS/WhatsApp channels, win-back sequences beyond D7.
- Localization of email templates beyond the 8 supported languages.

## Assumptions

1. `[ASSUMPTION]` No partner return-postback exists or is planned; the click-out intercept is the only reliable trigger point (PD1).
2. `[ASSUMPTION]` "Post-application" from this platform's perspective means the click-out moment — we cannot observe partner-side completion.
3. `[ASSUMPTION]` Success-metric targets are hypotheses to validate against baseline data after launch.
4. `[ASSUMPTION]` The fallback partner comparison card below the fold does not materially cannibalize the primary partner click (PD4) — measure before keeping.

## Open Questions

1. From-address / reply-to for emails — owner input needed (affects deliverability setup).
2. Email provider account ownership and billing.
3. Should the fallback partner card respect `countryRestrictions` from the affiliate partner data before rendering?
4. Are D2/D7 the right intervals, or should D2 move earlier given visa processing urgency?

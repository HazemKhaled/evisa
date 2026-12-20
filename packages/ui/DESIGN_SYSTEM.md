# gettravelvisa · design system

Read this before writing any UI in this repo. It is the third file of three:

1. `packages/ui/src/styles/tokens.css` — the token values, imported by
   `packages/ui/src/globals.css`, which both apps import.
2. `packages/ui/src/system/` — the shared components (`ActionButton`, `StatusToken`, `SectionHead`,
   `PageHead`, `Stat`, `DataGap`, `PartnerNote`). `apps/website/src/components/system/` holds the two that
   are website-only (`AffiliateRow`, `AnswerPanel`), with the status vocabulary in
   `apps/website/src/lib/system/status.ts`.
3. This file — the rules those two cannot carry on their own.

`packages/ui/src/system/__tests__/design-system.test.ts` fails the build on a raw hex, a `text-[NNpx]`, a
third typeface, or a shadow or radius outside the token set. If that test blocks you, the answer is a token,
not an exception.

If a rule here and a habit from elsewhere disagree, this file wins. If this file is silent, do what the
existing components in `components/system/` do, not what another site does.

---

## 1. The business contract

**Affiliate is the only money path in v1.** No prices, no checkout, no payments, no document uploads, no PII.

- Every list of destinations ends in an action. There is no list of countries on this site that does not
  tell the traveller what they can do next.
- Every action says what it does: "Apply on iVisa", "Search flights". Never "Apply now", never "Learn more",
  never a bare arrow.
- **The customer comes first, the money second.** If the right thing for the traveller is a flight search we
  earn nothing from, that is the link. The commission never decides the action, only who pays for it.
- **The disclosure follows the money, not the page.** A monetised link carries `rel="sponsored nofollow"` and
  the page carries `PartnerNote`. A link that earns nothing carries neither: claiming a commission we do not
  get is a false statement on the page, and it is the kind of thing that gets a site reported.
- Links that leave the site: `target="_blank"`, `data-placement`, and — only when a partner pays —
  `rel="sponsored nofollow noopener"` with `data-partner`. Use `ActionButton`; do not hand-roll an `<a>`.
- Two pages carry most of the money: `/d/[destination]/p/[passport]` and `/d/[destination]/v/[visaType]`.
  The action goes above the fold on both. The hub and the passport page create the intent and hand off
  inside the row.
- A screen with no commercial job stays clean and is listed as such in §9. Do not add a CTA to `/about`
  to "balance" the site, and do not add one to `/d` because it feels empty.

## 2. Status is the product

Six statuses exist in the database (`visa-eligibility.ts`). Five carry an action; one does not.

| Status | Token label | Action | Partner | Live |
| --- | --- | --- | --- | --- |
| `visa_free` | Visa free | Search flights | none — plain link | **not monetised** |
| `on_arrival` | Visa on arrival | Search flights | none — plain link | **not monetised** |
| `eta` | e-Visa / ETA | Apply on iVisa | iVisa | yes |
| `required` | Visa required | Apply on iVisa | iVisa | yes |
| `unknown` | No data yet | Check on iVisa | iVisa | yes |
| `not_allowed` | Not allowed | — | — | n/a |

**Monetised today: `eta`, `required`, `unknown` — all through iVisa.** Not monetised: `visa_free` and
`on_arrival`, which get a working flight search anyway. `not_allowed` gets nothing. `isMonetised(status)` in
`lib/status.ts` is the only function that answers this question; a component must not decide it for itself.

- The mapping lives in `lib/system/status.ts` and nowhere else. Do not write a second `if (status === …)`
  in a component. A new partner is one field there.
- **`not_allowed` earns nothing on purpose.** Sending a refused traveller to a visa seller buys one click
  and loses the trust that makes the next click worth anything. The row shows the status; the destination
  page explains the alternatives.
- **`unknown` is not a refusal.** It is a neutral token and a check, never a red badge and never silence.
- **Flights is not wired as a partner, and the row does not wait for one.** `lib/services/affiliate-url.ts`
  knows iVisa, veezaportal and airalo only. A visa-free row still gets a real flight search, marked
  `data-monetised="false"`. When a flights partner is approved, set `partner: "flights"` on those two
  statuses: the label, the rel, the disclosure and the tracking all follow from that one field.

## 3. Colour

- **Roles only.** A component says `text-ink`, `bg-surface`, `border-line`, `bg-action`. A hex in a
  component is a bug. The role names are declared in `tokens.css` and resolve to the existing shadcn
  variables — there is one set of values, not two.
- **One action colour.** `--primary` is the only filled button on a screen. If two things are solid blue,
  one of them is wrong.
- **The action blue is never a status hue**, so a filled button always means "this leaves the site" and a
  tinted token always means "this is your status".
- **Contrast floor 4.5:1** at the size the text is actually set. The live site ships `#3080ff` on `#eff6ff`
  = 3.41:1, which fails; the token pair here is 6.70:1. Do not reintroduce the old pair.
- **Status = tint + dot + words.** Not a border, not a shadow, not a pill, not colour alone. It has to
  survive a black-and-white print and a colour-blind reader.
- **`--ink-faint` (#6b7688) is for 12px micro labels only.** It is 4.59:1; the old `#8a94a6` is 3.06:1 and
  is not text.
- No gradients on surfaces. No dark mode until `globals.css` is cleaned up (`.dark` is declared twice).

## 4. Type

- **Roles, not sizes.** `display / h1 / h2 / h3 / h4 / lead / body / small / micro`. A new screen picks a
  role. Nine sizes exist; do not add a tenth with `text-[27px]`.
- One `display` per page, one `h1` per page.
- **Leading and tracking are direction-aware tokens.** In RTL, tracking goes to 0 and leading opens up
  (1.04 → 1.22 at display, 1.55 → 1.75 at body). Never apply negative tracking to Arabic: it closes the
  joins and clips the descenders of ج ح ي. The live site does exactly that today.
- **`micro` is the only uppercase in the system**, and never more than three words. Uppercase Arabic does
  not exist; in RTL the token is weight 700 with no transform.
- **Numerals are Geist Mono** via `.tnum`: counts, ranks, days, percentages. Latin digits in every locale,
  Arabic included (`ar-SA-u-nu-latn`), because the same figure sits next to an ISO code and a URL slug.
- Two typefaces, no more: Cairo and Geist Mono. `.tnum` is `!important` only because `globals.css` sets
  `font-family: … !important` on `*`; delete that blanket rule and the `!important` here can go too.

## 5. Layout

- **Hairline rows, not cards.** A list of destinations is a table: 1px `--border` between records, 14px
  padding, no radius, no shadow. 199 cards is 199 times the noise for the same information.
- **Sections open with a hairline, a micro label and one sentence.** If a section cannot say what it is for
  in that sentence, it does not belong on the page.
- Measure: 62ch for a lead, 66ch for running text, never a full-width paragraph at 1280.
- Page width 1280 max, gutter 24 (16 on mobile), section rhythm 96 (56 on mobile). Tailwind's 4px scale is
  the unit for everything else.
- **Depth is a hairline or one lift.** Two shadows exist. No third.
- **One signature moment per screen.** Here it is the status bar on the passport panel: six statuses at
  their real share, one bar, no legend to decode. Everything else is type and hairlines.
- No animation of height, width or position. 120ms hover, 180ms panel, 280ms sheet, `cubic-bezier(.2,.6,.2,1)`.
  Never animate a number counting up: a count starting at zero delays the only answer the visitor came for.

## 6. Components

Seven in `packages/ui/src/system` (`ActionButton`, `StatusToken`, `SectionHead`, `PageHead`, `Stat`,
`DataGap`, `PartnerNote`), two in `apps/website/src/components/system` (`AffiliateRow`, `AnswerPanel`)
because they encode the website's routes and partners. All on the existing `@repo/ui` primitives;
`Button`/`Badge` stay the house primitives and these compose them rather than replacing them.
`StatusToken` takes a tone and a label, not a database status: the status vocabulary belongs to the app that
owns it, so the UI package never depends on the website.

- **The row has two targets at most**: the name (internal, the answer) and the action (external, the money).
  Never make the whole row one link: it swallows the action and hides where the click goes.
- **Mobile never drops the action.** Below 640px the row becomes two lines — flag, name, stay on the first;
  status token and action on the second, aligned to the name. This is the bug my own first render had.
- A row's action is `sm` size. A page's main action is `md`. One `md` solid button per screen.
- `Stat`: three of them, never four. `DataGap` for what we do not know, said out loud — 52 of Egypt's 199
  destinations have no record, and that is published, not hidden.
- Need a tenth component? Add it to `components/system/` first, with its rule written here.

## 7. RTL and Arabic

- `dir` comes from the locale layout. Use logical properties only: `ps-/pe-`, `ms-/me-`, `text-start/end`,
  `border-s/e`. A `pl-` or `left-` in a component is a bug.
- Icons that imply direction (arrows, chevrons) flip; icons that depict an object (plane, passport) do not.
  The external-link arrow does not flip: it means "leaves the site", not "right".
- Arabic is designed, not mirrored: real Arabic names, re-balanced framing, more leading, no tracking.
- 61 of 192 country names are still English in `countries_i18n` and Egypt is stored as "Egypt". That is the
  content sweep's job, not a component's — never patch a name in a component.

## 8. Accessibility

- 4.5:1 minimum for text, 3:1 for a UI boundary that carries meaning.
- Visible focus on everything: 2px ring, 2px offset, `--ring`.
- Status is never colour alone (dot + words).
- 44px minimum touch target on mobile; the row's action is 32px tall visually but sits in a 44px hit area
  when it is the only control on the line.
- Link text says where it goes: "Apply on iVisa", not "click here".
- `prefers-reduced-motion` is already honoured globally in `globals.css`; do not fight it.

## 9. The screens

| Route | The one question | Affiliate moment | Commercial |
| --- | --- | --- | --- |
| `/` | What is this site, and does it answer my question? | one: the checked destination's action | yes |
| `/passport` | Where can my passport take me? | every row | yes |
| `/passport/[iso]` | Where can this passport go, and how far? | every row | yes |
| `/d` | Which destinations do you cover? | none — a directory, not a decision | no |
| `/d/[destination]` | What does entering this country take? | one, inside "what it takes"; a flights strip | yes |
| `/d/[destination]/v/[visaType]` | What is this visa, what does it need, how long? | the main handoff | yes |
| `/d/[destination]/p/[passport]` | Can I, with this passport, enter here? | the action for that pair | yes, highest intent |
| `/d/[destination]/blog` | Context and advice for this destination | one contextual link at the end | no |
| `/blog`, `/blog/[slug]`, `/blog/t/[tag]`, `/blog/page/[n]` | What do I need to know before I go? | only where the post is about a visa | no |
| `/about`, `/contact`, `/privacy`, `/terms` | Who are you, how do I reach you? | none, and no CTA of any kind | no |

A new route is not finished until it appears in this table with its question, its affiliate moment, and
whether it is commercial.

## 10. Rejected in review

Pills for status · gradients · a third shadow · three or more accent colours · emoji flags · uppercase
Arabic · negative tracking in RTL · "Apply now" with no named destination · prices or a checkout ·
countdown timers or invented scarcity · a number that animates from zero · lorem ipsum · a hardcoded hex ·
a second typeface · a card where a row belongs · a CTA on a page that earns nothing · **a commission
disclosure next to a link that earns nothing** · a sponsored rel on a link that pays nobody.

## 11. Open items

1. **Flights partner** does not exist in the codebase. Two rows ship a plain search instead; the flip is
   one field in `lib/status.ts`.
2. **Arabic country names**: 61 of 192, plus "Egypt". Content sweep.
3. **Dead brand palette removed** in this PR: `@theme` defined `--color-primary-500: 217 91% 60%` without
   `hsl()` and `tailwind.config.ts` is not wired (no `@config`), so the scale was dead code used on one
   element. Do not reintroduce it.
4. **`.dark` is gone.** It was declared twice with different values and nothing used it. The role tokens make
   a real dark theme a single block when it is wanted.
5. **Blanket `font-family: … !important` on `*`** blocks every second typeface. Delete it, then drop the
   `!important` from `.tnum`.
6. **Reference tastes** are not yet chosen. When they are, only the `:root` block in
   `packages/ui/src/styles/tokens.css` changes —
   palette, type scale, leading, radius, motion. Components read roles, so none of them change. That is the
   point of the split.

## 12. Adding a screen

1. Name the one question it answers. Write it in §9 before writing JSX.
2. Decide its affiliate moment, or write "none" and why.
3. Pick the page shell: `PageHead` + sections that each open with `SectionHead`.
4. Build lists from `AffiliateRow`; never a bespoke row.
5. Every status comes from `StatusToken`; every action from `ActionButton`.
6. Add `PartnerNote` if anything on the page leaves the site.
7. Check 390px: the action must still be a real button, the numbers must still line up.
8. Check `ar`: tracking 0, leading open, logical properties, digits Latin.

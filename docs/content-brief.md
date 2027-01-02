# Article brief

This is the brief the content agents write to. It replaces the earlier template
that produced every article from one skeleton and a travel-marketing voice.

## What an article has to do

Answer the question in the title, in the reader's language, using facts a reader
can check. Everything else is optional.

## Structure

There is no required skeleton. Choose the shape the answer needs:

- A visa-requirements piece usually opens with the answer, then the routes
  (visa on arrival, eVisa, embassy visa), then fees, documents, and the steps.
- A comparison piece is a table plus the two or three differences that actually
  change someone's decision.
- A news or rule-change piece leads with what changed, from when, and who it
  applies to.
- A guide to a city or a season is organised by what a traveller does, in the
  order they do it.

Do **not** put a "Bottom Line Up Front" section, an FAQ and a sources block on
every article by default:

- **BLUF**: only when the piece has one decision to make and the reader needs it
  in the first two sentences. It is a paragraph, not a heading called "BLUF".
- **FAQ**: only for questions the article genuinely leaves open. Two to five
  questions. Never a FAQ that repeats the body.
- **Sources**: every article names its sources, but the shape is free. A short
  list at the end, a source named inline with a check date, or a table of
  official pages all work. What is not allowed is a claim with no source.

Two articles on the same topic should not read as the same article with the
nouns swapped.

## Voice

Write like a person who has read the official pages and is telling someone what
they need to know. Plain, specific, calm. No selling.

Banned in the guide set:

- "Picture this", "The Mountains Are Calling", and any second-person scene
  setting before the information arrives.
- Emoji in headings.
- "Pro tip", "Can't-miss", "hidden gem", "bucket list", "wanderlust".
- "Not just X, but Y" and "isn't just" constructions.
- "This guide" as a way to refer to the article you are writing.
- Em dashes beyond about one per 300 words.

## Facts

- Every claim gets a named source and the date it was checked. "Official pages,
  checked 2 January 2027" is a source. "According to reports" is not.
- Government sources beat aggregators. Where two sources disagree, say so and
  name both.
- Never invent a fee, a processing time, a form name or a date. If the official
  page does not state it, the article does not state it.
- Do not translate an English draft and call the result written. Each locale is
  written in that language, by someone reading the source in that language, and
  the headings and meta description are written, not carried over.

## Labels

Nothing internal reaches the page. The following must never appear in a title,
description or body:

`English version:`, `Deutsche Version:`, `<language> version:`, `Subtitle:`,
`Byline:`, `Meta description:`, `Meta-Beschreibung:`, `Localized primary
keyword:`, `Lokales Hauptkeyword:`, and their equivalents in the other locales.

The title is the article's title, the description is the article's description,
and the body starts with the article.

## The gate

`publish_blog_post` runs `apps/admin/src/lib/mcp/content-lint.ts` over all eight
locales. A locale whose text changed since the last publish must pass: leaked
labels, `;.`, em dashes over the cap, "not just", "This guide", a "Bottom Line
Up Front" heading, travel-marketing phrases, emoji headings, and paragraphs that
name no person, place, number or date. Locales you did not touch are reported in
the publish log instead of blocking, so a correction can go out while the rest
of an old article is still being cleaned. Drafts may fail the lint; publishing a
changed locale may not. `publish_blog_post` with `dryRun: true` returns the
report without publishing, which is how an old article gets cleaned
deliberately.

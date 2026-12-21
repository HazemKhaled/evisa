# Government-source verification batches

Each file is one batch of the top-30 destination verification pass: one row per
decision, carrying the official URL it was read from and the date it was read.

Only `correction` and `addition` rows become SQL. The other actions - `no
change`, `verified clean`, `unverifiable`, `decision`, `taxonomy question` - are
recorded so a later pass knows the destination was looked at and what was found,
and they must never be turned into statements.

Per batch, the shape is:

1. one migration under `drizzle/` with the batch's statements, in row order;
2. every statement guarded by the value the row held when it was read, so a
   re-run is a no-op and a newer edit is never overwritten;
3. `source_url` and `last_verified_at` set on every row a statement touches;
4. the batch file itself committed here, so the SQL can be traced back to the
   page it came from.

Destinations a batch marks blocked (unreadable or contradictory official pages)
must not be touched by any later batch until the block is lifted.

## Recorded without a change

Batch 4 (ES, NL, CH, GR, SG) found no differences at all. Its note is a standing
rule for later passes: about 30 visa_free rows per Schengen destination carry a
null stay length because those are EU/EEA/EFTA passports with freedom of
movement and no day limit. The null is correct there and must not be filled in.

## Batches with nothing to change

Batch 11 (the Balkans, and Pakistan's second pass) has no statements. Pakistan's
required rows verified clean against its online-visa table. The five Balkan
destinations are recorded unverified rather than clean: each publishes a decree or
an Albanian-language PDF rather than a list of nationalities, so there is nothing to
compare against yet.

-- 0028: what kind of source a row rests on, not only where it came from.
--
-- source_url and last_verified_at can only say "verified" or nothing, so with them
-- alone the badge has two states and the whole catalogue would either claim authority
-- verification or say nothing. Most rows are neither: they rest on the two community
-- datasets the ingest reads, and saying so is both true and more useful than silence.
--
-- source_kind is 'authority' for a row an editor read on a government page, and
-- 'aggregate' for a row the consensus ingest wrote from the two datasets.
-- source_urls carries the URLs: one for authority, both for aggregate.
--
-- Populated here:
--   * every row already carrying a source_url becomes 'authority', citing it;
--   * every active row the consensus ingest wrote - exactly the rows whose
--     last_updated falls in the December 2026 ingest runs - becomes 'aggregate',
--     citing both datasets, with last_verified_at left null. Its displayed date is
--     last_updated, which we already hold;
--   * everything else keeps both columns null. That includes the 25,701 rows still
--     carrying the archived Passport Index snapshot: they do not rest on the two live
--     datasets, so calling them aggregate would name sources that did not produce
--     them. They stay unverified until someone reads a page or the ingest rewrites
--     them.
--
-- No aggregate row carries a verification date, here or anywhere else.

ALTER TABLE `visa_eligibility` ADD `source_kind` text;--> statement-breakpoint
ALTER TABLE `visa_eligibility` ADD `source_urls` text;

UPDATE visa_eligibility
SET source_kind = 'authority', source_urls = json_array(source_url), updated_at = strftime('%s','now')
WHERE source_url IS NOT NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_kind = 'aggregate',
    source_urls = '["https://travelnow.info/open-data/visa-matrix.csv","https://riedel-david.github.io/Visa-requirements/all.json"]',
    updated_at = strftime('%s','now')
WHERE source_url IS NULL
  AND source_kind IS NULL
  AND last_updated >= strftime('%s','2026-12-01')
  AND is_active = 1 AND deleted_at IS NULL;

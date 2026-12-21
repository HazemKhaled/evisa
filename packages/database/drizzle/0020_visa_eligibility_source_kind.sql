-- 0020: what kind of source a row rests on, not only where it came from.
--
-- source_url and last_verified_at can only say "verified" or nothing, so with them
-- alone the badge has two states and the whole catalogue would either claim authority
-- verification or say nothing. Most rows are neither: they rest on the two community
-- datasets the ingest reads, and saying so is both true and more useful than silence.
--
-- source_kind is 'authority' for a row an editor read on a government page, and
-- 'aggregate' for a row the consensus ingest wrote from the two datasets.
-- source_urls carries the URLs: one for authority, both for aggregate. Both nullable:
-- a row with no source at all stays null rather than claiming either.
--
-- Schema only. Which rows get which kind is data and is written directly against the
-- database after this deploys.
ALTER TABLE `visa_eligibility` ADD `source_kind` text;--> statement-breakpoint
ALTER TABLE `visa_eligibility` ADD `source_urls` text;

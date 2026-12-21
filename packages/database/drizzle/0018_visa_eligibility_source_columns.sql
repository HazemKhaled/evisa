-- 0018: where a verified eligibility row came from, and when it was read.
--
-- The same pair the visa type records already carry, at row level: an official page
-- we read, and the date we read it. Nullable, because most rows are still
-- dataset-sourced and saying so is the point - a row with no source_url has not been
-- verified against a government page.
--
-- Not a replacement for visa_eligibility.last_updated, which tracks when the value
-- itself was observed by the ingest. These two say who checked it by hand.
--
-- Schema only. The rows that carry a source are written by the verification pass
-- directly against the database, not by a migration: data goes over the database,
-- migrations are for structure.
ALTER TABLE `visa_eligibility` ADD `source_url` text;--> statement-breakpoint
ALTER TABLE `visa_eligibility` ADD `last_verified_at` integer;

-- 0019: a validity window for a status that only holds for a period.
--
-- Some rules are dated: Azerbaijan's visa-free entry for Bahrain and Japan runs to a
-- decree's expiry, and Malaysia's exemption for India to a stated date. Storing the
-- status without its window means the row keeps asserting something that lapsed,
-- which is exactly the failure this pass exists to stop.
--
-- Both columns are nullable. Null means "not time-limited as far as we know", which
-- is the honest reading for every row we have not seen a decree for.
--
-- Schema only: the windows themselves are set directly against the database, and the
-- nightly ingest's handling of an expired window travels with the code in this pull
-- request, not with the data.
ALTER TABLE `visa_eligibility` ADD `valid_from` integer;--> statement-breakpoint
ALTER TABLE `visa_eligibility` ADD `valid_until` integer;

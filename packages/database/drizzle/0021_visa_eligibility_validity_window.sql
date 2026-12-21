-- 0021: a validity window for a status that only holds for a period.
--
-- Some rules are dated: Azerbaijan's visa-free entry for Bahrain and Japan runs to
-- a decree's expiry, and Malaysia's exemption for India to a stated date. Storing
-- the status without its window means the row keeps asserting something that
-- lapsed, which is exactly the failure this pass exists to stop.
--
-- Both columns are nullable. Null means "not time-limited as far as we know", which
-- is the honest reading for every row we have not seen a decree for.
--
-- The nightly ingest is meant to pick up rows whose valid_until has passed and put
-- them back in front of an editor rather than keep serving them. That behaviour is
-- not in this migration; it is the follow-up in the pull request.
ALTER TABLE `visa_eligibility` ADD `valid_from` integer;--> statement-breakpoint
ALTER TABLE `visa_eligibility` ADD `valid_until` integer;--> statement-breakpoint
UPDATE `visa_eligibility`
SET `valid_from` = strftime('%s','2026-08-01'), `valid_until` = strftime('%s','2027-08-01'),
    `updated_at` = strftime('%s','now')
WHERE `destination_code` = 'AZ' AND `passport_code` = 'BA' AND `eligibility_status` = 'visa_free';--> statement-breakpoint
UPDATE `visa_eligibility`
SET `valid_from` = strftime('%s','2026-07-01'), `valid_until` = strftime('%s','2027-07-01'),
    `updated_at` = strftime('%s','now')
WHERE `destination_code` = 'AZ' AND `passport_code` = 'JP' AND `eligibility_status` = 'visa_free';
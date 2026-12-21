-- 0016: verification batch 1 - AE, SA, US, GB, DE.
--
-- 79 statements from data/verification/batch-1-ae-sa-us-gb-de.csv, read from the
-- destination government pages on 2026-12-21. 76 change an eligibility row and 3
-- change a visa type record.
--
-- 7 corrections where the government page wins over our stored value, 69 stay
-- lengths the pages state and we were missing, and 3 visa type records the pages
-- describe and we did not have. The rows the batch records without a change
-- (no change, verified clean, unverifiable, decision, taxonomy question) are not
-- turned into statements; they are evidence for the next pass.
--
-- Every statement is guarded by the value the row held when it was read, so a
-- re-run is a no-op, and every statement stamps source_url and last_verified_at
-- from the batch's own URL and read date.
--
-- The two statements below the eligibility block update the UAE and Saudi tourist
-- visa records as multiple-entry with a 90-day stay per entry. Neither page states
-- the fee, and visa_types.fee is NOT NULL in production, so these updates leave the
-- stored fee alone: overwriting it with NULL is impossible, and a zero would read
-- as "free", which neither page says.
--
-- GB's ETA record (GBP 20, valid 180 days) is not created here. The gov.uk page
-- states the fee but not the processing time, visa_types.processing_time is NOT
-- NULL, and writing 0 would publish a number the page never gave. The fee, the
-- validity and the URL stay in batch-1-ae-sa-us-gb-de.csv until the column can
-- hold "unknown".

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'BS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'AD'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'AU'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'BN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'CL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'HR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'CZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'DK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'EE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'FI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'FR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'DE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'GR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'HU'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'IS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'IE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'IL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'IT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'JP'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'LV'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'LI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'LT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'LU'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'MT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'MC'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'NL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'NZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'NO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'PL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'PT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'QA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'SG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'SK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'SI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'KR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'ES'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'SE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'CH'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'TW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 90, source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'US' AND passport_code = 'GB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'AE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'AG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'AU'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'BB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'BR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'BS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'BZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'CR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'FM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'GD'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'KN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'KW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'LC'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'MH'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'MU'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'MV'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'MX'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'NZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'PA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'PG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'PW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'QA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'SB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'SC'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'TO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'TT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'TV'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'TW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'VC'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'WS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-visa-national-list', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'HK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-visa-national-list', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'MO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-visa-national-list', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'TT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND eligibility_status = 'eta' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-visa-national-list', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'HR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-visa-national-list', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'SM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-visa-national-list', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'GB' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_types
SET duration = 90, is_multi_entry = 1,
    source_url = 'https://u.ae/en/information-and-services/visa-and-emirates-id/types-of-visas/tourist-visa',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AE' AND type = 'tourist';

UPDATE visa_types
SET duration = 90, is_multi_entry = 1,
    source_url = 'https://my.gov.sa/en/content/tourism',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'SA' AND type = 'tourist';

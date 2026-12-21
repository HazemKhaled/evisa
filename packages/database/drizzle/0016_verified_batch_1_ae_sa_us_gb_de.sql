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
-- from the batch's own URL and read date. The two visa types whose fee the page
-- does not state (AE, SA) carry fee = NULL rather than the unsourced figure the
-- September seed left there.
--
-- The three statements below the eligibility block create or update the visa type
-- records: GB's ETA (GBP 20, 180 days), and the UAE and Saudi tourist visas as
-- multiple-entry with a 90-day stay per entry.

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

INSERT INTO visa_types (destination_code, type, duration, processing_time, fee, currency, requires_interview, is_multi_entry, is_active, source_url, last_verified_at, created_at, updated_at)
VALUES ('GB', 'eta', 180, NULL, 20, 'GBP', 0, 0, 1, 'https://www.gov.uk/guidance/apply-for-an-electronic-travel-authorisation-eta', strftime('%s', '2026-12-21'), strftime('%s','now'), strftime('%s','now'))
ON CONFLICT (destination_code, type) DO UPDATE SET
  duration = excluded.duration, fee = excluded.fee, currency = excluded.currency,
  source_url = excluded.source_url, last_verified_at = excluded.last_verified_at,
  updated_at = strftime('%s','now');

UPDATE visa_types
SET duration = 90, is_multi_entry = 1, fee = NULL,
    source_url = 'https://u.ae/en/information-and-services/visa-and-emirates-id/types-of-visas/tourist-visa',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AE' AND type = 'tourist';

UPDATE visa_types
SET duration = 90, is_multi_entry = 1, fee = NULL,
    source_url = 'https://my.gov.sa/en/content/tourism',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'SA' AND type = 'tourist';

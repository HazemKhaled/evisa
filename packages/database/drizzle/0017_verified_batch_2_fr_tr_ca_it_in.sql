-- 0017: verification batch 2 - FR, TR, CA, IT, IN.
--
-- 6 statements from data/verification/batch-2-fr-tr-ca-it-in.csv, read from the
-- destination government pages on 2026-12-21: 3 corrections and 3 stay lengths.
--
-- The batch's fourth addition, IN:MV, is not here: the row already carries 90 days
-- in production, so the patch's "(null)" was stale and there is nothing to write.
--
-- CA:SO is the one that matters: the row said not_allowed, which told Somali
-- passport holders they could not enter Canada at all, while the rule is that
-- they need a visa. CA:HK and CA:VA were visa_free and are eTA-required.
--
-- FR, IT and IN came back clean with no differences. TR is deliberately absent:
-- the MFA country table was unreachable, so nothing is provable and nothing
-- changes on a hunch.
--
-- Same guard and stamping as 0016.

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/entry-requirements-country.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'CA' AND passport_code = 'HK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CA' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/entry-requirements-country.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'CA' AND passport_code = 'VA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CA' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/entry-requirements-country.html', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'CA' AND passport_code = 'SO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CA' AND type = 'tourist')
  AND eligibility_status = 'not_allowed' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 60, source_url = 'https://boi.gov.in/boi/contents/travelling-to-india/foreigners/visa-free-regime-visa-on-arrival', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'IN' AND passport_code = 'AE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IN' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 60, source_url = 'https://boi.gov.in/boi/contents/travelling-to-india/foreigners/visa-free-regime-visa-on-arrival', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'IN' AND passport_code = 'JP'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IN' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 60, source_url = 'https://boi.gov.in/boi/contents/travelling-to-india/foreigners/visa-free-regime-visa-on-arrival', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'IN' AND passport_code = 'KR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IN' AND type = 'tourist')
  AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;
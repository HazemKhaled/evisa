-- 0019: verification batch 5 - QA, GE, AZ, RU, JO.
--
-- 2 corrections and 1 visa type record from
-- data/verification/batch-5-qa-ge-az-ru-jo.csv, read from the destination
-- government pages on 2026-12-21.
--
-- AZ:BA and AZ:JP become visa_free for 30 days. Both are dated schemes (BA
-- 2026-08-01 to 2027-08-01, JP 2026-07-01 to 2027-07-01) and the schema has
-- nowhere to record a validity window, so the window is in this comment only and
-- the rows will need revisiting when the decrees lapse. Storing the window needs
-- its own schema decision.
--
-- The RU e-visa record is single entry, 120 days validity, 4 calendar days of
-- processing, fee unknown (the page does not state one), and an application
-- window of 86 to 4 days before entry that has no column.
--
-- Georgia stays partial on purpose: 85 rows match Ordinance No 255 and 17 do not
-- because the decree names states in long form or groups territories. Those 17
-- are not corrected - a parse miss there would become a false correction.
--
-- QA, RU, JO and SG have no readable per-nationality source and carry no change.

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30, source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'AZ' AND passport_code = 'BA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30, source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'AZ' AND passport_code = 'JP'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'on_arrival'
  AND is_active = 1 AND deleted_at IS NULL;

INSERT INTO visa_types (destination_code, type, duration, processing_time, fee, currency, requires_interview, is_multi_entry, is_active, source_url, last_verified_at, created_at, updated_at)
VALUES ('RU', 'evisa', 120, 4, NULL, 'USD', 0, 0, 1, 'https://electronic-visa.kdmid.ru/', strftime('%s', '2026-12-21'), strftime('%s','now'), strftime('%s','now'))
ON CONFLICT (destination_code, type) DO UPDATE SET
  duration = excluded.duration, processing_time = excluded.processing_time,
  is_multi_entry = excluded.is_multi_entry, source_url = excluded.source_url,
  last_verified_at = excluded.last_verified_at, updated_at = strftime('%s','now');

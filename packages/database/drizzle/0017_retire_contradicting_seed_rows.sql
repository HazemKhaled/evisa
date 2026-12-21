-- 0014: retire the hand-written seed rows that contradict the live consensus.
--
-- The September 2025 seed (data-seeds/0003_seed-visa.sql and
-- 0004_seed-visa-popular-destinations.sql) created a business visa type and a
-- second eligibility row for 22 destination/passport pairs, next to the tourist
-- row the ingest maintains. For 11 of those pairs the seed's business row states a
-- different status from the value both live sources agree on today, so one pair
-- shows two answers.
--
-- This retires those 11 seed rows: a soft delete (is_active = 0 plus deleted_at),
-- the mechanism the schema already carries. The tourist row keeps the consensus
-- value, the retired row stays in the table as the audit trail, and the ingest
-- cannot resurrect it because its upsert only touches active rows.
--
-- Left alone on purpose:
--   * CN:US, FR:GB, SA:GB, SA:US - the two sources disagree today, so there is no
--     consensus to prefer over the seed row. Each is already queued in
--     visa_eligibility_proposals for an editor.
--   * DE:GB, ES:GB, IT:GB, JP:GB, JP:US, SG:GB, SG:US - the seed row states the
--     same status as the consensus, so nothing contradicts.
--
-- Consensus values re-checked on 2026-12-21 against the same two source files
-- 0013 names.

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'AE' AND passport_code = 'GB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AE' AND type = 'business')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'AE' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AE' AND type = 'business')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS 30
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'CN' AND passport_code = 'GB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CN' AND type = 'business')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'DE' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'DE' AND type = 'business')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'ES' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'ES' AND type = 'business')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'FR' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'FR' AND type = 'business')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'IN' AND passport_code = 'GB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IN' AND type = 'business')
  AND eligibility_status = 'eta' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'IN' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IN' AND type = 'business')
  AND eligibility_status = 'eta' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'IT' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IT' AND type = 'business')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'TH' AND passport_code = 'GB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'TH' AND type = 'business')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET is_active = 0, deleted_at = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'TH' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'TH' AND type = 'business')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

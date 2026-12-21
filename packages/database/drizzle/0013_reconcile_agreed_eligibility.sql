-- 0013: reconcile the 68 pairs where both live sources agree and the database
-- does not.
--
-- Provenance. The provenance audit compared every stored pair against both
-- community sources. The 68 pairs below are carried by both sources with the same
-- status and the same stay length, while the stored row still holds the value the
-- archived Passport Index snapshot wrote on 2026-03-19. The consensus was
-- re-checked against the live files on 2026-12-21 before this file was written:
-- travelnow visa-matrix.csv (sources.csv last_checked 2026-12-20T16:23:45Z) and
-- Riedel all.json (status.json last_checked_at 2026-12-14T21:00:32Z). Every pair
-- below still states the same status and the same stay in both files.
--
-- The guard. This is the condition the daily ingest applies in buildIngestPlan and
-- assertConsensusAgreement: a value is written only when both sources state it. No
-- value here is taken from a single source, and no pair whose sources disagree
-- appears in this file. The SQL is the durable form of that rule: each statement
-- carries the value both sources agree on, and is guarded by the audited old
-- value, so it cannot overwrite a newer value an editor has since entered.
--
-- Why these rows were stale. Every pair below is Kiribati, as passport (X:KI) or
-- as destination (KI:X). The daily ingest has written nothing for any pair
-- involving Kiribati - no apply and no proposal - while both sources carry 402
-- such pairs, so these rows kept the snapshot value. That gap is not explained by
-- the code in this repository and is tracked separately; until it is fixed these
-- rows will drift again.

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'AF' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AF' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'AG' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AG' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 180
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 120,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'AM' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AM' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'BJ' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'BJ' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'BT' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'BT' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'BZ' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'BZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 7,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'CD' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CD' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'CI' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CI' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'CU' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CU' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'CV' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CV' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 31,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'DJ' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'DJ' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'DO' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'DO' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'ET' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'ET' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'GA' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GA' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'GE' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GE' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'GN' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GN' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'GW' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GW' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 60,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'IN' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IN' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KE' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'AE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'AG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'BS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'GD'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'HK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'IE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'KE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'KN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'LT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'LV'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'MO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'MT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'MU'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'MW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'NR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'SB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'SC'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'SL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'SZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'TG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'TO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'TV'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'TZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'UA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = NULL,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'UG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KI' AND passport_code = 'WS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KI' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 45,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'KM' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KM' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 28,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'MM' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MM' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'MN' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MN' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'MR' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MR' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'MV' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MV' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'NI' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'NI' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 180,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'PA' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'PA' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'SB' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'SB' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'SC' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'SC' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'SN' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'SN' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'SO' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'SO' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'SR' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'SR' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 15,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'TG' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'TG' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'TL' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'TL' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 31,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'TO' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'TO' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'TV' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'TV' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'UA' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'UA' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'UG' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'UG' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'UZ' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'UZ' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'VC' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'VC' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'VN' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'VN' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'VU' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'VU' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 120
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 60,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'WS' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'WS' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

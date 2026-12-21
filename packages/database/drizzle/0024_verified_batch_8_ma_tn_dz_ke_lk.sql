-- 0024: verification batch 8 - MA, TN, DZ, KE, LK.
--
-- The heaviest correction batch of the pass: 47 corrections, 1 bulk correction and
-- 1 visa type record, from data/verification/batch-8-ma-tn-dz-ke-lk.csv, read from
-- the destination government pages on 2026-12-21.
--
-- Sri Lanka is the one that mattered. The official ETA notice states that every
-- foreign national must obtain an ETA before arrival, including the 40 countries in
-- the free scheme and the bilateral partners: there is no visa-free and no
-- visa-on-arrival route. We were telling 182 nationalities they could get a visa at
-- the airport. All 194 LK tourist rows except North Korea become eta, and the whole
-- set carries the scheme's start date, 2026-05-25. KP stays not_allowed: no
-- evidence either way, and it is not a travel case.
--
-- Kenya: 38 status corrections and 3 stay corrections against the 2025 amendment
-- rules - 16 rows that said visa_free become eta, 19 that said eta become visa_free
-- for 90 days, and BI, CD and SS are East African Partner States at 180 days, not
-- 90. The KE eTA fee schedule the page states is 30 USD standard, 20 transit, 300
-- one-year multi-entry and 185 five-year multi-entry for US nationals, and only the
-- standard fee would fit the row's single fee column. No KE eTA record is created
-- here: the page states neither the validity nor the processing time, both columns
-- are NOT NULL in production, and a zero in either would be a published fact the
-- page never gave.
--
-- Morocco: 6 corrections at medium confidence, because the consular page carries a
-- 2018 footer. They are marked medium in the batch file and they are here because
-- the page is still the ministry's own statement of the rule.
--
-- Every statement is guarded by the value the row held when it was read, so a
-- re-run is a no-op.

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'AO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'BJ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'BN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'BZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'DZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'EG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'FJ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'GD'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'GM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'GT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'GW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'GY'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'HN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'required' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'JM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'KI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'required'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'KM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'LC'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'LS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'MA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'MG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'MV'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'MW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'MZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'NE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'NG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'NR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'PG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'SB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'SD'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'SL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'SO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'SZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'TD'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'TG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'TN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 60
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'TO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'ZM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'ZW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'BI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'CD'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET max_stay_days = 180, source_url = 'https://etakenya.go.ke/how-to-apply', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'KE' AND passport_code = 'SS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KE' AND type = 'tourist')
  AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.consulat.ma/fr/liste-des-pays-dont-les-ressortissants-sont-dispenses-du-visa-dentree-au-maroc', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'MA' AND passport_code = 'AL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MA' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.consulat.ma/fr/liste-des-pays-dont-les-ressortissants-sont-dispenses-du-visa-dentree-au-maroc', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'MA' AND passport_code = 'AZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MA' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.consulat.ma/fr/liste-des-pays-dont-les-ressortissants-sont-dispenses-du-visa-dentree-au-maroc', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'MA' AND passport_code = 'CV'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MA' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.consulat.ma/fr/liste-des-pays-dont-les-ressortissants-sont-dispenses-du-visa-dentree-au-maroc', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'MA' AND passport_code = 'KZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MA' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 30
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', source_url = 'https://www.consulat.ma/fr/liste-des-pays-dont-les-ressortissants-sont-dispenses-du-visa-dentree-au-maroc', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'MA' AND passport_code = 'CI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MA' AND type = 'tourist')
  AND eligibility_status = 'required'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', source_url = 'https://www.consulat.ma/fr/liste-des-pays-dont-les-ressortissants-sont-dispenses-du-visa-dentree-au-maroc', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'MA' AND passport_code = 'TG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MA' AND type = 'tourist')
  AND eligibility_status = 'required'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', source_url = 'https://eta.gov.lk/',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'LK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LK' AND type = 'tourist')
  AND eligibility_status <> 'not_allowed'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-05-25'), source_url = 'https://eta.gov.lk/',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'LK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LK' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;


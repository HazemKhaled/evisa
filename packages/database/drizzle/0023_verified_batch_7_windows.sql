-- 0023: verification batch 7 - the EU and Schengen block, and the dated windows.
--
-- 23 European destinations compared clean against the EU visa list, which makes 29
-- clean European destinations with no correction between them. Ireland is recorded
-- unverified: its visa-required list renders dynamically and gov.ie links to a
-- landing page with no list, so nothing is provable. No European row changes here.
--
-- What this file carries is the windows, on the columns 0021 added:
--   * Azerbaijan against SA, OM, KW, BH  2026-02-15 to 2027-02-15
--   * Azerbaijan against JP, KR          2026-07-01 to 2027-07-01
--   * Azerbaijan against BA, SG          2026-08-01 to 2027-08-01
--   * China against GB, CA               2026-02-17 to 2026-12-31  <- expires in 10 days
--   * Malaysia against IN                until 2026-12-31          <- expires in 10 days
--   * Sri Lanka's free ETA               from 2026-05-25, no end date published
--
-- The three that expire on 2026-12-31 are the point of the exercise: without a
-- window these rows would keep asserting a lapsed exemption in January.
--
-- LK:GB's status correction is not repeated here - #280 carries it and this branch
-- sits on top of it. Only the window is added. LK:US gets the same window because
-- the scheme is nationality-wide and #280 gives it the same eta; leaving it without
-- one would make the pair inconsistent for no reason.
--
-- Thailand's revised scheme (from 2026-09-15) is recorded in the batch as low
-- confidence with the list still unverified, so no Thai row is touched.

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-02-15'), valid_until = strftime('%s', '2027-02-15'),
    source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AZ' AND passport_code = 'SA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-02-15'), valid_until = strftime('%s', '2027-02-15'),
    source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AZ' AND passport_code = 'OM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-02-15'), valid_until = strftime('%s', '2027-02-15'),
    source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AZ' AND passport_code = 'KW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-02-15'), valid_until = strftime('%s', '2027-02-15'),
    source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AZ' AND passport_code = 'BH'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-07-01'), valid_until = strftime('%s', '2027-07-01'),
    source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AZ' AND passport_code = 'JP'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-07-01'), valid_until = strftime('%s', '2027-07-01'),
    source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AZ' AND passport_code = 'KR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-08-01'), valid_until = strftime('%s', '2027-08-01'),
    source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AZ' AND passport_code = 'BA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-08-01'), valid_until = strftime('%s', '2027-08-01'),
    source_url = 'https://evisa.gov.az/en/countries', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AZ' AND passport_code = 'SG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_until = strftime('%s', '2026-12-31'), valid_from = strftime('%s', '2026-02-17'), source_url = 'https://www.mfa.gov.cn/eng/xw/fyrbt/fyrbt/202602/t20260215_11860467.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'CN' AND passport_code = 'GB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CN' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_until = strftime('%s', '2026-12-31'), valid_from = strftime('%s', '2026-02-17'), source_url = 'https://www.mfa.gov.cn/eng/xw/fyrbt/fyrbt/202602/t20260215_11860467.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'CN' AND passport_code = 'CA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CN' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_until = strftime('%s', '2026-12-31'), source_url = 'https://www.imi.gov.my/index.php/en/main-services/visa/visa-requirement-by-country/', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'MY' AND passport_code = 'IN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MY' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-05-25'), source_url = 'https://eta.gov.lk/',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'LK' AND passport_code = 'GB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LK' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_from = strftime('%s', '2026-05-25'), source_url = 'https://eta.gov.lk/',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'LK' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LK' AND type = 'tourist')
  AND eligibility_status = 'eta'
  AND is_active = 1 AND deleted_at IS NULL;

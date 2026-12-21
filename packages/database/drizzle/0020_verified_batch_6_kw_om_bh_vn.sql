-- 0020: verification batch 6 - KW, OM, BH, VN.
--
-- 1 correction and 1 visa type record from
-- data/verification/batch-6-kw-om-bh-vn.csv, read from the Kuwaiti Ministry of
-- Interior page on 2026-12-21. KW:CN was required and is on the ministry's list
-- of countries eligible for an e-visa or visa on arrival; the other 53 rows on
-- that list already matched, and the five GCC visa_free rows are correct.
--
-- The KW tourist type records what the page states: valid one month from issue,
-- single entry, stay up to three months, fee 3 KWD.
--
-- OM, BH and VN are unverifiable and carry no change: the Omani and Bahraini
-- portals publish no per-nationality list page, and Vietnam's e-visa portal
-- covers the e-visa only, with the exemption list set by resolution and published
-- nowhere I could reach.


UPDATE visa_eligibility
SET eligibility_status = 'on_arrival', max_stay_days = NULL,
    source_url = 'https://kuwaitvisa.moi.gov.kw/tourist-visa-instructions',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'KW' AND passport_code = 'CN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KW' AND type = 'tourist')
  AND eligibility_status = 'required'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_types
SET duration = 90, is_multi_entry = 0, fee = 3, currency = 'KWD',
    source_url = 'https://kuwaitvisa.moi.gov.kw/tourist-visa-instructions',
    last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'KW' AND type = 'tourist';

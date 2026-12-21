-- 0026: stamp the rows that were read and confirmed, not only the ones we changed.
--
-- 0016 to 0025 stamped only the rows a statement rewrote, which left every pair we
-- compared against a government page and found correct with a null source_url. That
-- is backwards: a row confirmed against the page is as verified as a row corrected
-- by it, and the pass works by destination precisely so one comparison can close a
-- whole destination.
--
-- No status, stay or window changes here. These statements record who checked the
-- row, where, and when - nothing else.
--
-- Full destinations, every tourist row stamped: the 30 European destinations
-- compared against the EU list (DE, FR, IT, ES, NL, CH, GR and the batch-7 block of
-- AT, BE, BG, CY, CZ, DK, EE, FI, HR, HU, IS, LI, LT, LU, LV, MT, NO, PL, PT, RO,
-- SE, SI, SK), India against the BOI list, Japan against MOFA, Kuwait against the
-- Ministry of Interior list, and Hong Kong against the Immigration Department's
-- open-data CSV.
--
-- Partly: Morocco, where the consular list of visa-free nationalities matched the 74
-- visa_free rows and did not cover the eta rows - those stay null. And eleven single
-- pairs recorded as no change or as a decision: US CA, FM, MH and PW; GB IE, KP, LC
-- and TW; MY IL, KP and XK.
--
-- Deliberately NOT stamped, because a partial parse is not a verification:
--   * Georgia - 85 rows match Ordinance No 255, 17 do not.
--   * Pakistan - the 174 required rows verified clean, the 13 eta and 9 visa_free
--     rows were not covered by that source.
--   * Kenya - only the exemption list was compared, not the full matrix.
--   * South Africa - the DHA list flattens passport-type columns.
--   * Tanzania - the on-arrival tier is not itemised.
--   * Belarus - eight "visa-free by air" entries are conditional on a Schengen visa.
-- Every destination recorded unverifiable keeps a null source_url, which is the
-- honest state: nobody has read a government page that settles it.
--
-- Each statement only fills a null source_url or refreshes the same one, so a row
-- already stamped from a different source is never overwritten.

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AT' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'BE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'BE' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'BG'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'BG' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'CH'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CH' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'CY'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CY' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'CZ'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CZ' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'DE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'DE' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'DK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'DK' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'EE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'EE' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'ES'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'ES' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'FI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'FI' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'FR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'FR' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'GR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GR' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.immd.gov.hk/opendata/eng/law-and-security/visas/visit_visa_requirement.csv', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'HK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'HK' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.immd.gov.hk/opendata/eng/law-and-security/visas/visit_visa_requirement.csv')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'HR'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'HR' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'HU'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'HU' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://boi.gov.in/boi/contents/travelling-to-india/foreigners/visa-free-regime-visa-on-arrival', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'IN'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IN' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://boi.gov.in/boi/contents/travelling-to-india/foreigners/visa-free-regime-visa-on-arrival')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'IS'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IS' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'IT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'IT' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.mofa.go.jp/j_info/visit/visa/short/novisa.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'JP'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'JP' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.mofa.go.jp/j_info/visit/visa/short/novisa.html')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://kuwaitvisa.moi.gov.kw/tourist-visa-instructions', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'KW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'KW' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://kuwaitvisa.moi.gov.kw/tourist-visa-instructions')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'LI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LI' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'LT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LT' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'LU'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LU' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'LV'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LV' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'MT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MT' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'NL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'NL' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'NO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'NO' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'PL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'PL' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'PT'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'PT' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'RO'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'RO' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'SE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'SE' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'SI'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'SI' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'SK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'SK' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.auswaertiges-amt.de/en/visa-service/231148-231148')
  AND is_active = 1 AND deleted_at IS NULL;

-- Morocco: the consular list of visa-free nationalities matched the 74 rows we
-- carry as visa_free. The eta rows were not covered by that list, so they stay null.
UPDATE visa_eligibility
SET source_url = 'https://www.consulat.ma/fr/liste-des-pays-dont-les-ressortissants-sont', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'MA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MA' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND (source_url IS NULL OR source_url = 'https://www.consulat.ma/fr/liste-des-pays-dont-les-ressortissants-sont')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'US' AND passport_code = 'CA'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'US' AND passport_code = 'FM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'US' AND passport_code = 'MH'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'US' AND passport_code = 'PW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'US' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visa-waiver-program.html')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-transit', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'GB' AND passport_code = 'IE'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-transit')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-transit', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'GB' AND passport_code = 'KP'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-transit')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-transit', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'GB' AND passport_code = 'LC'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-transit')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-transit', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'GB' AND passport_code = 'TW'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'GB' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-visitor-transit')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.imi.gov.my/index.php/en/main-services/visa/visa-requirement-by-country/', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'MY' AND passport_code = 'IL'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MY' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.imi.gov.my/index.php/en/main-services/visa/visa-requirement-by-country/')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.imi.gov.my/index.php/en/main-services/visa/visa-requirement-by-country/', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'MY' AND passport_code = 'KP'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MY' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.imi.gov.my/index.php/en/main-services/visa/visa-requirement-by-country/')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.imi.gov.my/index.php/en/main-services/visa/visa-requirement-by-country/', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'MY' AND passport_code = 'XK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MY' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.imi.gov.my/index.php/en/main-services/visa/visa-requirement-by-country/')
  AND is_active = 1 AND deleted_at IS NULL;

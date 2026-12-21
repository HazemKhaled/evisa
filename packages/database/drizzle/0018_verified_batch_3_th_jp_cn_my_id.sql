-- 0018: verification batch 3 - TH, JP, CN, MY, ID.
--
-- 1 statement from data/verification/batch-3-th-jp-cn-my-id.csv: MY:MM, which we
-- carried as visa_free for 14 days while Myanmar is on Malaysia's visa-required
-- list and the page's own note exempts ASEAN nationals except Myanmar.
--
-- TH, CN and ID are absent on purpose. Their official sources could not be read
-- (two contradictory Thai pages and an unavailable MFA PDF, 81 separate Chinese
-- announcements each with its own expiry, an Indonesian selector with no
-- addressable result), so no row of theirs changes in this series. JP came back
-- clean: all 74 visa-exempt entries match.
--
-- The batch's recorded decisions (MY:IN visa_free until 2026-12-31, MY:IL
-- not_allowed, MY:KP and MY:XK required) change nothing today and are not
-- statements.

UPDATE visa_eligibility
SET eligibility_status = 'required', max_stay_days = NULL, source_url = 'https://www.imi.gov.my/index.php/en/main-services/visa/visa-requirement-by-country/', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'MY' AND passport_code = 'MM'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'MY' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 14
  AND is_active = 1 AND deleted_at IS NULL;

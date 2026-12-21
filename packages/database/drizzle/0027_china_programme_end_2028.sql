-- 0027: China's visa-free programme runs to 2028-12-31, not 2026-12-31.
--
-- 0023 gave CN:GB and CN:CA a valid_until of 2026-12-31, taken from the February
-- notice. That date has been superseded: the MFA notice of 2026-12-01 extends the
-- unilateral visa-free programme for all 49 named countries to 2028-12-31 24:00 as
-- one programme with one end date, and the English text and the Chinese Visa
-- Application Service Centre notice of 2026-12-15 say the same. The earlier date was
-- not wrong when it was written; it is wrong now, and this migration replaces it
-- rather than leaving a row that would queue itself for re-verification three weeks
-- from now against a deadline that no longer exists.
--
-- Source: https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html
-- (notice dated 2026-12-01), confirmed by
-- https://fi.china-embassy.gov.cn/eng/lsfw/chinesevisa/202612/t20261202_12072142.htm
-- and https://www.visaforchina.cn/EDI4_EN/tongzhigonggao/552366293848821779.html.
--
-- Scope: the 49 named countries, ordinary passports, 30 days, business, tourism,
-- visiting relatives, exchanges and transit. Brunei is the 50th nationality in the
-- consular FAQ and is open-ended, so it is deliberately not given an end date here.
--
-- Bahrain and Kuwait were carried as required. Both are named in the programme, so
-- they become visa_free for 30 days like the rest; nothing else about them changes.

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    source_url = 'https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'CN' AND passport_code IN ('BH', 'KW')
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CN' AND type = 'tourist')
  AND eligibility_status = 'required'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET valid_until = strftime('%s', '2028-12-31'),
    source_url = 'https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'CN' AND passport_code IN ('FR','DE','ES','IT','NL','CH','IE','HU','AT','BE','LU','AU','NZ','PL','PT','GR','CY','SI','SK','NO','FI','DK','IS','MC','LI','AD','KR','BG','RO','HR','ME','MK','MT','EE','LV','JP','BR','AR','CL','PE','UY','SA','OM','KW','BH','RU','SE','CA','GB')
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'CN' AND type = 'tourist')
  AND eligibility_status = 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

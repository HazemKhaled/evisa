-- 0029: the UAE rows follow the MoFA table, which is the only official list.
--
-- MoFA publishes one table of 198 countries tagged Visa Free or Visa Required. It
-- has no stay durations and no visa-on-arrival category. ICP publishes no
-- nationality list at all, u.ae's visa-free and visa-on-arrival child pages render
-- empty, and the GDRFA country-list URLs an earlier read may have used now return
-- 404 - so no official page supports a split between visa-free and visa-on-arrival,
-- and this migration does not make one.
--
-- All 90 nationalities MoFA tags Visa Free become visa_free. The rows we carried as
-- on_arrival inside that set become visa_free with them: the label means "no
-- pre-arranged visa is required", which is what MoFA states, and nothing more.
--
-- The 106 rows MoFA tags Visa Required are untouched. MoFA tagging a country Visa
-- Required is a coarser statement than the row it would overwrite, and absence from
-- the Visa Free list is not a verification of anything.
--
-- Source: https://www.mofa.gov.ae/en/visa-exemptions-for-non-citizen/, read
-- 2026-12-21. Stay lengths are left exactly as they were: MoFA states none, and
-- deleting a value is as much an assertion as inventing one.

UPDATE visa_eligibility
SET eligibility_status = 'visa_free',
    source_url = 'https://www.mofa.gov.ae/en/visa-exemptions-for-non-citizen/', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AE' AND passport_code IN ('AL','AD','AR','AM','AU','AT','AZ','BS','BH','BB','BY','BE','BA','BR','BN','BG','CA','CL','CN','CO','CR','HR','CY','CZ','DK','EC','SV','EE','FJ','FI','FR','GE','DE','GR','GY','HN','HK','HU','IS','IE','IL','IT','JP','KZ','KI','KR','XK','KW','LV','LI','LT','LU','MY','MV','MT','MU','MX','MC','MN','ME','NR','NL','NZ','NO','OM','PY','PE','PL','PT','QA','RO','RU','SM','SA','RS','SC','SG','SK','SI','SB','ES','VC','SE','CH','UA','GB','US','UY','UZ','VA')
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AE' AND type = 'tourist')
  AND eligibility_status <> 'visa_free'
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET source_url = 'https://www.mofa.gov.ae/en/visa-exemptions-for-non-citizen/', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'AE' AND passport_code IN ('AL','AD','AR','AM','AU','AT','AZ','BS','BH','BB','BY','BE','BA','BR','BN','BG','CA','CL','CN','CO','CR','HR','CY','CZ','DK','EC','SV','EE','FJ','FI','FR','GE','DE','GR','GY','HN','HK','HU','IS','IE','IL','IT','JP','KZ','KI','KR','XK','KW','LV','LI','LT','LU','MY','MV','MT','MU','MX','MC','MN','ME','NR','NL','NZ','NO','OM','PY','PE','PL','PT','QA','RO','RU','SM','SA','RS','SC','SG','SK','SI','SB','ES','VC','SE','CH','UA','GB','US','UY','UZ','VA')
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'AE' AND type = 'tourist')
  AND (source_url IS NULL OR source_url = 'https://www.mofa.gov.ae/en/visa-exemptions-for-non-citizen/')
  AND is_active = 1 AND deleted_at IS NULL;

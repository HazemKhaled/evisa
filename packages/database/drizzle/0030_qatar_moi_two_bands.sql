-- 0030: the Qatar rows follow the Ministry of Interior, in its own two bands.
--
-- MOI publishes 81 nationalities on free tourist visas: 34 at 90 days (multiple
-- entry, visa valid 180 days, not extendable) and 47 at 30 days (multiple entry,
-- extendable by 30). Qatar Tourism's wizard publishes 96 and disagrees with the
-- ministry on 17 nationalities. The ministry that grants the visa is the defensible
-- figure, so MOI's 81 are applied and the disagreement is recorded in
-- data/verification/qatar-moi-vs-tourism.csv rather than published as visa-free.
--
-- The 12 nationalities only Qatar Tourism lists are NOT set visa_free. The five the
-- two sources put in different bands - Argentina, South Korea, Russia, Ukraine, USA -
-- take MOI's 30-day band, and their Qatar Tourism 90-day band is in the same CSV.
--
-- Territories are skipped: Falkland Islands and French Guiana are not sovereign
-- nationalities in our key, and adding rows to make a list look complete is how a
-- table stops matching its source.
--
-- The 33-country Qatar-Oman joint visa is a paid, fee-bearing category and is not
-- counted as visa-free here.
--
-- Sources: https://portal.moi.gov.qa (Free tourist visas, 90 days and 30 days
-- pages), read 2026-12-21.

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 90,
    source_url = 'https://portal.moi.gov.qa/wps/portal/MOIInternet/services/inquiries/visas/dd', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'QA' AND passport_code IN ('AT','GR','PT','HR','IT','DK','LT','CH','MY','DE','PL','BG','IS','SK','LI','SE','FR','SI','NO','BE','HU','SC','CZ','ES','FI','MT','BS','NL','RO','CY','LV','EE','LU','TR')
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'QA' AND type = 'tourist')
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'visa_free', max_stay_days = 30,
    source_url = 'https://portal.moi.gov.qa/wps/portal/MOIInternet/services/inquiries/visas/sad', last_verified_at = strftime('%s', '2026-12-21'), updated_at = strftime('%s','now')
WHERE destination_code = 'QA' AND passport_code IN ('AD','SG','AR','MK','PA','CU','CR','ZA','AU','GB','SM','KR','BY','GE','MV','SR','BO','GY','MX','AZ','BR','HK','MD','TH','BN','IN','MC','UA','CA','ID','NZ','US','CL','IE','PY','UY','CN','JP','PE','VA','CO','KZ','RU','VE','EC','LB','PK')
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'QA' AND type = 'tourist')
  AND is_active = 1 AND deleted_at IS NULL;

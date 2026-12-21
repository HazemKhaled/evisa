-- Minimal fixture for the d1-routes job: two destinations, one pair with a
-- source and one with none. Just enough for /d/sitemap.xml to build a pair URL
-- and for the pair page to answer 200 and 404 respectively.
INSERT OR REPLACE INTO countries (code, continent, region, is_active) VALUES ('TH','AS','SEA',1),('ZZ','AS','SEA',1),('EG','AF','NA',1);
INSERT OR REPLACE INTO visa_types (id, destination_code, type) VALUES (9001,'TH','tourist'),(9002,'ZZ','tourist');
DELETE FROM visa_eligibility WHERE passport_code = 'EG' AND destination_code IN ('TH','ZZ');
INSERT INTO visa_eligibility (destination_code, passport_code, visa_type_id, eligibility_status, is_active, source_kind, source_urls)
  VALUES ('TH','EG',9001,'visa_free',1,'aggregate','["https://www.mfa.go.th/en/x"]');
INSERT INTO visa_eligibility (destination_code, passport_code, visa_type_id, eligibility_status, is_active)
  VALUES ('ZZ','EG',9002,'visa_free',1);

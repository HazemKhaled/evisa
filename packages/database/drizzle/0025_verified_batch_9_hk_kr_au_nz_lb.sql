-- 0025: verification batch 9 - HK, KR, AU, NZ, LB.
--
-- 1 correction from data/verification/batch-9-hk-kr-au-nz-lb.csv: NZ:HK from
-- visa_free to eta. New Zealand's visa-waiver list covers HKSAR and BN(O) holders,
-- but they need an NZeTA before flying, so visa_free was the wrong status and the
-- 90-day stay stays right.
--
-- Recorded, not changed: HK:IN stays eta 14. The batch notes 14 days visa-free with
-- pre-arrival registration required, which is an ETA in substance.
--
-- Hong Kong came back clean against the Hong Kong Immigration Department's own
-- open-data CSV - 227 rows, one per nationality and document type, days attached.
-- It is the only machine-readable official source found in the whole pass, and the
-- shape a real verification pipeline should aim for. AU, KR and LB have no readable
-- list and carry no change.

UPDATE visa_eligibility
SET eligibility_status = 'eta', max_stay_days = 90, source_url = 'https://www.immigration.govt.nz/visit/what-you-need-to-visit-new-zealand/visa-waiver-countries-and-territories/', last_verified_at = strftime('%s', '2026-12-21')
WHERE destination_code = 'NZ' AND passport_code = 'HK'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'NZ' AND type = 'tourist')
  AND eligibility_status = 'visa_free' AND max_stay_days IS 90
  AND is_active = 1 AND deleted_at IS NULL;

-- 0012: Sri Lanka's free tourist ETA for the United Kingdom and the United States.
--
-- Sri Lanka moved to a free 30-day tourist ETA for 40 nationalities, including
-- the United Kingdom and the United States, effective 2026-05-25. Source:
-- https://eta.gov.lk/ - Alert 01, effective 25.05.2026: nationals of the listed
-- countries obtain a free visa valid for 30 days with double entry, as an ETA
-- before arrival.
--
-- Both rows still carry the value the archived Passport Index snapshot wrote on
-- 2026-03-19 (on_arrival, no stay length). The two community sources do not agree
-- on either pair today - travelnow says required/30 for both, Riedel says eta/30
-- for the UK and on_arrival/30 for the US - so the daily ingest queues them for
-- review instead of writing them, and the value below comes from the government
-- page, not from either community source.
--
-- Guarded: each statement only rewrites the row while it still holds the audited
-- old value, so a second run, or a run after an editor has already fixed the row,
-- changes nothing.

UPDATE visa_eligibility
SET eligibility_status = 'eta', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'LK' AND passport_code = 'GB'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LK' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

UPDATE visa_eligibility
SET eligibility_status = 'eta', max_stay_days = 30,
    last_updated = strftime('%s','now'), updated_at = strftime('%s','now')
WHERE destination_code = 'LK' AND passport_code = 'US'
  AND visa_type_id IN (SELECT id FROM visa_types WHERE destination_code = 'LK' AND type = 'tourist')
  AND eligibility_status = 'on_arrival' AND max_stay_days IS NULL
  AND is_active = 1 AND deleted_at IS NULL;

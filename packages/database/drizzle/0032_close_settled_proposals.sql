-- 0032: close the proposals a government page has already answered.
--
-- 4,990 disagreements were queued by the 03:10 ingest run. Some sit on a pair the
-- verification pass has since settled from an official page, so the queue shows an
-- editor work that is already done: the row carries an authority source and a read
-- date while the proposal still says pending.
--
-- This closes exactly those, and nothing else. The guard is the row itself, not a
-- list of destinations or pairs: a proposal closes only when its own pair has an
-- active row stamped with an authority source. A proposal the pass did not cover
-- keeps its state, which is what should happen - the rest of the queue is real work.
--
-- decided_by is the verification, not a person: no editor made this call.
-- applied_source is 'authority' rather than a URL, because the column names which
-- source was chosen and 'authority' is now one of them; the page itself, with its
-- read date, is in decision_note.
--
-- Nothing here closes a proposal by majority or by age, and the ingest must not
-- start doing that.

UPDATE visa_eligibility_proposals
SET state = 'approved',
    decided_by = 'destination-verification',
    decided_at = strftime('%s','now'),
    applied_source = 'authority',
    decision_note = 'Settled by the destination verification, not by an editor: this pair''s row was read against ' ||
      (SELECT e.source_url FROM visa_eligibility e
        WHERE e.destination_code = visa_eligibility_proposals.destination_code
          AND e.passport_code = visa_eligibility_proposals.passport_code
          AND e.visa_type_id = visa_eligibility_proposals.visa_type_id
          AND e.source_url IS NOT NULL
          AND e.is_active = 1 AND e.deleted_at IS NULL
        LIMIT 1) || ' on 2026-12-21.',
    version = version + 1,
    updated_at = strftime('%s','now')
WHERE state = 'pending'
  AND EXISTS (
    SELECT 1 FROM visa_eligibility e
    WHERE e.destination_code = visa_eligibility_proposals.destination_code
      AND e.passport_code = visa_eligibility_proposals.passport_code
      AND e.visa_type_id = visa_eligibility_proposals.visa_type_id
      AND e.source_url IS NOT NULL
      AND e.is_active = 1 AND e.deleted_at IS NULL
  );

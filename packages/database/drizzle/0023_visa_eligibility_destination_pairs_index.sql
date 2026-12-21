-- A covering index for "which passports does this destination have a rule for".
--
-- `getDestinationDetails` asks one destination for its (passport, status) pairs
-- and reads 300-330 rows to answer: the destination index it has today stops at
-- (destination_code, eligibility_status, is_active), so SQLite finds the rows
-- but has to visit the table for passport_code, deleted_at and the source
-- columns the page filters on. Adding passport_code and deleted_at to the key
-- lets the scan be answered from the index alone.
--
-- Column order: destination_code first (every query starts there),
-- eligibility_status next (the page filters to four statuses), then
-- passport_code so the DISTINCT can be satisfied by the index, then the two
-- predicates the WHERE applies. is_active and deleted_at come last because they
-- are the least selective and only filter within an already-narrow range.
--
-- Measured on a copy of production data before writing this: see the PR.
CREATE INDEX IF NOT EXISTS `idx_visa_eligibility_dest_status_passport`
  ON `visa_eligibility` (
    `destination_code`,
    `eligibility_status`,
    `passport_code`,
    `is_active`,
    `deleted_at`
  );

-- Rollback
--   DROP INDEX IF EXISTS `idx_visa_eligibility_dest_status_passport`;

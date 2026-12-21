-- 0031: the snapshot rows say what they are, inside aggregate.
--
-- 0028 left the 25,701 rows imported from the archived Passport Index snapshot with
-- no source_kind, on the grounds that they do not rest on the two live datasets. That
-- was too strict: they do rest on a real source - a third-party index, frozen on 12
-- January 2025 and imported on 2026-03-19 - and saying so is more honest than a
-- blank. The badge's middle state is worded for exactly this: collected from a
-- source, not confirmed with the authority.
--
-- So these rows become 'aggregate' citing that one dataset, and keep the snapshot
-- date they already carry in last_updated. The component must handle a single-URL
-- aggregate without saying "sources" in the plural.
--
-- Still null afterwards: the hand-written September 2025 seed rows, which rest on
-- nothing anyone can point at. They render as unverified, which is the truth.
--
-- No aggregate row carries a verification date, here or anywhere else.

UPDATE visa_eligibility
SET source_kind = 'aggregate',
    source_urls = '["https://github.com/ilyankou/passport-index-dataset"]',
    updated_at = strftime('%s','now')
WHERE source_url IS NULL
  AND source_kind IS NULL
  AND last_updated >= strftime('%s','2026-03-01')
  AND last_updated < strftime('%s','2026-12-01')
  AND is_active = 1 AND deleted_at IS NULL;

-- 0022: an aggregator URL is not a source.
--
-- This morning a backfill filled source_urls on nineteen rows that had no source at
-- all: five with the archived passport-index GitHub dataset, three with the two
-- community matrices the ingest reads, and six with the German foreign ministry's
-- "entry into the Federal Republic of Germany" page, which is a real government page
-- and not Spain's, France's or Italy's. A row that has no source started looking
-- sourced, which is the one thing the trust badge exists to prevent.
--
-- Nothing in this repository writes those columns. The ingest's consensus write sets
-- status, stay and timestamps only - it has never written source_url, source_urls or
-- source_kind, because a pair both datasets agree on is not a sourced pair. The writes
-- came from ad-hoc SQL against production, which no test sees and no reviewer reads.
--
-- So the rule is enforced where every writer has to pass: the table. The three hosts
-- below are datasets rather than sources - one archived, two compiled from Wikipedia -
-- and a row that rests on them and nothing else has no source. NULL says so honestly;
-- source_kind = 'aggregate' already records that the ingest wrote the row without
-- needing a URL that claims more than we know.
--
-- Triggers, not a constraint: SQLite cannot add a CHECK to an existing table without
-- rebuilding it, and a rebuild of the largest table in the database to enforce a rule
-- about two nullable columns is not worth the risk. BEFORE INSERT and BEFORE UPDATE OF
-- the two columns catch every path, including the ad-hoc one that caused this.
--
-- Structure only. Clearing the URLs already written is data and is applied directly
-- against the database.

CREATE TRIGGER visa_eligibility_source_not_aggregated_insert
BEFORE INSERT ON visa_eligibility
WHEN (
    NEW.source_url IS NOT NULL
    AND (
      NEW.source_url LIKE '%ilyankou/passport-index-dataset%'
      OR NEW.source_url LIKE '%passport-index%'
      OR NEW.source_url LIKE '%passportindex%'
      OR NEW.source_url LIKE '%travelnow.info%'
      OR NEW.source_url LIKE '%riedel-david.github.io%'
    )
  )
  OR (
    NEW.source_urls IS NOT NULL
    AND (
      NEW.source_urls LIKE '%ilyankou/passport-index-dataset%'
      OR NEW.source_urls LIKE '%passport-index%'
      OR NEW.source_urls LIKE '%passportindex%'
      OR NEW.source_urls LIKE '%travelnow.info%'
      OR NEW.source_urls LIKE '%riedel-david.github.io%'
    )
  )
BEGIN
  SELECT RAISE(
    ABORT,
    'an aggregator url is not a source: leave source_url and source_urls null'
  );
END;--> statement-breakpoint

CREATE TRIGGER visa_eligibility_source_not_aggregated_update
BEFORE UPDATE OF source_url, source_urls ON visa_eligibility
WHEN (
    NEW.source_url IS NOT NULL
    AND (
      NEW.source_url LIKE '%ilyankou/passport-index-dataset%'
      OR NEW.source_url LIKE '%passport-index%'
      OR NEW.source_url LIKE '%passportindex%'
      OR NEW.source_url LIKE '%travelnow.info%'
      OR NEW.source_url LIKE '%riedel-david.github.io%'
    )
  )
  OR (
    NEW.source_urls IS NOT NULL
    AND (
      NEW.source_urls LIKE '%ilyankou/passport-index-dataset%'
      OR NEW.source_urls LIKE '%passport-index%'
      OR NEW.source_urls LIKE '%passportindex%'
      OR NEW.source_urls LIKE '%travelnow.info%'
      OR NEW.source_urls LIKE '%riedel-david.github.io%'
    )
  )
BEGIN
  SELECT RAISE(
    ABORT,
    'an aggregator url is not a source: leave source_url and source_urls null'
  );
END;

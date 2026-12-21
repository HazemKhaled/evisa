-- 0021: visa_types can say it does not know a duration, a processing time or a fee.
--
-- The drizzle schema has declared these three columns nullable since HAZ-89 ("null =
-- unknown"), and the site and the JSON-LD already treat them that way: a fee renders
-- as an amount only when it is greater than zero, and as "Free" only when is_free is
-- true and a source_url is present. Production's table, though, was created NOT NULL
-- and no migration ever relaxed it, so the column cannot hold the one value the code
-- expects. A zero in these columns is a number we do not have dressed as a fact.
--
-- SQLite cannot drop a NOT NULL constraint in place, so this rebuilds the table with
-- the same shape and the same data. The foreign key is the reason the obvious version
-- of this migration does not work: visa_types_i18n, visa_eligibility and
-- visa_type_affiliate_partners all reference visa_types(id), and D1 enforces foreign
-- keys with no way to switch them off - `PRAGMA foreign_keys = OFF` is accepted and
-- ignored, and so is `PRAGMA defer_foreign_keys`. Dropping the parent while any child
-- row points at it therefore fails.
--
-- So the children are emptied and restored around the swap instead, in this order:
-- their rows are copied to scratch tables, the parent is dropped and renamed into
-- place, and the rows go back. Four tables point at visa_types: visa_types_i18n,
-- visa_eligibility, visa_eligibility_proposals and visa_type_affiliate_partners.
-- Ids are preserved, so every reference still resolves.
-- Wrangler applies a migration as one batch, so either all of this lands or none of
-- it does; a failure halfway leaves the database as it was.
--
-- Structure only. The three verified type records that could not be written while the
-- columns were NOT NULL, and the 160 placeholder zero fees that meant "unknown", are
-- data and are applied directly against the database.

CREATE TABLE __new_visa_types (
	id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	destination_code text NOT NULL,
	type text NOT NULL,
	duration integer,
	max_stay integer,
	processing_time integer,
	fee real,
	currency text DEFAULT 'USD' NOT NULL,
	requires_interview integer DEFAULT false NOT NULL,
	is_multi_entry integer DEFAULT false NOT NULL,
	requirements text,
	documents text,
	is_active integer DEFAULT true NOT NULL,
	created_at integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	updated_at integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	deleted_at integer,
	is_free integer DEFAULT 0 NOT NULL,
	source_url text,
	last_verified_at integer,
	max_stay_source_url text,
	max_stay_updated_at integer,
	FOREIGN KEY (destination_code) REFERENCES countries(code) ON UPDATE no action ON DELETE no action
);

INSERT INTO __new_visa_types (id,destination_code,type,duration,max_stay,processing_time,fee,currency,requires_interview,is_multi_entry,requirements,documents,is_active,created_at,updated_at,deleted_at,is_free,source_url,last_verified_at,max_stay_source_url,max_stay_updated_at)
SELECT id,destination_code,type,duration,max_stay,processing_time,fee,currency,requires_interview,is_multi_entry,requirements,documents,is_active,created_at,updated_at,deleted_at,is_free,source_url,last_verified_at,max_stay_source_url,max_stay_updated_at FROM visa_types;

CREATE TABLE __visa_eligibility_backup AS SELECT * FROM visa_eligibility;
CREATE TABLE __visa_eligibility_i18n_backup AS SELECT * FROM visa_eligibility_i18n;
CREATE TABLE __visa_eligibility_proposals_backup AS SELECT * FROM visa_eligibility_proposals;
CREATE TABLE __visa_types_i18n_backup AS SELECT * FROM visa_types_i18n;
CREATE TABLE __visa_type_affiliate_partners_backup AS SELECT * FROM visa_type_affiliate_partners;

DELETE FROM visa_eligibility_i18n;
DELETE FROM visa_eligibility;
DELETE FROM visa_eligibility_proposals;
DELETE FROM visa_types_i18n;
DELETE FROM visa_type_affiliate_partners;

DROP TABLE visa_types;
ALTER TABLE __new_visa_types RENAME TO visa_types;

CREATE UNIQUE INDEX visa_types_destination_code_type_unique ON visa_types (destination_code,type);
CREATE INDEX idx_visa_types_destination_type ON visa_types (destination_code,type);

INSERT INTO visa_types_i18n SELECT * FROM __visa_types_i18n_backup;
INSERT INTO visa_type_affiliate_partners SELECT * FROM __visa_type_affiliate_partners_backup;
INSERT INTO visa_eligibility SELECT * FROM __visa_eligibility_backup;
INSERT INTO visa_eligibility_i18n SELECT * FROM __visa_eligibility_i18n_backup;
INSERT INTO visa_eligibility_proposals SELECT * FROM __visa_eligibility_proposals_backup;

DROP TABLE __visa_types_i18n_backup;
DROP TABLE __visa_type_affiliate_partners_backup;
DROP TABLE __visa_eligibility_backup;
DROP TABLE __visa_eligibility_i18n_backup;
DROP TABLE __visa_eligibility_proposals_backup;

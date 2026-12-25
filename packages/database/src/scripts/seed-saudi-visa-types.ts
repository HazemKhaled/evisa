/**
 * Seed the Saudi visa types that are answerable by passport and that we do not
 * hold yet: Umrah and the Electronic Travel Authorization.
 *
 * Not run by anything. It prints the statements and writes them to a file, and
 * the operator decides whether to apply them:
 *
 *   node --experimental-strip-types packages/database/src/scripts/seed-saudi-visa-types.ts
 *   wrangler d1 execute DB --remote --config wrangler.migrations.production.jsonc --file ./seed-saudi-visa-types.sql
 *
 * Every value below comes from the Ministry of Foreign Affairs catalogue on
 * ksavisa.sa, read on 2026-12-25. The source URL travels with each row so the
 * site treats it as verified rather than as a placeholder.
 *
 * Umrah is eligibility_scope 'all': the catalogue says it is available to
 * Muslims of all nationalities, so it carries its own answer and has no
 * eligibility rows. ETA is 'passport': the catalogue says United Kingdom
 * citizens only, so it is a normal eligibility row for GB.
 */

const SA_UMRAH_URL = "https://ksavisa.sa/visa/umrah/details";
const SA_ETA_URL =
  "https://ksavisa.sa/visa/electronic-travel-authorization/details";

const requirements = (items: readonly string[]): string =>
  `'${JSON.stringify(items).replace(/'/g, "''")}'`;

const statements = [
  `-- Umrah: catalogue visaKind 5. Single entry 90 days validity / 90 days stay,
-- multiple entry 1 year validity / 90 days stay. Fee 80 USD refundable, plus
-- 10.50 digital services and 10.50 insurance digital services; insurance itself
-- varies by provider. Available year round except 15 Dhul Qa'dah to 15 Dhul
-- Hijjah. Applied for through nusuk.sa.
INSERT INTO visa_types (
  destination_code, type, duration, max_stay, processing_time, fee, currency,
  requires_interview, is_multi_entry, requirements, documents, is_active,
  is_free, source_url, last_verified_at, eligibility_scope
) VALUES (
  'SA', 'umrah', 90, 90, NULL, 80, 'USD',
  0, 1, ${requirements([
    "Available to Muslims of all nationalities",
    "Available year round except the Hajj season, 15 Dhul Qa'dah to 15 Dhul Hijjah",
    "Single entry: 90 days validity, 90 days stay. Multiple entry: 1 year validity, 90 days stay",
    "Apply through nusuk.sa",
  ])}, NULL, 1,
  0, '${SA_UMRAH_URL}', strftime('%s','now'), 'all'
);`,

  `-- ETA: catalogue visaKind 48. United Kingdom citizens, multiple entry,
-- 730 days validity, 180 days stay, 50 SAR, 1 to 3 working days.
INSERT INTO visa_types (
  destination_code, type, duration, max_stay, processing_time, fee, currency,
  requires_interview, is_multi_entry, requirements, documents, is_active,
  is_free, source_url, last_verified_at, eligibility_scope
) VALUES (
  'SA', 'eta', 730, 180, 3, 50, 'SAR',
  0, 1, ${requirements([
    "Citizens of the United Kingdom",
    "Multiple entry, 730 days validity, 180 days stay",
    "A separate application for each traveller, including children",
    "Not for work or Hajj",
  ])}, NULL, 1,
  0, '${SA_ETA_URL}', strftime('%s','now'), 'passport'
);`,

  `-- The ETA answer for the only passport it covers. Written as a select so the
-- new row's id is picked up without hardcoding it.
INSERT INTO visa_eligibility (
  destination_code, passport_code, visa_type_id, eligibility_status,
  max_stay_days, last_updated, is_active, source_url, last_verified_at,
  source_kind, source_urls
)
SELECT 'SA', 'GB', id, 'required', 180, strftime('%s','now'), 1,
       '${SA_ETA_URL}', strftime('%s','now'), 'authority',
       '${JSON.stringify([SA_ETA_URL])}'
FROM visa_types
WHERE destination_code = 'SA' AND type = 'eta' AND deleted_at IS NULL;`,
];

process.stdout.write(statements.join("\n\n") + "\n");

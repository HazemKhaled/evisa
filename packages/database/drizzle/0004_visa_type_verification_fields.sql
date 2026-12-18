-- Add verification fields to visa_types (HAZ-89, schema-only, no data backfill)
-- is_free: explicit free flag (default false); source_url: official source URL;
-- last_verified_at: timestamp of last verification against official source.
ALTER TABLE "visa_types" ADD COLUMN "is_free" integer DEFAULT 0 NOT NULL;
ALTER TABLE "visa_types" ADD COLUMN "source_url" text;
ALTER TABLE "visa_types" ADD COLUMN "last_verified_at" integer;
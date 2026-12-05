CREATE TABLE IF NOT EXISTS "country_pending_revisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"country_code" text NOT NULL,
	"locale" text,
	"field_diffs" text NOT NULL,
	"author_machine_id" text NOT NULL,
	"reason" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"reviewed_at" timestamp,
	"reviewed_by_user_id" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "visa_type_pending_revisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"visa_type_id" integer NOT NULL,
	"locale" text,
	"field_diffs" text NOT NULL,
	"author_machine_id" text NOT NULL,
	"reason" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"reviewed_at" timestamp,
	"reviewed_by_user_id" text
);
--> statement-breakpoint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'country_pending_revisions_country_code_countries_code_fk'
    ) THEN
        ALTER TABLE "country_pending_revisions"
          ADD CONSTRAINT "country_pending_revisions_country_code_countries_code_fk"
          FOREIGN KEY ("country_code") REFERENCES "public"."countries"("code")
          ON DELETE no action ON UPDATE no action;
    END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'visa_type_pending_revisions_visa_type_id_visa_types_id_fk'
    ) THEN
        ALTER TABLE "visa_type_pending_revisions"
          ADD CONSTRAINT "visa_type_pending_revisions_visa_type_id_visa_types_id_fk"
          FOREIGN KEY ("visa_type_id") REFERENCES "public"."visa_types"("id")
          ON DELETE no action ON UPDATE no action;
    END IF;
END $$;

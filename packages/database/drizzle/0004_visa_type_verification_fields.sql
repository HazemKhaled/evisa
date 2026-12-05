-- Schema-only: model unknown visa values. No data backfill.
ALTER TABLE "visa_types" ALTER COLUMN "fee" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "visa_types" ALTER COLUMN "duration" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "visa_types" ALTER COLUMN "processing_time" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "visa_types" ADD COLUMN "is_free" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "visa_types" ADD COLUMN "source_url" text;--> statement-breakpoint
ALTER TABLE "visa_types" ADD COLUMN "last_verified_at" timestamp;

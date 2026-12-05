CREATE TABLE IF NOT EXISTS "blog_post_pending_revisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"post_id" integer NOT NULL,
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
        SELECT 1 FROM pg_constraint WHERE conname = 'blog_post_pending_revisions_post_id_blog_posts_id_fk'
    ) THEN
        ALTER TABLE "blog_post_pending_revisions"
          ADD CONSTRAINT "blog_post_pending_revisions_post_id_blog_posts_id_fk"
          FOREIGN KEY ("post_id") REFERENCES "public"."blog_posts"("id")
          ON DELETE no action ON UPDATE no action;
    END IF;
END $$;

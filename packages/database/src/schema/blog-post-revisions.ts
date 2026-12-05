import { sql } from "drizzle-orm";
import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

import { blogPosts } from "./blog-posts";

/**
 * Pending change sets for already-published blog posts.
 * MCP agents write here; only a human session may approve/apply.
 */
export const blogPostPendingRevisions = pgTable("blog_post_pending_revisions", {
  id: serial("id").primaryKey(),
  postId: integer("post_id")
    .references(() => blogPosts.id)
    .notNull(),
  /** Locale this revision targets; null means post-level fields only. */
  locale: text("locale"),
  /** JSON object of field → { before, after } (or proposed values). */
  fieldDiffs: text("field_diffs").notNull(),
  authorMachineId: text("author_machine_id").notNull(),
  reason: text("reason"),
  /** pending | approved | rejected */
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at")
    .default(sql`now()`)
    .notNull(),
  reviewedAt: timestamp("reviewed_at"),
  reviewedByUserId: text("reviewed_by_user_id"),
});

export type BlogPostPendingRevision =
  typeof blogPostPendingRevisions.$inferSelect;
export type NewBlogPostPendingRevision =
  typeof blogPostPendingRevisions.$inferInsert;

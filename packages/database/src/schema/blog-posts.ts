import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";

export const blogPosts = sqliteTable(
  "blog_posts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slug: text("slug").notNull().unique(), // Globally unique slug for blog posts
    author: text("author").notNull(),
    destinations: text("destinations"), // Comma-separated country codes like "US,CA,FR"
    passports: text("passports"), // Comma-separated country codes like "US,CA"
    image: text("image"), // Single image URL for the post
    publishedAt: integer("published_at", { mode: "timestamp" }).notNull(),
    isPublished: integer("is_published", { mode: "boolean" })
      .default(true)
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
    deletedAt: integer("deleted_at", { mode: "timestamp" }),
  },
  table => [
    // Hotspots: blog listing by publish state + date (sitemap, blog index)
    index("idx_blog_posts_published_at").on(
      table.isPublished,
      table.publishedAt
    ),
  ]
);

export const blogPostsI18n = sqliteTable(
  "blog_posts_i18n",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    postId: integer("post_id")
      .references(() => blogPosts.id)
      .notNull(),
    locale: text("locale").notNull(), // e.g., "en", "ar", "es"
    title: text("title").notNull(),
    description: text("description").notNull(),
    content: text("content").notNull(), // Full markdown/HTML content
    metaKeywords: text("meta_keywords"), // SEO keywords
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
    /**
     * When this locale last passed the content lint on a publish. A locale
     * whose text changed after this point has to pass again before it goes
     * live; the ones that did not change are only reported, so a one-line
     * correction to an old article is not held hostage by its backlog.
     */
    lintedAt: integer("linted_at", { mode: "timestamp" }),
  },
  table => [
    // Ensure slug is unique per locale
    unique().on(table.postId, table.locale),
    // Hotspot: i18n lookup by post + locale
    index("idx_blog_posts_i18n_post_locale").on(table.postId, table.locale),
  ]
);

export const blogTags = sqliteTable("blog_tags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .default(sql`(strftime('%s', 'now'))`)
    .notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .default(sql`(strftime('%s', 'now'))`)
    .$onUpdate(() => sql`(strftime('%s', 'now'))`)
    .notNull(),
});

export const blogTagsI18n = sqliteTable(
  "blog_tags_i18n",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    tagId: integer("tag_id")
      .references(() => blogTags.id)
      .notNull(),
    locale: text("locale").notNull(),
    name: text("name").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .$onUpdate(() => sql`(strftime('%s', 'now'))`)
      .notNull(),
  },
  table => [
    unique().on(table.tagId, table.locale),
    index("idx_blog_tags_i18n_tag_locale").on(table.tagId, table.locale),
  ]
);

export const blogPostTags = sqliteTable(
  "blog_post_tags",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    postId: integer("post_id")
      .references(() => blogPosts.id)
      .notNull(),
    tagId: integer("tag_id")
      .references(() => blogTags.id)
      .notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .default(sql`(strftime('%s', 'now'))`)
      .notNull(),
  },
  table => [
    // Ensure unique post-tag combinations
    unique().on(table.postId, table.tagId),
  ]
);

export type BlogPost = typeof blogPosts.$inferSelect;
export type NewBlogPost = typeof blogPosts.$inferInsert;
export type BlogPostI18n = typeof blogPostsI18n.$inferSelect;
export type NewBlogPostI18n = typeof blogPostsI18n.$inferInsert;
export type BlogTag = typeof blogTags.$inferSelect;
export type NewBlogTag = typeof blogTags.$inferInsert;


CREATE TABLE `blog_tags_i18n` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tag_id` integer NOT NULL,
	`locale` text NOT NULL,
	`name` text NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	FOREIGN KEY (`tag_id`) REFERENCES `blog_tags`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_blog_tags_i18n_tag_locale` ON `blog_tags_i18n` (`tag_id`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `blog_tags_i18n_tag_id_locale_unique` ON `blog_tags_i18n` (`tag_id`,`locale`);--> statement-breakpoint
ALTER TABLE `visa_types_i18n` ADD `requirements` text;--> statement-breakpoint
ALTER TABLE `visa_types_i18n` ADD `documents` text;
CREATE TABLE `affiliate_partners` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`domain` text NOT NULL,
	`base_url` text NOT NULL,
	`slug` text NOT NULL,
	`logo_url` text,
	`commission_rate` real,
	`is_active` integer DEFAULT true NOT NULL,
	`is_available` integer DEFAULT true NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`country_restrictions` text,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `affiliate_partners_slug_unique` ON `affiliate_partners` (`slug`);--> statement-breakpoint
CREATE TABLE `visa_type_affiliate_partners` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`visa_type_id` integer NOT NULL,
	`affiliate_partner_id` integer NOT NULL,
	`is_available` integer DEFAULT true NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`visa_type_id`) REFERENCES `visa_types`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`affiliate_partner_id`) REFERENCES `affiliate_partners`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_vtap_visa_type` ON `visa_type_affiliate_partners` (`visa_type_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `visa_type_affiliate_partners_visa_type_id_affiliate_partner_id_unique` ON `visa_type_affiliate_partners` (`visa_type_id`,`affiliate_partner_id`);--> statement-breakpoint
CREATE TABLE `blog_post_tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`post_id` integer NOT NULL,
	`tag_id` integer NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `blog_posts`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`tag_id`) REFERENCES `blog_tags`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blog_post_tags_post_id_tag_id_unique` ON `blog_post_tags` (`post_id`,`tag_id`);--> statement-breakpoint
CREATE TABLE `blog_posts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`author` text NOT NULL,
	`destinations` text,
	`passports` text,
	`image` text,
	`published_at` integer NOT NULL,
	`is_published` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blog_posts_slug_unique` ON `blog_posts` (`slug`);--> statement-breakpoint
CREATE INDEX `idx_blog_posts_published_at` ON `blog_posts` (`is_published`,`published_at`);--> statement-breakpoint
CREATE TABLE `blog_posts_i18n` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`post_id` integer NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`content` text NOT NULL,
	`meta_keywords` text,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `blog_posts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_blog_posts_i18n_post_locale` ON `blog_posts_i18n` (`post_id`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `blog_posts_i18n_post_id_locale_unique` ON `blog_posts_i18n` (`post_id`,`locale`);--> statement-breakpoint
CREATE TABLE `blog_tags` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blog_tags_slug_unique` ON `blog_tags` (`slug`);--> statement-breakpoint
CREATE TABLE `countries` (
	`code` text PRIMARY KEY NOT NULL,
	`continent` text NOT NULL,
	`region` text,
	`hero_image` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_countries_is_active` ON `countries` (`is_active`);--> statement-breakpoint
CREATE TABLE `countries_i18n` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`country_code` text NOT NULL,
	`locale` text NOT NULL,
	`name` text NOT NULL,
	`name_long` text,
	`about` text,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	FOREIGN KEY (`country_code`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_countries_i18n_country_locale` ON `countries_i18n` (`country_code`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `countries_i18n_country_code_locale_unique` ON `countries_i18n` (`country_code`,`locale`);--> statement-breakpoint
CREATE TABLE `visa_eligibility` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`destination_code` text NOT NULL,
	`passport_code` text NOT NULL,
	`visa_type_id` integer NOT NULL,
	`eligibility_status` text NOT NULL,
	`max_stay_days` integer,
	`last_updated` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`destination_code`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`passport_code`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`visa_type_id`) REFERENCES `visa_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_visa_eligibility_passport_destination` ON `visa_eligibility` (`passport_code`,`destination_code`);--> statement-breakpoint
CREATE UNIQUE INDEX `visa_eligibility_destination_code_passport_code_visa_type_id_unique` ON `visa_eligibility` (`destination_code`,`passport_code`,`visa_type_id`);--> statement-breakpoint
CREATE TABLE `visa_eligibility_i18n` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`visa_eligibility_id` integer NOT NULL,
	`locale` text NOT NULL,
	`notes` text,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	FOREIGN KEY (`visa_eligibility_id`) REFERENCES `visa_eligibility`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `visa_eligibility_i18n_visa_eligibility_id_locale_unique` ON `visa_eligibility_i18n` (`visa_eligibility_id`,`locale`);--> statement-breakpoint
CREATE TABLE `visa_types` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`destination_code` text NOT NULL,
	`type` text NOT NULL,
	`duration` integer NOT NULL,
	`max_stay` integer,
	`processing_time` integer NOT NULL,
	`fee` real NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`requires_interview` integer DEFAULT false NOT NULL,
	`is_multi_entry` integer DEFAULT false NOT NULL,
	`requirements` text,
	`documents` text,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`destination_code`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_visa_types_destination_type` ON `visa_types` (`destination_code`,`type`);--> statement-breakpoint
CREATE UNIQUE INDEX `visa_types_destination_code_type_unique` ON `visa_types` (`destination_code`,`type`);--> statement-breakpoint
CREATE TABLE `visa_types_i18n` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`visa_type_id` integer NOT NULL,
	`locale` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	FOREIGN KEY (`visa_type_id`) REFERENCES `visa_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_visa_types_i18n_type_locale` ON `visa_types_i18n` (`visa_type_id`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `visa_types_i18n_visa_type_id_locale_unique` ON `visa_types_i18n` (`visa_type_id`,`locale`);
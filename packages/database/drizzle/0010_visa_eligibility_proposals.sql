CREATE TABLE `visa_eligibility_proposals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`destination_code` text NOT NULL,
	`passport_code` text NOT NULL,
	`visa_type_id` integer NOT NULL,
	`current_status` text,
	`current_max_stay_days` integer,
	`travelnow_status` text NOT NULL,
	`travelnow_max_stay_days` integer,
	`travelnow_observed_at` integer NOT NULL,
	`riedel_status` text NOT NULL,
	`riedel_max_stay_days` integer,
	`riedel_observed_at` integer NOT NULL,
	`riedel_revision` text,
	`change_kind` text NOT NULL,
	`state` text DEFAULT 'pending' NOT NULL,
	`detected_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`updated_at` integer DEFAULT (strftime('%s', 'now')) NOT NULL,
	`decided_by` text,
	`decided_at` integer,
	`decision_note` text,
	`applied_source` text,
	FOREIGN KEY (`destination_code`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`passport_code`) REFERENCES `countries`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`visa_type_id`) REFERENCES `visa_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_visa_eligibility_proposals_state` ON `visa_eligibility_proposals` (`state`,`detected_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_visa_eligibility_proposals_rule` ON `visa_eligibility_proposals` (`destination_code`,`passport_code`,`visa_type_id`);
CREATE TABLE `media_upload_links` (
	`id` text PRIMARY KEY,
	`created_by` text NOT NULL,
	`folder` text DEFAULT '' NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text
);
--> statement-breakpoint
ALTER TABLE `media` ADD `version` integer DEFAULT 1 NOT NULL;
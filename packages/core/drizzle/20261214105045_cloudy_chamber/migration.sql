ALTER TABLE `media` ADD `caption` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `media` ADD `folder` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `media` ADD `focus_x` real;--> statement-breakpoint
ALTER TABLE `media` ADD `focus_y` real;--> statement-breakpoint
CREATE INDEX `media_folder` ON `media` (`folder`,`uploaded_at`,`id`);
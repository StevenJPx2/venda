CREATE TABLE `content_comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`collection` text NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`email` text,
	`body` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `content_comments_entry` ON `content_comments` (`collection`,`slug`,`status`,`id`);--> statement-breakpoint
CREATE INDEX `content_comments_status` ON `content_comments` (`status`,`id`);
CREATE TABLE `content_previews` (
	`token_hash` text PRIMARY KEY,
	`collection` text NOT NULL,
	`slug` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `content_previews_expiry` ON `content_previews` (`expires_at`);
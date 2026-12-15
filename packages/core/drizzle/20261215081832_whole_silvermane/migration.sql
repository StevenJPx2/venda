CREATE TABLE `media_usage` (
	`media_id` text NOT NULL,
	`collection` text NOT NULL,
	`slug` text NOT NULL,
	`source` text NOT NULL,
	CONSTRAINT `media_usage_pk` PRIMARY KEY(`media_id`, `collection`, `slug`, `source`)
);
--> statement-breakpoint
CREATE INDEX `content_entries_published_at` ON `content_entries` (`published_at`);--> statement-breakpoint
CREATE INDEX `content_entries_unpublish_at` ON `content_entries` (`unpublish_at`);--> statement-breakpoint
CREATE INDEX `media_usage_media` ON `media_usage` (`media_id`,`collection`,`slug`);
--> statement-breakpoint
CREATE VIRTUAL TABLE `content_entries_search` USING fts5(`slug`, `data_json`, content='content_entries', content_rowid='rowid', tokenize='trigram');--> statement-breakpoint
CREATE VIRTUAL TABLE `content_work_search` USING fts5(`slug`, `data_json`, content='content_work', content_rowid='rowid', tokenize='trigram');--> statement-breakpoint
CREATE VIRTUAL TABLE `media_search` USING fts5(`name`, `alt`, `caption`, tokenize='trigram');--> statement-breakpoint
INSERT INTO `content_entries_search`(`content_entries_search`) VALUES('rebuild');--> statement-breakpoint
INSERT INTO `content_work_search`(`content_work_search`) VALUES('rebuild');--> statement-breakpoint
INSERT INTO `media_search`(`rowid`, `name`, `alt`, `caption`) SELECT `rowid`, `name`, `alt`, `caption` FROM `media`;--> statement-breakpoint
INSERT OR IGNORE INTO `media_usage`(`media_id`, `collection`, `slug`, `source`) SELECT `media`.`id`, `content_entries`.`collection`, `content_entries`.`slug`, 'entry' FROM `media` JOIN `content_entries` ON instr(`content_entries`.`data_json`, '/media/' || `media`.`id` || '/') > 0;--> statement-breakpoint
INSERT OR IGNORE INTO `media_usage`(`media_id`, `collection`, `slug`, `source`) SELECT `media`.`id`, `content_work`.`collection`, `content_work`.`slug`, 'work' FROM `media` JOIN `content_work` ON instr(`content_work`.`data_json`, '/media/' || `media`.`id` || '/') > 0 OR instr(`content_work`.`extra_json`, '/media/' || `media`.`id` || '/') > 0;--> statement-breakpoint
CREATE TRIGGER `content_entries_search_ai` AFTER INSERT ON `content_entries` BEGIN INSERT INTO `content_entries_search`(`rowid`, `slug`, `data_json`) VALUES(NEW.`rowid`, NEW.`slug`, NEW.`data_json`); END;--> statement-breakpoint
CREATE TRIGGER `content_entries_search_ad` AFTER DELETE ON `content_entries` BEGIN INSERT INTO `content_entries_search`(`content_entries_search`, `rowid`, `slug`, `data_json`) VALUES('delete', OLD.`rowid`, OLD.`slug`, OLD.`data_json`); END;--> statement-breakpoint
CREATE TRIGGER `content_entries_search_au` AFTER UPDATE ON `content_entries` BEGIN INSERT INTO `content_entries_search`(`content_entries_search`, `rowid`, `slug`, `data_json`) VALUES('delete', OLD.`rowid`, OLD.`slug`, OLD.`data_json`); INSERT INTO `content_entries_search`(`rowid`, `slug`, `data_json`) VALUES(NEW.`rowid`, NEW.`slug`, NEW.`data_json`); END;--> statement-breakpoint
CREATE TRIGGER `content_work_search_ai` AFTER INSERT ON `content_work` BEGIN INSERT INTO `content_work_search`(`rowid`, `slug`, `data_json`) VALUES(NEW.`rowid`, NEW.`slug`, NEW.`data_json`); END;--> statement-breakpoint
CREATE TRIGGER `content_work_search_ad` AFTER DELETE ON `content_work` BEGIN INSERT INTO `content_work_search`(`content_work_search`, `rowid`, `slug`, `data_json`) VALUES('delete', OLD.`rowid`, OLD.`slug`, OLD.`data_json`); END;--> statement-breakpoint
CREATE TRIGGER `content_work_search_au` AFTER UPDATE ON `content_work` BEGIN INSERT INTO `content_work_search`(`content_work_search`, `rowid`, `slug`, `data_json`) VALUES('delete', OLD.`rowid`, OLD.`slug`, OLD.`data_json`); INSERT INTO `content_work_search`(`rowid`, `slug`, `data_json`) VALUES(NEW.`rowid`, NEW.`slug`, NEW.`data_json`); END;--> statement-breakpoint
CREATE TRIGGER `media_search_ai` AFTER INSERT ON `media` BEGIN INSERT INTO `media_search`(`rowid`, `name`, `alt`, `caption`) VALUES(NEW.`rowid`, NEW.`name`, NEW.`alt`, NEW.`caption`); END;--> statement-breakpoint
CREATE TRIGGER `media_search_au` AFTER UPDATE ON `media` BEGIN UPDATE `media_search` SET `name` = NEW.`name`, `alt` = NEW.`alt`, `caption` = NEW.`caption` WHERE `rowid` = NEW.`rowid`; END;--> statement-breakpoint
CREATE TRIGGER `media_search_ad` AFTER DELETE ON `media` BEGIN DELETE FROM `media_search` WHERE `rowid` = OLD.`rowid`; END;--> statement-breakpoint
CREATE TRIGGER `media_usage_entry_ai` AFTER INSERT ON `content_entries` BEGIN INSERT OR IGNORE INTO `media_usage`(`media_id`, `collection`, `slug`, `source`) SELECT `id`, NEW.`collection`, NEW.`slug`, 'entry' FROM `media` WHERE instr(NEW.`data_json`, '/media/' || `id` || '/') > 0; END;--> statement-breakpoint
CREATE TRIGGER `media_usage_entry_au` AFTER UPDATE ON `content_entries` BEGIN DELETE FROM `media_usage` WHERE `source` = 'entry' AND ((`collection` = OLD.`collection` AND `slug` = OLD.`slug`) OR (`collection` = NEW.`collection` AND `slug` = NEW.`slug`)); INSERT OR IGNORE INTO `media_usage`(`media_id`, `collection`, `slug`, `source`) SELECT `id`, NEW.`collection`, NEW.`slug`, 'entry' FROM `media` WHERE instr(NEW.`data_json`, '/media/' || `id` || '/') > 0; END;--> statement-breakpoint
CREATE TRIGGER `media_usage_entry_ad` AFTER DELETE ON `content_entries` BEGIN DELETE FROM `media_usage` WHERE `source` = 'entry' AND `collection` = OLD.`collection` AND `slug` = OLD.`slug`; END;--> statement-breakpoint
CREATE TRIGGER `media_usage_work_ai` AFTER INSERT ON `content_work` BEGIN INSERT OR IGNORE INTO `media_usage`(`media_id`, `collection`, `slug`, `source`) SELECT `id`, NEW.`collection`, NEW.`slug`, 'work' FROM `media` WHERE instr(NEW.`data_json`, '/media/' || `id` || '/') > 0 OR instr(NEW.`extra_json`, '/media/' || `id` || '/') > 0; END;--> statement-breakpoint
CREATE TRIGGER `media_usage_work_au` AFTER UPDATE ON `content_work` BEGIN DELETE FROM `media_usage` WHERE `source` = 'work' AND ((`collection` = OLD.`collection` AND `slug` = OLD.`slug`) OR (`collection` = NEW.`collection` AND `slug` = NEW.`slug`)); INSERT OR IGNORE INTO `media_usage`(`media_id`, `collection`, `slug`, `source`) SELECT `id`, NEW.`collection`, NEW.`slug`, 'work' FROM `media` WHERE instr(NEW.`data_json`, '/media/' || `id` || '/') > 0 OR instr(NEW.`extra_json`, '/media/' || `id` || '/') > 0; END;--> statement-breakpoint
CREATE TRIGGER `media_usage_work_ad` AFTER DELETE ON `content_work` BEGIN DELETE FROM `media_usage` WHERE `source` = 'work' AND `collection` = OLD.`collection` AND `slug` = OLD.`slug`; END;--> statement-breakpoint
CREATE TRIGGER `media_usage_media_ad` AFTER DELETE ON `media` BEGIN DELETE FROM `media_usage` WHERE `media_id` = OLD.`id`; END;--> statement-breakpoint
CREATE TRIGGER `media_usage_media_ai` AFTER INSERT ON `media` BEGIN INSERT OR IGNORE INTO `media_usage`(`media_id`, `collection`, `slug`, `source`) SELECT NEW.`id`, `collection`, `slug`, 'entry' FROM `content_entries` WHERE instr(`data_json`, '/media/' || NEW.`id` || '/') > 0; INSERT OR IGNORE INTO `media_usage`(`media_id`, `collection`, `slug`, `source`) SELECT NEW.`id`, `collection`, `slug`, 'work' FROM `content_work` WHERE instr(`data_json`, '/media/' || NEW.`id` || '/') > 0 OR instr(`extra_json`, '/media/' || NEW.`id` || '/') > 0; END;
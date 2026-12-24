-- Additive and idempotent; existing photos remain available without tags.
CREATE TABLE IF NOT EXISTS `website_media_tags` (
	`media_id` text PRIMARY KEY NOT NULL,
	`category` text DEFAULT '' NOT NULL,
	`division` text DEFAULT '' NOT NULL,
	`season` integer,
	FOREIGN KEY (`media_id`) REFERENCES `website_media`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "website_media_tag_season" CHECK("website_media_tags"."season" IS NULL OR ("website_media_tags"."season" BETWEEN 1900 AND 2100))
);

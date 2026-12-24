-- Additive: safe to run on the existing development database.
CREATE TABLE IF NOT EXISTS `website_content` (
	`year` integer PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`published` text NOT NULL,
	`draft` text,
	`previous` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `website_media` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`alt` text NOT NULL,
	`bytes` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`created_at` text NOT NULL,
	`body` blob NOT NULL,
	CONSTRAINT "website_media_size" CHECK("website_media"."bytes" > 0 AND "website_media"."bytes" <= 300000)
);

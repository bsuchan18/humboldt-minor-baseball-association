-- Additive and idempotent: safe to run again on every deployment.
CREATE TABLE IF NOT EXISTS `contact_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`topic` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text NOT NULL,
	`message` text NOT NULL,
	`created_at` text NOT NULL,
	`handled` integer DEFAULT 0 NOT NULL,
	`alert` text DEFAULT 'off' NOT NULL
);

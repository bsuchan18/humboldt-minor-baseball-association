-- Existing development accounts were provisioned directly in this table.
-- Create it only when it does not exist (for local and fresh environments).
CREATE TABLE IF NOT EXISTS `volunteers` (
  `email` text PRIMARY KEY COLLATE NOCASE NOT NULL,
  `role` text NOT NULL CHECK (`role` IN ('Editor','Coach','Grounds'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `volunteer_access_history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`previous_role` text,
	`role` text NOT NULL,
	`previous_active` integer,
	`active` integer NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `volunteer_accounts` (
	`email` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`updated_at` text NOT NULL,
	`updated_by` text NOT NULL,
	`mutation_id` text,
	CONSTRAINT "volunteer_role" CHECK("volunteer_accounts"."role" IN ('Administrator','Editor','Coach','Grounds')),
	CONSTRAINT "volunteer_active" CHECK("volunteer_accounts"."active" IN (0,1))
);
--> statement-breakpoint
-- Copy only once per email. Existing managed accounts (including disabled
-- records) are never overwritten when the deployment reruns this migration.
INSERT OR IGNORE INTO volunteer_accounts (email,role,active,updated_at,updated_by)
SELECT lower(trim(email)), role, 1, strftime('%Y-%m-%dT%H:%M:%fZ','now'), 'Legacy import'
FROM volunteers WHERE role IN ('Editor','Coach','Grounds') AND trim(email) <> '';

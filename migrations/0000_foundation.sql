CREATE TABLE `forms` (
	`year` integer NOT NULL,
	`division` text NOT NULL,
	`url` text NOT NULL,
	PRIMARY KEY(`year`, `division`)
);
--> statement-breakpoint
CREATE TABLE `seasons` (
	`year` integer PRIMARY KEY NOT NULL,
	`site` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `registration_totals` (
	`year` integer NOT NULL,
	`division` text NOT NULL,
	`count` integer NOT NULL,
	`updated` text NOT NULL,
	`source` text NOT NULL,
	PRIMARY KEY(`year`, `division`)
);

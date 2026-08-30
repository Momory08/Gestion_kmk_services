CREATE TABLE `services` (
	`id` text PRIMARY KEY NOT NULL,
	`nom` text NOT NULL,
	`prefixe` text NOT NULL,
	`modules` text NOT NULL,
	`nom_entreprise` text,
	`logo` text,
	`couleur_primaire` text,
	`pied_page` text,
	`telephone` text,
	`email` text,
	`adresse` text,
	`actif` integer DEFAULT true NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `services_prefixe_unique` ON `services` (`prefixe`);--> statement-breakpoint
ALTER TABLE `users` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `clients` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `prestations` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `depenses` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `recettes` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `employes` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `stocks` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `mouvements_stock` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `journal` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `factures` ADD `service_id` text REFERENCES services(id);--> statement-breakpoint
ALTER TABLE `devis` ADD `service_id` text REFERENCES services(id);
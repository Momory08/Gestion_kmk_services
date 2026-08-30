CREATE TABLE `matieres` (
	`id` text PRIMARY KEY NOT NULL,
	`service_id` text,
	`nom` text NOT NULL,
	`couleur` text DEFAULT '#6f42c1' NOT NULL,
	`actif` integer DEFAULT true NOT NULL,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `apprenants` (
	`id` text PRIMARY KEY NOT NULL,
	`service_id` text,
	`nom` text NOT NULL,
	`telephone` text,
	`email` text,
	`matiere_id` text,
	`statut` text DEFAULT 'en_cours' NOT NULL,
	`niveau` text,
	`date_inscription` integer,
	`date_fin_prevue` integer,
	`notes` text,
	`actif` integer DEFAULT true NOT NULL,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`matiere_id`) REFERENCES `matieres`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "statut_check" CHECK("statut" IN ('inscrit', 'en_cours', 'termine', 'abandonne')),
	CONSTRAINT "niveau_check" CHECK("niveau" IN ('debutant', 'intermediaire', 'avance'))
);
--> statement-breakpoint
CREATE TABLE `creneaux` (
	`id` text PRIMARY KEY NOT NULL,
	`apprenant_id` text NOT NULL,
	`jour` integer NOT NULL,
	`heure_debut` text NOT NULL,
	`heure_fin` text NOT NULL,
	FOREIGN KEY (`apprenant_id`) REFERENCES `apprenants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `seances` (
	`id` text PRIMARY KEY NOT NULL,
	`service_id` text,
	`apprenant_id` text NOT NULL,
	`date` integer NOT NULL,
	`heure_debut` text,
	`heure_fin` text,
	`statut_presence` text,
	`note` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`apprenant_id`) REFERENCES `apprenants`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "statut_presence_check" CHECK("statut_presence" IN ('present', 'absent', 'retard', 'excuse'))
);

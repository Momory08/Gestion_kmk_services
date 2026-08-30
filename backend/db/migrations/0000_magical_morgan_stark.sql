CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`nom` text NOT NULL,
	`email` text NOT NULL,
	`password` text NOT NULL,
	`role` text DEFAULT 'employe' NOT NULL,
	`telephone` text,
	`actif` integer DEFAULT true NOT NULL,
	`reset_password_token` text,
	`reset_password_expire` integer,
	`created_at` integer,
	`updated_at` integer,
	CONSTRAINT "role_check" CHECK("role" IN ('admin', 'employe'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `clients` (
	`id` text PRIMARY KEY NOT NULL,
	`nom` text NOT NULL,
	`telephone` text NOT NULL,
	`email` text,
	`adresse` text,
	`entreprise` text,
	`notes` text,
	`actif` integer DEFAULT true NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `prestations` (
	`id` text PRIMARY KEY NOT NULL,
	`nom` text NOT NULL,
	`description` text,
	`categorie` text NOT NULL,
	`prix_unitaire` real NOT NULL,
	`unite` text DEFAULT 'forfait' NOT NULL,
	`actif` integer DEFAULT true NOT NULL,
	`created_at` integer,
	`updated_at` integer,
	CONSTRAINT "categorie_check" CHECK("categorie" IN ('developpement_web', 'maintenance_informatique', 'installation_windows', 'reparation_ordinateurs', 'reseaux_informatiques', 'formation_informatique', 'creation_affiches', 'vente_materiel', 'autre'))
);
--> statement-breakpoint
CREATE TABLE `depenses` (
	`id` text PRIMARY KEY NOT NULL,
	`categorie` text NOT NULL,
	`description` text NOT NULL,
	`montant` real NOT NULL,
	`date` integer NOT NULL,
	`mode_paiement` text DEFAULT 'especes' NOT NULL,
	`justificatif` text,
	`cree_par` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`cree_par`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "categorie_check" CHECK("categorie" IN ('achat_materiel', 'transport', 'internet', 'electricite', 'salaires', 'loyer', 'fournitures', 'autre')),
	CONSTRAINT "mode_paiement_check" CHECK("mode_paiement" IN ('especes', 'virement', 'cheque', 'mobile_money'))
);
--> statement-breakpoint
CREATE TABLE `recettes` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text,
	`facture_id` text,
	`description` text NOT NULL,
	`montant` real NOT NULL,
	`date` integer NOT NULL,
	`mode_paiement` text DEFAULT 'especes' NOT NULL,
	`cree_par` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`facture_id`) REFERENCES `factures`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cree_par`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "mode_paiement_check" CHECK("mode_paiement" IN ('especes', 'virement', 'cheque', 'mobile_money'))
);
--> statement-breakpoint
CREATE TABLE `employes` (
	`id` text PRIMARY KEY NOT NULL,
	`nom` text NOT NULL,
	`fonction` text NOT NULL,
	`telephone` text NOT NULL,
	`email` text,
	`salaire` real NOT NULL,
	`date_embauche` integer NOT NULL,
	`adresse` text,
	`actif` integer DEFAULT true NOT NULL,
	`user_id` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `stocks` (
	`id` text PRIMARY KEY NOT NULL,
	`nom` text NOT NULL,
	`categorie` text NOT NULL,
	`reference` text,
	`quantite` integer DEFAULT 0 NOT NULL,
	`seuil_alerte` integer DEFAULT 5 NOT NULL,
	`prix_achat` real,
	`prix_vente` real,
	`fournisseur` text,
	`description` text,
	`created_at` integer,
	`updated_at` integer,
	CONSTRAINT "categorie_check" CHECK("categorie" IN ('ordinateurs', 'claviers', 'souris', 'disques_durs', 'imprimantes', 'cables_reseau', 'autre'))
);
--> statement-breakpoint
CREATE TABLE `mouvements_stock` (
	`id` text PRIMARY KEY NOT NULL,
	`produit_id` text NOT NULL,
	`type` text NOT NULL,
	`quantite` integer NOT NULL,
	`motif` text,
	`date` integer,
	`cree_par` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`produit_id`) REFERENCES `stocks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`cree_par`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "type_check" CHECK("type" IN ('entree', 'sortie'))
);
--> statement-breakpoint
CREATE TABLE `journal` (
	`id` text PRIMARY KEY NOT NULL,
	`utilisateur_id` text,
	`action` text NOT NULL,
	`module` text NOT NULL,
	`details` text,
	`ip` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`utilisateur_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `counters` (
	`id` text PRIMARY KEY NOT NULL,
	`seq` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `parametres` (
	`id` text PRIMARY KEY NOT NULL,
	`nom_entreprise` text DEFAULT 'KMK Prestation Services' NOT NULL,
	`telephone` text DEFAULT '' NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`adresse` text DEFAULT '' NOT NULL,
	`site_web` text DEFAULT '' NOT NULL,
	`logo` text DEFAULT '' NOT NULL,
	`couleur_primaire` text DEFAULT '#0d6efd' NOT NULL,
	`couleur_secondaire` text DEFAULT '#6c757d' NOT NULL,
	`devise` text DEFAULT 'GNF' NOT NULL,
	`taux_tva` real DEFAULT 0 NOT NULL,
	`pied_page` text DEFAULT 'Merci pour votre confiance' NOT NULL,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `factures` (
	`id` text PRIMARY KEY NOT NULL,
	`numero` text,
	`client_id` text NOT NULL,
	`sous_total` real NOT NULL,
	`remise` real DEFAULT 0 NOT NULL,
	`tva` real DEFAULT 0 NOT NULL,
	`total` real NOT NULL,
	`statut` text DEFAULT 'brouillon' NOT NULL,
	`date_echeance` integer,
	`notes` text,
	`montant_paye` real DEFAULT 0 NOT NULL,
	`cree_par` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cree_par`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "statut_check" CHECK("statut" IN ('brouillon', 'envoyee', 'payee', 'annulee'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `factures_numero_unique` ON `factures` (`numero`);--> statement-breakpoint
CREATE TABLE `facture_lignes` (
	`id` text PRIMARY KEY NOT NULL,
	`facture_id` text NOT NULL,
	`prestation_id` text,
	`designation` text NOT NULL,
	`quantite` integer NOT NULL,
	`prix_unitaire` real NOT NULL,
	`total` real NOT NULL,
	FOREIGN KEY (`facture_id`) REFERENCES `factures`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prestation_id`) REFERENCES `prestations`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `facture_paiements` (
	`id` text PRIMARY KEY NOT NULL,
	`facture_id` text NOT NULL,
	`montant` real NOT NULL,
	`date` integer,
	`mode_paiement` text DEFAULT 'especes' NOT NULL,
	`note` text,
	FOREIGN KEY (`facture_id`) REFERENCES `factures`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "mode_paiement_check" CHECK("mode_paiement" IN ('especes', 'virement', 'cheque', 'mobile_money'))
);
--> statement-breakpoint
CREATE TABLE `devis` (
	`id` text PRIMARY KEY NOT NULL,
	`numero` text,
	`client_id` text NOT NULL,
	`sous_total` real NOT NULL,
	`remise` real DEFAULT 0 NOT NULL,
	`tva` real DEFAULT 0 NOT NULL,
	`total` real NOT NULL,
	`statut` text DEFAULT 'brouillon' NOT NULL,
	`validite_jours` integer DEFAULT 30 NOT NULL,
	`notes` text,
	`facture_id` text,
	`cree_par` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`facture_id`) REFERENCES `factures`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cree_par`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "statut_check" CHECK("statut" IN ('brouillon', 'envoye', 'accepte', 'refuse', 'converti'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `devis_numero_unique` ON `devis` (`numero`);--> statement-breakpoint
CREATE TABLE `devis_lignes` (
	`id` text PRIMARY KEY NOT NULL,
	`devis_id` text NOT NULL,
	`prestation_id` text,
	`designation` text NOT NULL,
	`quantite` integer NOT NULL,
	`prix_unitaire` real NOT NULL,
	`total` real NOT NULL,
	FOREIGN KEY (`devis_id`) REFERENCES `devis`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prestation_id`) REFERENCES `prestations`(`id`) ON UPDATE no action ON DELETE no action
);

const { randomUUID } = require('crypto');
const { sql } = require('drizzle-orm');
const { relations } = require('drizzle-orm');
const { sqliteTable, text, integer, real, check } = require('drizzle-orm/sqlite-core');

// Helpers communs -----------------------------------------------------------
const pk = () => text('id').primaryKey().$defaultFn(() => randomUUID());
const createdAt = () => integer('created_at', { mode: 'timestamp_ms' }).$defaultFn(() => new Date());
const updatedAt = () => integer('updated_at', { mode: 'timestamp_ms' }).$defaultFn(() => new Date()).$onUpdate(() => new Date());
const bool = (name, def) => integer(name, { mode: 'boolean' }).notNull().default(def);
// FK vers le centre / service. Nullable : permet le backfill sans reconstruire
// les tables ; l'obligation est appliquée côté middleware (resolveService).
const serviceRef = () => text('service_id').references(() => services._id);

// Enums (valeurs autorisées, reprises 1:1 des modèles Mongoose) -------------
const ROLES = ['admin', 'employe'];
const CATEGORIES_PRESTATION = ['developpement_web', 'maintenance_informatique', 'installation_windows', 'reparation_ordinateurs', 'reseaux_informatiques', 'formation_informatique', 'creation_affiches', 'vente_materiel', 'autre'];
const CATEGORIES_DEPENSE = ['achat_materiel', 'transport', 'internet', 'electricite', 'salaires', 'loyer', 'fournitures', 'autre'];
const MODES_PAIEMENT = ['especes', 'virement', 'cheque', 'mobile_money'];
const CATEGORIES_STOCK = ['ordinateurs', 'claviers', 'souris', 'disques_durs', 'imprimantes', 'cables_reseau', 'autre'];
const STATUTS_FACTURE = ['brouillon', 'envoyee', 'payee', 'annulee'];
const STATUTS_DEVIS = ['brouillon', 'envoye', 'accepte', 'refuse', 'converti'];
const TYPES_MOUVEMENT = ['entree', 'sortie'];
const STATUTS_APPRENANT = ['inscrit', 'en_cours', 'termine', 'abandonne'];
const NIVEAUX_APPRENANT = ['debutant', 'intermediaire', 'avance'];
const STATUTS_PRESENCE = ['present', 'absent', 'retard', 'excuse'];
// Modules activables par centre (contrôle d'accès + affichage du menu)
// 'apprenants' débloque les 3 écrans Formation (apprenants + emploi du temps + présences)
const MODULES = ['dashboard', 'clients', 'prestations', 'devis', 'factures', 'recettes', 'depenses', 'rapports', 'employes', 'stocks', 'apprenants'];

const enumCheck = (col, values) => check(`${col}_check`, sql.raw(`"${col}" IN (${values.map(v => `'${v}'`).join(', ')})`));

// services (centres / activités : informatique, formation, décoration...) --
const services = sqliteTable('services', {
  _id: pk(),
  nom: text('nom').notNull(),
  prefixe: text('prefixe').notNull().unique(), // préfixe des numéros : KMK, FORM, DECO
  modules: text('modules', { mode: 'json' }).notNull().$default(() => MODULES), // JSON array
  // Entête des documents PDF, propre à chaque centre
  nomEntreprise: text('nom_entreprise'),
  logo: text('logo'),
  couleurPrimaire: text('couleur_primaire'),
  piedPage: text('pied_page'),
  telephone: text('telephone'),
  email: text('email'),
  adresse: text('adresse'),
  actif: bool('actif', true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// users -------------------------------------------------------------------
const users = sqliteTable('users', {
  _id: pk(),
  nom: text('nom').notNull(),
  email: text('email').notNull().unique(),
  password: text('password').notNull(),
  role: text('role').notNull().default('employe'),
  telephone: text('telephone'),
  actif: bool('actif', true),
  // null = admin / global (voit tous les centres) ; sinon gérant cloisonné
  serviceId: serviceRef(),
  resetPasswordToken: text('reset_password_token'),
  resetPasswordExpire: integer('reset_password_expire', { mode: 'timestamp_ms' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('role', ROLES)]);

// clients ---------------------------------------------------------------------
const clients = sqliteTable('clients', {
  _id: pk(),
  serviceId: serviceRef(),
  nom: text('nom').notNull(),
  telephone: text('telephone').notNull(),
  email: text('email'),
  adresse: text('adresse'),
  entreprise: text('entreprise'),
  notes: text('notes'),
  actif: bool('actif', true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// prestations ---------------------------------------------------------------
const prestations = sqliteTable('prestations', {
  _id: pk(),
  serviceId: serviceRef(),
  nom: text('nom').notNull(),
  description: text('description'),
  categorie: text('categorie').notNull(),
  prixUnitaire: real('prix_unitaire').notNull(),
  unite: text('unite').notNull().default('forfait'),
  actif: bool('actif', true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('categorie', CATEGORIES_PRESTATION)]);

// depenses ----------------------------------------------------------------
const depenses = sqliteTable('depenses', {
  _id: pk(),
  serviceId: serviceRef(),
  categorie: text('categorie').notNull(),
  description: text('description').notNull(),
  montant: real('montant').notNull(),
  date: integer('date', { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date()),
  modePaiement: text('mode_paiement').notNull().default('especes'),
  justificatif: text('justificatif'),
  creeParId: text('cree_par').references(() => users._id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('categorie', CATEGORIES_DEPENSE), enumCheck('mode_paiement', MODES_PAIEMENT)]);

// recettes ------------------------------------------------------------------
const recettes = sqliteTable('recettes', {
  _id: pk(),
  serviceId: serviceRef(),
  clientId: text('client_id').references(() => clients._id),
  apprenantId: text('apprenant_id').references(() => apprenants._id),
  factureId: text('facture_id').references(() => factures._id),
  description: text('description').notNull(),
  montant: real('montant').notNull(),
  date: integer('date', { mode: 'timestamp_ms' }).notNull().$defaultFn(() => new Date()),
  modePaiement: text('mode_paiement').notNull().default('especes'),
  creeParId: text('cree_par').references(() => users._id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('mode_paiement', MODES_PAIEMENT)]);

// employes ------------------------------------------------------------------
const employes = sqliteTable('employes', {
  _id: pk(),
  serviceId: serviceRef(),
  nom: text('nom').notNull(),
  fonction: text('fonction').notNull(),
  telephone: text('telephone').notNull(),
  email: text('email'),
  salaire: real('salaire').notNull(),
  dateEmbauche: integer('date_embauche', { mode: 'timestamp_ms' }).notNull(),
  adresse: text('adresse'),
  actif: bool('actif', true),
  userId: text('user_id').references(() => users._id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// stocks ------------------------------------------------------------------
const stocks = sqliteTable('stocks', {
  _id: pk(),
  serviceId: serviceRef(),
  nom: text('nom').notNull(),
  categorie: text('categorie').notNull(),
  reference: text('reference'),
  quantite: integer('quantite').notNull().default(0),
  seuilAlerte: integer('seuil_alerte').notNull().default(5),
  prixAchat: real('prix_achat'),
  prixVente: real('prix_vente'),
  fournisseur: text('fournisseur'),
  description: text('description'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('categorie', CATEGORIES_STOCK)]);

// mouvements_stock --------------------------------------------------------
const mouvementsStock = sqliteTable('mouvements_stock', {
  _id: pk(),
  serviceId: serviceRef(),
  produitId: text('produit_id').notNull().references(() => stocks._id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  quantite: integer('quantite').notNull(),
  motif: text('motif'),
  date: integer('date', { mode: 'timestamp_ms' }).$defaultFn(() => new Date()),
  creeParId: text('cree_par').references(() => users._id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('type', TYPES_MOUVEMENT)]);

// journal -----------------------------------------------------------------
const journal = sqliteTable('journal', {
  _id: pk(),
  serviceId: serviceRef(),
  utilisateurId: text('utilisateur_id').references(() => users._id),
  action: text('action').notNull(),
  module: text('module').notNull(),
  details: text('details'),
  ip: text('ip'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// counters (numérotation atomique factures / devis, par centre) --------
const counters = sqliteTable('counters', {
  _id: text('id').primaryKey(),
  seq: integer('seq').notNull().default(0),
});

// parametres (ligne unique, GLOBAL : devise, TVA) ---------------------
const parametres = sqliteTable('parametres', {
  _id: pk(),
  nomEntreprise: text('nom_entreprise').notNull().default('KMK Prestation Services'),
  telephone: text('telephone').notNull().default(''),
  email: text('email').notNull().default(''),
  adresse: text('adresse').notNull().default(''),
  siteWeb: text('site_web').notNull().default(''),
  logo: text('logo').notNull().default(''),
  couleurPrimaire: text('couleur_primaire').notNull().default('#0d6efd'),
  couleurSecondaire: text('couleur_secondaire').notNull().default('#6c757d'),
  devise: text('devise').notNull().default('GNF'),
  tauxTVA: real('taux_tva').notNull().default(0),
  piedPage: text('pied_page').notNull().default('Merci pour votre confiance'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// factures ----------------------------------------------------------------
const factures = sqliteTable('factures', {
  _id: pk(),
  serviceId: serviceRef(),
  numero: text('numero').unique(),
  clientId: text('client_id').notNull().references(() => clients._id),
  sousTotal: real('sous_total').notNull(),
  remise: real('remise').notNull().default(0),
  tva: real('tva').notNull().default(0),
  total: real('total').notNull(),
  statut: text('statut').notNull().default('brouillon'),
  dateEcheance: integer('date_echeance', { mode: 'timestamp_ms' }),
  notes: text('notes'),
  montantPaye: real('montant_paye').notNull().default(0),
  creeParId: text('cree_par').references(() => users._id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('statut', STATUTS_FACTURE)]);

const factureLignes = sqliteTable('facture_lignes', {
  _id: pk(),
  factureId: text('facture_id').notNull().references(() => factures._id, { onDelete: 'cascade' }),
  prestationId: text('prestation_id').references(() => prestations._id),
  designation: text('designation').notNull(),
  quantite: integer('quantite').notNull(),
  prixUnitaire: real('prix_unitaire').notNull(),
  total: real('total').notNull(),
});

const facturePaiements = sqliteTable('facture_paiements', {
  _id: pk(),
  factureId: text('facture_id').notNull().references(() => factures._id, { onDelete: 'cascade' }),
  montant: real('montant').notNull(),
  date: integer('date', { mode: 'timestamp_ms' }).$defaultFn(() => new Date()),
  modePaiement: text('mode_paiement').notNull().default('especes'),
  note: text('note'),
}, (t) => [enumCheck('mode_paiement', MODES_PAIEMENT)]);

// devis -------------------------------------------------------------------
const devis = sqliteTable('devis', {
  _id: pk(),
  serviceId: serviceRef(),
  numero: text('numero').unique(),
  clientId: text('client_id').notNull().references(() => clients._id),
  sousTotal: real('sous_total').notNull(),
  remise: real('remise').notNull().default(0),
  tva: real('tva').notNull().default(0),
  total: real('total').notNull(),
  statut: text('statut').notNull().default('brouillon'),
  validiteJours: integer('validite_jours').notNull().default(30),
  notes: text('notes'),
  factureId: text('facture_id').references(() => factures._id),
  creeParId: text('cree_par').references(() => users._id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('statut', STATUTS_DEVIS)]);

const devisLignes = sqliteTable('devis_lignes', {
  _id: pk(),
  devisId: text('devis_id').notNull().references(() => devis._id, { onDelete: 'cascade' }),
  prestationId: text('prestation_id').references(() => prestations._id),
  designation: text('designation').notNull(),
  quantite: integer('quantite').notNull(),
  prixUnitaire: real('prix_unitaire').notNull(),
  total: real('total').notNull(),
});

// ===== Module FORMATION (apprenants, emploi du temps, présences) =====

// matieres : catégories de logiciel enseignées, gérées par le centre
const matieres = sqliteTable('matieres', {
  _id: pk(),
  serviceId: serviceRef(),
  nom: text('nom').notNull(),
  couleur: text('couleur').notNull().default('#6f42c1'),
  actif: bool('actif', true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

// apprenants : un apprenant suit une seule matière à la fois
const apprenants = sqliteTable('apprenants', {
  _id: pk(),
  serviceId: serviceRef(),
  nom: text('nom').notNull(),
  telephone: text('telephone'),
  email: text('email'),
  matiereId: text('matiere_id').references(() => matieres._id),
  statut: text('statut').notNull().default('en_cours'),
  niveau: text('niveau'),
  dateInscription: integer('date_inscription', { mode: 'timestamp_ms' }).$defaultFn(() => new Date()),
  dateFinPrevue: integer('date_fin_prevue', { mode: 'timestamp_ms' }),
  notes: text('notes'),
  actif: bool('actif', true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('statut', STATUTS_APPRENANT), enumCheck('niveau', NIVEAUX_APPRENANT)]);

// creneaux : emploi du temps hebdomadaire récurrent (jour 1=lundi .. 7=dimanche)
const creneaux = sqliteTable('creneaux', {
  _id: pk(),
  apprenantId: text('apprenant_id').notNull().references(() => apprenants._id, { onDelete: 'cascade' }),
  jour: integer('jour').notNull(),
  heureDebut: text('heure_debut').notNull(),
  heureFin: text('heure_fin').notNull(),
});

// seances : séances datées avec pointage de présence
const seances = sqliteTable('seances', {
  _id: pk(),
  serviceId: serviceRef(),
  apprenantId: text('apprenant_id').notNull().references(() => apprenants._id, { onDelete: 'cascade' }),
  date: integer('date', { mode: 'timestamp_ms' }).notNull(),
  heureDebut: text('heure_debut'),
  heureFin: text('heure_fin'),
  statutPresence: text('statut_presence'),
  note: text('note'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => [enumCheck('statut_presence', STATUTS_PRESENCE)]);

// Relations (équivalent .populate() de Mongoose) -----------------------
const servicesRelations = relations(services, ({ many }) => ({
  users: many(users),
  clients: many(clients),
  prestations: many(prestations),
  depenses: many(depenses),
  recettes: many(recettes),
  employes: many(employes),
  stocks: many(stocks),
  factures: many(factures),
  devis: many(devis),
  matieres: many(matieres),
  apprenants: many(apprenants),
}));

const usersRelations = relations(users, ({ one, many }) => ({
  service: one(services, { fields: [users.serviceId], references: [services._id] }),
  employe: many(employes),
}));

const clientsRelations = relations(clients, ({ one, many }) => ({
  service: one(services, { fields: [clients.serviceId], references: [services._id] }),
  factures: many(factures),
  devis: many(devis),
  recettes: many(recettes),
}));

const prestationsRelations = relations(prestations, ({ one }) => ({
  service: one(services, { fields: [prestations.serviceId], references: [services._id] }),
}));

const depensesRelations = relations(depenses, ({ one }) => ({
  service: one(services, { fields: [depenses.serviceId], references: [services._id] }),
  creePar: one(users, { fields: [depenses.creeParId], references: [users._id] }),
}));

const recettesRelations = relations(recettes, ({ one }) => ({
  service: one(services, { fields: [recettes.serviceId], references: [services._id] }),
  client: one(clients, { fields: [recettes.clientId], references: [clients._id] }),
  apprenant: one(apprenants, { fields: [recettes.apprenantId], references: [apprenants._id] }),
  facture: one(factures, { fields: [recettes.factureId], references: [factures._id] }),
  creePar: one(users, { fields: [recettes.creeParId], references: [users._id] }),
}));

const employesRelations = relations(employes, ({ one }) => ({
  service: one(services, { fields: [employes.serviceId], references: [services._id] }),
  user: one(users, { fields: [employes.userId], references: [users._id] }),
}));

const stocksRelations = relations(stocks, ({ one, many }) => ({
  service: one(services, { fields: [stocks.serviceId], references: [services._id] }),
  mouvements: many(mouvementsStock),
}));

const mouvementsStockRelations = relations(mouvementsStock, ({ one }) => ({
  service: one(services, { fields: [mouvementsStock.serviceId], references: [services._id] }),
  produit: one(stocks, { fields: [mouvementsStock.produitId], references: [stocks._id] }),
  creePar: one(users, { fields: [mouvementsStock.creeParId], references: [users._id] }),
}));

const journalRelations = relations(journal, ({ one }) => ({
  service: one(services, { fields: [journal.serviceId], references: [services._id] }),
  utilisateur: one(users, { fields: [journal.utilisateurId], references: [users._id] }),
}));

const facturesRelations = relations(factures, ({ one, many }) => ({
  service: one(services, { fields: [factures.serviceId], references: [services._id] }),
  client: one(clients, { fields: [factures.clientId], references: [clients._id] }),
  creePar: one(users, { fields: [factures.creeParId], references: [users._id] }),
  lignes: many(factureLignes),
  paiements: many(facturePaiements),
}));

const factureLignesRelations = relations(factureLignes, ({ one }) => ({
  facture: one(factures, { fields: [factureLignes.factureId], references: [factures._id] }),
  prestation: one(prestations, { fields: [factureLignes.prestationId], references: [prestations._id] }),
}));

const facturePaiementsRelations = relations(facturePaiements, ({ one }) => ({
  facture: one(factures, { fields: [facturePaiements.factureId], references: [factures._id] }),
}));

const devisRelations = relations(devis, ({ one, many }) => ({
  service: one(services, { fields: [devis.serviceId], references: [services._id] }),
  client: one(clients, { fields: [devis.clientId], references: [clients._id] }),
  creePar: one(users, { fields: [devis.creeParId], references: [users._id] }),
  lignes: many(devisLignes),
}));

const devisLignesRelations = relations(devisLignes, ({ one }) => ({
  devis: one(devis, { fields: [devisLignes.devisId], references: [devis._id] }),
  prestation: one(prestations, { fields: [devisLignes.prestationId], references: [prestations._id] }),
}));

const matieresRelations = relations(matieres, ({ one, many }) => ({
  service: one(services, { fields: [matieres.serviceId], references: [services._id] }),
  apprenants: many(apprenants),
}));

const apprenantsRelations = relations(apprenants, ({ one, many }) => ({
  service: one(services, { fields: [apprenants.serviceId], references: [services._id] }),
  matiere: one(matieres, { fields: [apprenants.matiereId], references: [matieres._id] }),
  creneaux: many(creneaux),
  seances: many(seances),
  recettes: many(recettes),
}));

const creneauxRelations = relations(creneaux, ({ one }) => ({
  apprenant: one(apprenants, { fields: [creneaux.apprenantId], references: [apprenants._id] }),
}));

const seancesRelations = relations(seances, ({ one }) => ({
  service: one(services, { fields: [seances.serviceId], references: [services._id] }),
  apprenant: one(apprenants, { fields: [seances.apprenantId], references: [apprenants._id] }),
}));

module.exports = {
  services, users, clients, prestations, depenses, recettes, employes, stocks,
  mouvementsStock, journal, counters, parametres,
  factures, factureLignes, facturePaiements, devis, devisLignes,
  matieres, apprenants, creneaux, seances,
  servicesRelations, usersRelations, clientsRelations, prestationsRelations,
  depensesRelations, recettesRelations, employesRelations, stocksRelations,
  mouvementsStockRelations, journalRelations,
  facturesRelations, factureLignesRelations, facturePaiementsRelations,
  devisRelations, devisLignesRelations,
  matieresRelations, apprenantsRelations, creneauxRelations, seancesRelations,
  // constantes réutilisables
  ROLES, CATEGORIES_PRESTATION, CATEGORIES_DEPENSE, MODES_PAIEMENT,
  CATEGORIES_STOCK, STATUTS_FACTURE, STATUTS_DEVIS, TYPES_MOUVEMENT, MODULES,
  STATUTS_APPRENANT, NIVEAUX_APPRENANT, STATUTS_PRESENCE,
};

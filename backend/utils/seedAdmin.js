/**
 * Script de seed — crée les centres, le compte admin et les données par défaut.
 * Idempotent : peut être relancé sans risque.
 * Exécution : node utils/seedAdmin.js  (ou  npm run seed)
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { eq } = require('drizzle-orm');
const { db, schema, client } = require('../db');
const { hashPassword } = require('../db/helpers');

const { services, users, prestations, parametres, matieres } = schema;

const MODULES_COMPLET = ['dashboard', 'clients', 'prestations', 'devis', 'factures', 'recettes', 'depenses', 'rapports', 'employes', 'stocks'];
const MODULES_CENTRE = ['dashboard', 'clients', 'factures', 'recettes', 'depenses', 'rapports'];
// Le Centre de Formation ne gère QUE des apprenants : pas de clients ni de factures.
const MODULES_FORMATION = ['dashboard', 'recettes', 'depenses', 'rapports', 'apprenants'];

const matieresInitiales = [
  { nom: 'Word', couleur: '#2b579a' },
  { nom: 'Excel', couleur: '#217346' },
  { nom: 'PowerPoint', couleur: '#d24726' },
  { nom: 'Windows / Maintenance', couleur: '#0078d4' },
  { nom: 'Internet & Email', couleur: '#f97316' },
  { nom: 'Comptabilité', couleur: '#6f42c1' },
];

const centresInitiaux = [
  {
    prefixe: 'KMK', nom: 'Prestation Services', modules: MODULES_COMPLET,
    nomEntreprise: 'KMK Prestation Services', couleurPrimaire: '#0d6efd',
    piedPage: 'Merci pour votre confiance - KMK Prestation Services',
  },
  {
    prefixe: 'FORM', nom: 'Centre de Formation', modules: MODULES_FORMATION,
    nomEntreprise: 'KMK - Centre de Formation Informatique', couleurPrimaire: '#6f42c1',
    piedPage: 'Merci pour votre confiance - Centre de Formation',
  },
  {
    prefixe: 'DECO', nom: 'Centre de Décoration', modules: MODULES_CENTRE,
    nomEntreprise: 'KMK - Décoration Textile', couleurPrimaire: '#e83e8c',
    piedPage: 'Merci pour votre confiance - Atelier de Décoration',
  },
];

const prestationsInitiales = [
  { nom: 'Développement de site web', categorie: 'developpement_web', prixUnitaire: 150000, unite: 'projet', description: 'Création de site web professionnel' },
  { nom: 'Maintenance informatique mensuelle', categorie: 'maintenance_informatique', prixUnitaire: 25000, unite: 'mois', description: 'Maintenance préventive et corrective' },
  { nom: 'Installation Windows', categorie: 'installation_windows', prixUnitaire: 15000, unite: 'poste', description: 'Installation et configuration Windows' },
  { nom: 'Réparation ordinateur', categorie: 'reparation_ordinateurs', prixUnitaire: 20000, unite: 'forfait', description: 'Diagnostic et réparation' },
  { nom: 'Configuration réseau', categorie: 'reseaux_informatiques', prixUnitaire: 50000, unite: 'installation', description: 'Mise en place réseau local' },
  { nom: 'Formation bureautique', categorie: 'formation_informatique', prixUnitaire: 30000, unite: 'jour', description: 'Formation sur les outils bureautiques' },
  { nom: 'Création affiche publicitaire', categorie: 'creation_affiches', prixUnitaire: 10000, unite: 'affiche', description: 'Design graphique professionnel' },
  { nom: 'Vente ordinateur portable', categorie: 'vente_materiel', prixUnitaire: 350000, unite: 'unité', description: 'Ordinateur portable neuf avec garantie' },
];

// Tables possédant une colonne service_id à rattacher au centre principal
const TABLES_SCOPEES = ['clients', 'prestations', 'depenses', 'recettes', 'employes', 'stocks', 'mouvements_stock', 'journal', 'factures', 'devis'];

async function seed() {
  await client.execute('SELECT 1');
  console.log('Turso connecté');

  // 1. Centres
  for (const c of centresInitiaux) {
    const existe = await db.query.services.findFirst({ where: eq(services.prefixe, c.prefixe) });
    if (!existe) {
      await db.insert(services).values(c);
      console.log(`✅ Centre créé : ${c.prefixe} — ${c.nom}`);
    }
  }
  const kmk = await db.query.services.findFirst({ where: eq(services.prefixe, 'KMK') });
  const form = await db.query.services.findFirst({ where: eq(services.prefixe, 'FORM') });

  // 1b. Centre de Formation : gère uniquement des apprenants.
  //     -> retirer clients & factures, garantir apprenants (on préserve le reste).
  if (form && Array.isArray(form.modules)) {
    const cible = [...new Set([
      ...form.modules.filter(m => m !== 'clients' && m !== 'factures'),
      'apprenants',
    ])];
    if (JSON.stringify(cible) !== JSON.stringify(form.modules)) {
      await db.update(services).set({ modules: cible }).where(eq(services._id, form._id));
      form.modules = cible;
      console.log('✅ Modules du Centre de Formation ajustés (apprenants uniquement, sans clients/factures)');
    }
  }

  // 1c. Matières de départ pour le Centre de Formation
  if (form) {
    const existeMatiere = await db.query.matieres.findFirst({ where: eq(matieres.serviceId, form._id) });
    if (!existeMatiere) {
      await db.insert(matieres).values(matieresInitiales.map(m => ({ ...m, serviceId: form._id })));
      console.log(`✅ ${matieresInitiales.length} matières créées pour le Centre de Formation`);
    }
  }

  // 2. Admin (global : serviceId = null)
  const admin = await db.query.users.findFirst({ where: eq(users.email, 'admin@kmk.com') });
  if (!admin) {
    await db.insert(users).values({
      nom: 'Administrateur KMK',
      email: 'admin@kmk.com',
      password: await hashPassword('Admin@2024'),
      role: 'admin',
      telephone: '+221 XX XXX XXXX',
      serviceId: null,
    });
    console.log('✅ Admin créé : admin@kmk.com / Admin@2024');
  } else if (admin.serviceId) {
    await db.update(users).set({ serviceId: null }).where(eq(users._id, admin._id));
    console.log('ℹ️  Admin repassé en global (serviceId = null)');
  } else {
    console.log('ℹ️  Admin existe déjà');
  }

  // 3. Prestations par défaut (centre principal)
  const existPrest = await db.query.prestations.findFirst();
  if (!existPrest) {
    await db.insert(prestations).values(prestationsInitiales.map(p => ({ ...p, serviceId: kmk._id })));
    console.log(`✅ ${prestationsInitiales.length} prestations créées`);
  }

  // 4. Paramètres globaux (devise, TVA)
  const existParam = await db.query.parametres.findFirst();
  if (!existParam) {
    await db.insert(parametres).values({
      nomEntreprise: 'KMK Prestation Services',
      devise: 'GNF',
      tauxTVA: 0,
      piedPage: 'Merci pour votre confiance - KMK Prestation Services',
    });
    console.log('✅ Paramètres initiaux créés');
  }

  // 5. Backfill : toute donnée sans centre est rattachée au centre principal
  let rattachees = 0;
  for (const table of TABLES_SCOPEES) {
    const r = await client.execute({
      sql: `UPDATE ${table} SET service_id = ? WHERE service_id IS NULL`,
      args: [kmk._id],
    });
    rattachees += r.rowsAffected || 0;
  }
  if (rattachees > 0) console.log(`✅ ${rattachees} enregistrement(s) rattaché(s) au centre ${kmk.prefixe}`);

  console.log('\n🚀 Base de données initialisée avec succès !');
  console.log('   Connexion : admin@kmk.com / Admin@2024');
  console.log('   ⚠️  Changez le mot de passe admin après la première connexion !');
  process.exit(0);
}

seed().catch(err => { console.error(err); process.exit(1); });

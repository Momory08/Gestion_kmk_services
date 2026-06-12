/**
 * Script de seed — crée le compte admin initial
 * Exécution : node utils/seedAdmin.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Prestation = require('../models/Prestation');
const Parametre = require('../models/Parametre');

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

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('MongoDB connecté');

  // Créer admin
  const existing = await User.findOne({ email: 'admin@kmk.com' });
  if (!existing) {
    await User.create({ nom: 'Administrateur KMK', email: 'admin@kmk.com', password: 'Admin@2024', role: 'admin', telephone: '+221 XX XXX XXXX' });
    console.log('✅ Admin créé : admin@kmk.com / Admin@2024');
  } else {
    console.log('ℹ️  Admin existe déjà');
  }

  // Créer prestations par défaut
  const existPrest = await Prestation.countDocuments();
  if (existPrest === 0) {
    await Prestation.insertMany(prestationsInitiales);
    console.log(`✅ ${prestationsInitiales.length} prestations créées`);
  }

  // Créer paramètres par défaut
  const existParam = await Parametre.countDocuments();
  if (existParam === 0) {
    await Parametre.create({ nomEntreprise: 'KMK Prestation Services', devise: 'FCFA', tauxTVA: 0, piedPage: 'Merci pour votre confiance - KMK Prestation Services' });
    console.log('✅ Paramètres initiaux créés');
  }

  console.log('\n🚀 Base de données initialisée avec succès !');
  console.log('   Connexion : admin@kmk.com / Admin@2024');
  console.log('   ⚠️  Changez le mot de passe admin après la première connexion !');
  process.exit(0);
}

seed().catch(err => { console.error(err); process.exit(1); });

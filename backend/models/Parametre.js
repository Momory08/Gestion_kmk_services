const mongoose = require('mongoose');

const parametreSchema = new mongoose.Schema({
  nomEntreprise: { type: String, default: 'KMK Prestation Services' },
  telephone: { type: String, default: '' },
  email: { type: String, default: '' },
  adresse: { type: String, default: '' },
  siteWeb: { type: String, default: '' },
  logo: { type: String, default: '' },
  couleurPrimaire: { type: String, default: '#0d6efd' },
  couleurSecondaire: { type: String, default: '#6c757d' },
  devise: { type: String, default: 'FCFA' },
  tauxTVA: { type: Number, default: 0 },
  piedPage: { type: String, default: 'Merci pour votre confiance' },
}, { timestamps: true });

module.exports = mongoose.model('Parametre', parametreSchema);

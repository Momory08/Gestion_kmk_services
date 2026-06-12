const mongoose = require('mongoose');

const prestationSchema = new mongoose.Schema({
  nom: { type: String, required: true, trim: true },
  description: { type: String },
  categorie: {
    type: String,
    enum: [
      'developpement_web',
      'maintenance_informatique',
      'installation_windows',
      'reparation_ordinateurs',
      'reseaux_informatiques',
      'formation_informatique',
      'creation_affiches',
      'vente_materiel',
      'autre'
    ],
    required: true
  },
  prixUnitaire: { type: Number, required: true, min: 0 },
  unite: { type: String, default: 'forfait' },
  actif: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Prestation', prestationSchema);

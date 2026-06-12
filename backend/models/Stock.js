const mongoose = require('mongoose');

const stockSchema = new mongoose.Schema({
  nom: { type: String, required: true, trim: true },
  categorie: {
    type: String,
    enum: ['ordinateurs', 'claviers', 'souris', 'disques_durs', 'imprimantes', 'cables_reseau', 'autre'],
    required: true
  },
  reference: { type: String },
  quantite: { type: Number, required: true, min: 0, default: 0 },
  seuilAlerte: { type: Number, default: 5 },
  prixAchat: { type: Number, min: 0 },
  prixVente: { type: Number, min: 0 },
  fournisseur: { type: String },
  description: { type: String },
}, { timestamps: true });

const mouvementStockSchema = new mongoose.Schema({
  produit: { type: mongoose.Schema.Types.ObjectId, ref: 'Stock', required: true },
  type: { type: String, enum: ['entree', 'sortie'], required: true },
  quantite: { type: Number, required: true, min: 1 },
  motif: { type: String },
  date: { type: Date, default: Date.now },
  creePar: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

const Stock = mongoose.model('Stock', stockSchema);
const MouvementStock = mongoose.model('MouvementStock', mouvementStockSchema);

module.exports = { Stock, MouvementStock };

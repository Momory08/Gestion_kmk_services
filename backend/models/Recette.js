const mongoose = require('mongoose');

const recetteSchema = new mongoose.Schema({
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
  facture: { type: mongoose.Schema.Types.ObjectId, ref: 'Facture' },
  description: { type: String, required: true },
  montant: { type: Number, required: true, min: 0 },
  date: { type: Date, required: true, default: Date.now },
  modePaiement: { type: String, enum: ['especes', 'virement', 'cheque', 'mobile_money'], default: 'especes' },
  creePar: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('Recette', recetteSchema);

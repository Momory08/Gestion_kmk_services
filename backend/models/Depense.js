const mongoose = require('mongoose');

const depenseSchema = new mongoose.Schema({
  categorie: {
    type: String,
    enum: ['achat_materiel', 'transport', 'internet', 'electricite', 'salaires', 'loyer', 'fournitures', 'autre'],
    required: true
  },
  description: { type: String, required: true },
  montant: { type: Number, required: true, min: 0 },
  date: { type: Date, required: true, default: Date.now },
  modePaiement: { type: String, enum: ['especes', 'virement', 'cheque', 'mobile_money'], default: 'especes' },
  justificatif: { type: String },
  creePar: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('Depense', depenseSchema);

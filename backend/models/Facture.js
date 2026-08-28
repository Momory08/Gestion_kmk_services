const mongoose = require('mongoose');

const ligneFactureSchema = new mongoose.Schema({
  prestation: { type: mongoose.Schema.Types.ObjectId, ref: 'Prestation' },
  designation: { type: String, required: true },
  quantite: { type: Number, required: true, min: 1 },
  prixUnitaire: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true },
});

const paiementSchema = new mongoose.Schema({
  montant: { type: Number, required: true, min: 0 },
  date: { type: Date, default: Date.now },
  modePaiement: { type: String, enum: ['especes', 'virement', 'mobile_money', 'cheque'], default: 'especes' },
  note: { type: String },
}, { _id: true });

const factureSchema = new mongoose.Schema({
  numero: { type: String, unique: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true },
  lignes: [ligneFactureSchema],
  sousTotal: { type: Number, required: true },
  remise: { type: Number, default: 0 },
  tva: { type: Number, default: 0 },
  total: { type: Number, required: true },
  statut: { type: String, enum: ['brouillon', 'envoyee', 'payee', 'annulee'], default: 'brouillon' },
  dateEcheance: { type: Date },
  notes: { type: String },
  paiements: { type: [paiementSchema], default: [] },
  montantPaye: { type: Number, default: 0 },
  creePar: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

factureSchema.pre('save', async function(next) {
  if (!this.numero) {
    const Counter = require('./Counter');
    const seq = await Counter.nextSeq('facture');
    const year = new Date().getFullYear();
    this.numero = `KMK-${year}-${String(seq).padStart(4, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Facture', factureSchema);

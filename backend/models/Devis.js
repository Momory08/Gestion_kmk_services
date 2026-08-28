const mongoose = require('mongoose');

const ligneDevisSchema = new mongoose.Schema({
  prestation: { type: mongoose.Schema.Types.ObjectId, ref: 'Prestation' },
  designation: { type: String, required: true },
  quantite: { type: Number, required: true, min: 1 },
  prixUnitaire: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true },
});

const devisSchema = new mongoose.Schema({
  numero: { type: String, unique: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true },
  lignes: [ligneDevisSchema],
  sousTotal: { type: Number, required: true },
  remise: { type: Number, default: 0 },
  tva: { type: Number, default: 0 },
  total: { type: Number, required: true },
  statut: { type: String, enum: ['brouillon', 'envoye', 'accepte', 'refuse', 'converti'], default: 'brouillon' },
  validiteJours: { type: Number, default: 30 },
  notes: { type: String },
  factureId: { type: mongoose.Schema.Types.ObjectId, ref: 'Facture' },
  creePar: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

devisSchema.pre('save', async function(next) {
  if (!this.numero) {
    const Counter = require('./Counter');
    const seq = await Counter.nextSeq('devis');
    const year = new Date().getFullYear();
    this.numero = `KMK-DEV-${year}-${String(seq).padStart(4, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Devis', devisSchema);

const mongoose = require('mongoose');

const ligneFactureSchema = new mongoose.Schema({
  prestation: { type: mongoose.Schema.Types.ObjectId, ref: 'Prestation' },
  designation: { type: String, required: true },
  quantite: { type: Number, required: true, min: 1 },
  prixUnitaire: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true },
});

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
  creePar: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

factureSchema.pre('save', async function(next) {
  if (!this.numero) {
    const count = await mongoose.model('Facture').countDocuments();
    const year = new Date().getFullYear();
    this.numero = `KMK-${year}-${String(count + 1).padStart(4, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Facture', factureSchema);

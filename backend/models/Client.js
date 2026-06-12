const mongoose = require('mongoose');

const clientSchema = new mongoose.Schema({
  nom: { type: String, required: true, trim: true },
  telephone: { type: String, required: true },
  email: { type: String, lowercase: true },
  adresse: { type: String },
  entreprise: { type: String },
  notes: { type: String },
  actif: { type: Boolean, default: true },
}, { timestamps: true });

clientSchema.index({ nom: 'text', email: 'text', telephone: 'text' });

module.exports = mongoose.model('Client', clientSchema);

const mongoose = require('mongoose');

const employeSchema = new mongoose.Schema({
  nom: { type: String, required: true, trim: true },
  fonction: { type: String, required: true },
  telephone: { type: String, required: true },
  email: { type: String, lowercase: true },
  salaire: { type: Number, required: true, min: 0 },
  dateEmbauche: { type: Date, required: true },
  adresse: { type: String },
  actif: { type: Boolean, default: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

module.exports = mongoose.model('Employe', employeSchema);

const mongoose = require('mongoose');

const journalSchema = new mongoose.Schema({
  utilisateur: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true },
  module: { type: String, required: true },
  details: { type: String },
  ip: { type: String },
}, { timestamps: true });

module.exports = mongoose.model('Journal', journalSchema);

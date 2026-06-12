const Recette = require('../models/Recette');

exports.getRecettes = async (req, res) => {
  try {
    const { dateDebut, dateFin, page = 1, limit = 20 } = req.query;
    const query = {};
    if (dateDebut || dateFin) {
      query.date = {};
      if (dateDebut) query.date.$gte = new Date(dateDebut);
      if (dateFin) query.date.$lte = new Date(dateFin);
    }
    const total = await Recette.countDocuments(query);
    const recettes = await Recette.find(query)
      .populate('client', 'nom')
      .populate('facture', 'numero')
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    res.json({ success: true, data: recettes, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createRecette = async (req, res) => {
  try {
    const recette = await Recette.create({ ...req.body, creePar: req.user._id });
    if (recette.facture) {
      const Facture = require('../models/Facture');
      await Facture.findByIdAndUpdate(recette.facture, { statut: 'payee' });
    }
    res.status(201).json({ success: true, data: recette });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteRecette = async (req, res) => {
  try {
    await Recette.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Recette supprimée' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

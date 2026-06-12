const Depense = require('../models/Depense');

exports.getDepenses = async (req, res) => {
  try {
    const { categorie, dateDebut, dateFin, page = 1, limit = 20 } = req.query;
    const query = {};
    if (categorie) query.categorie = categorie;
    if (dateDebut || dateFin) {
      query.date = {};
      if (dateDebut) query.date.$gte = new Date(dateDebut);
      if (dateFin) query.date.$lte = new Date(dateFin);
    }
    const total = await Depense.countDocuments(query);
    const depenses = await Depense.find(query)
      .populate('creePar', 'nom')
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    res.json({ success: true, data: depenses, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createDepense = async (req, res) => {
  try {
    const depense = await Depense.create({ ...req.body, creePar: req.user._id });
    res.status(201).json({ success: true, data: depense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateDepense = async (req, res) => {
  try {
    const depense = await Depense.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!depense) return res.status(404).json({ success: false, message: 'Dépense introuvable' });
    res.json({ success: true, data: depense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteDepense = async (req, res) => {
  try {
    await Depense.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Dépense supprimée' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

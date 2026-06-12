const { Stock, MouvementStock } = require('../models/Stock');

exports.getStocks = async (req, res) => {
  try {
    const { categorie, alerteOnly } = req.query;
    const query = {};
    if (categorie) query.categorie = categorie;
    const stocks = await Stock.find(query).sort({ nom: 1 });
    const data = alerteOnly === 'true'
      ? stocks.filter(s => s.quantite <= s.seuilAlerte)
      : stocks;
    res.json({ success: true, data, alertes: stocks.filter(s => s.quantite <= s.seuilAlerte).length });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createStock = async (req, res) => {
  try {
    const stock = await Stock.create(req.body);
    res.status(201).json({ success: true, data: stock });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateStock = async (req, res) => {
  try {
    const stock = await Stock.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!stock) return res.status(404).json({ success: false, message: 'Produit introuvable' });
    res.json({ success: true, data: stock });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.mouvement = async (req, res) => {
  try {
    const { type, quantite, motif } = req.body;
    const stock = await Stock.findById(req.params.id);
    if (!stock) return res.status(404).json({ success: false, message: 'Produit introuvable' });

    if (type === 'sortie' && stock.quantite < quantite)
      return res.status(400).json({ success: false, message: 'Stock insuffisant' });

    stock.quantite += type === 'entree' ? quantite : -quantite;
    await stock.save();

    await MouvementStock.create({ produit: stock._id, type, quantite, motif, creePar: req.user._id });
    res.json({ success: true, data: stock });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getMouvements = async (req, res) => {
  try {
    const mouvements = await MouvementStock.find({ produit: req.params.id })
      .populate('creePar', 'nom')
      .sort({ date: -1 })
      .limit(50);
    res.json({ success: true, data: mouvements });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteStock = async (req, res) => {
  try {
    await Stock.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Produit supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

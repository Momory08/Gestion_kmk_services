const express = require('express');
const router = express.Router();
const Prestation = require('../models/Prestation');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect);

router.get('/', async (req, res) => {
  const prestations = await Prestation.find({ actif: true }).sort({ nom: 1 });
  res.json({ success: true, data: prestations });
});

router.post('/', adminOnly, async (req, res) => {
  try {
    const p = await Prestation.create(req.body);
    res.status(201).json({ success: true, data: p });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

router.put('/:id', adminOnly, async (req, res) => {
  try {
    const p = await Prestation.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!p) return res.status(404).json({ success: false, message: 'Prestation introuvable' });
    res.json({ success: true, data: p });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

router.delete('/:id', adminOnly, async (req, res) => {
  try {
    await Prestation.findByIdAndUpdate(req.params.id, { actif: false });
    res.json({ success: true, message: 'Prestation supprimée' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

module.exports = router;

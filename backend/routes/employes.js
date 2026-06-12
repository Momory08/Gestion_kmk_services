const express = require('express');
const router = express.Router();
const Employe = require('../models/Employe');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect);

router.get('/', async (req, res) => {
  const employes = await Employe.find({ actif: true }).sort({ nom: 1 });
  res.json({ success: true, data: employes });
});

router.post('/', adminOnly, async (req, res) => {
  try {
    const e = await Employe.create(req.body);
    res.status(201).json({ success: true, data: e });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

router.put('/:id', adminOnly, async (req, res) => {
  try {
    const e = await Employe.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!e) return res.status(404).json({ success: false, message: 'Employé introuvable' });
    res.json({ success: true, data: e });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

router.delete('/:id', adminOnly, async (req, res) => {
  try {
    await Employe.findByIdAndUpdate(req.params.id, { actif: false });
    res.json({ success: true, message: 'Employé supprimé' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;

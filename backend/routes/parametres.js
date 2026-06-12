const express = require('express');
const router = express.Router();
const Parametre = require('../models/Parametre');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect);

router.get('/', async (req, res) => {
  let p = await Parametre.findOne();
  if (!p) p = await Parametre.create({});
  res.json({ success: true, data: p });
});

router.put('/', adminOnly, async (req, res) => {
  try {
    let p = await Parametre.findOne();
    if (!p) p = new Parametre();
    Object.assign(p, req.body);
    await p.save();
    res.json({ success: true, data: p });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

module.exports = router;

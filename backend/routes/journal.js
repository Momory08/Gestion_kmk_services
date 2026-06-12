const express = require('express');
const router = express.Router();
const Journal = require('../models/Journal');
const { protect, adminOnly } = require('../middleware/auth');

router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const total = await Journal.countDocuments();
    const logs = await Journal.find()
      .populate('utilisateur', 'nom email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));
    res.json({ success: true, data: logs, total });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

module.exports = router;

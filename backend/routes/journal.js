const express = require('express');
const router = express.Router();
const { desc, count } = require('drizzle-orm');
const { db, schema } = require('../db');
const { protect, adminOnly } = require('../middleware/auth');

const { journal } = schema;

router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const [{ value: total }] = await db.select({ value: count() }).from(journal);
    const logs = await db.query.journal.findMany({
      with: { utilisateur: { columns: { _id: true, nom: true, email: true } } },
      orderBy: [desc(journal.createdAt)],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
    });
    res.json({ success: true, data: logs, total });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

module.exports = router;

const express = require('express');
const router = express.Router();
const { eq } = require('drizzle-orm');
const { db, schema } = require('../db');
const { protect, adminOnly } = require('../middleware/auth');

const { parametres } = schema;

const CHAMPS = [
  'nomEntreprise', 'telephone', 'email', 'adresse', 'siteWeb', 'logo',
  'couleurPrimaire', 'couleurSecondaire', 'devise', 'tauxTVA', 'piedPage',
];

async function getOrCreate() {
  let p = await db.query.parametres.findFirst();
  if (!p) {
    [p] = await db.insert(parametres).values({}).returning();
  }
  return p;
}

router.use(protect);

router.get('/', async (req, res) => {
  const p = await getOrCreate();
  res.json({ success: true, data: p });
});

router.put('/', adminOnly, async (req, res) => {
  try {
    const current = await getOrCreate();
    const patch = {};
    for (const champ of CHAMPS) {
      if (req.body[champ] !== undefined) patch[champ] = req.body[champ];
    }
    if (Object.keys(patch).length === 0) {
      return res.json({ success: true, data: current });
    }
    const [p] = await db.update(parametres).set(patch).where(eq(parametres._id, current._id)).returning();
    res.json({ success: true, data: p });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

module.exports = router;

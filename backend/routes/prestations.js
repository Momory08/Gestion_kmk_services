const express = require('express');
const router = express.Router();
const { eq, and, asc } = require('drizzle-orm');
const { db, schema } = require('../db');
const { protect, adminOnly, resolveService, sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { prestations } = schema;

router.use(protect, resolveService);

router.get('/', async (req, res) => {
  const data = await db.query.prestations.findMany({
    where: and(eq(prestations.actif, true), serviceFilter(prestations, req)),
    orderBy: [asc(prestations.nom)],
  });
  res.json({ success: true, data });
});

router.post('/', adminOnly, async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { nom, description, categorie, prixUnitaire, unite } = req.body;
    const [p] = await db.insert(prestations).values({
      serviceId: req.serviceId, nom, description, categorie, prixUnitaire, unite: unite || 'forfait',
    }).returning();
    res.status(201).json({ success: true, data: p });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

router.put('/:id', adminOnly, async (req, res) => {
  try {
    const existing = await db.query.prestations.findFirst({ where: eq(prestations._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Prestation introuvable' });
    const { nom, description, categorie, prixUnitaire, unite, actif } = req.body;
    const [p] = await db.update(prestations)
      .set({ nom, description, categorie, prixUnitaire, unite, actif })
      .where(eq(prestations._id, req.params.id))
      .returning();
    res.json({ success: true, data: p });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

router.delete('/:id', adminOnly, async (req, res) => {
  try {
    const existing = await db.query.prestations.findFirst({ where: eq(prestations._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Prestation introuvable' });
    await db.update(prestations).set({ actif: false }).where(eq(prestations._id, req.params.id));
    res.json({ success: true, message: 'Prestation supprimée' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

module.exports = router;

const express = require('express');
const router = express.Router();
const { eq, and, asc } = require('drizzle-orm');
const { db, schema } = require('../db');
const { protect, adminOnly, resolveService, requireModule, sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { employes } = schema;

router.use(protect, resolveService, requireModule('employes'));

router.get('/', async (req, res) => {
  const data = await db.query.employes.findMany({
    where: and(eq(employes.actif, true), serviceFilter(employes, req)),
    orderBy: [asc(employes.nom)],
  });
  res.json({ success: true, data });
});

router.post('/', adminOnly, async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { nom, fonction, telephone, email, salaire, dateEmbauche, adresse } = req.body;
    const [e] = await db.insert(employes).values({
      serviceId: req.serviceId,
      nom, fonction, telephone, email, salaire,
      dateEmbauche: dateEmbauche ? new Date(dateEmbauche) : new Date(),
      adresse,
    }).returning();
    res.status(201).json({ success: true, data: e });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

router.put('/:id', adminOnly, async (req, res) => {
  try {
    const existing = await db.query.employes.findFirst({ where: eq(employes._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Employé introuvable' });
    const { nom, fonction, telephone, email, salaire, dateEmbauche, adresse, actif } = req.body;
    const [e] = await db.update(employes).set({
      nom, fonction, telephone, email, salaire,
      dateEmbauche: dateEmbauche ? new Date(dateEmbauche) : undefined,
      adresse, actif,
    }).where(eq(employes._id, req.params.id)).returning();
    res.json({ success: true, data: e });
  } catch (err) { res.status(400).json({ success: false, message: err.message }); }
});

router.delete('/:id', adminOnly, async (req, res) => {
  try {
    const existing = await db.query.employes.findFirst({ where: eq(employes._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Employé introuvable' });
    await db.update(employes).set({ actif: false }).where(eq(employes._id, req.params.id));
    res.json({ success: true, message: 'Employé supprimé' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;

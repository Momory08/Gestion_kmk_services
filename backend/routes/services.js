const express = require('express');
const router = express.Router();
const { eq, asc } = require('drizzle-orm');
const { db, schema } = require('../db');
const { protect, adminOnly } = require('../middleware/auth');

const { services, MODULES } = schema;

const CHAMPS = [
  'nom', 'prefixe', 'modules', 'nomEntreprise', 'logo', 'couleurPrimaire',
  'piedPage', 'telephone', 'email', 'adresse', 'actif',
];

const nettoieModules = (mods) =>
  Array.isArray(mods) ? mods.filter(m => MODULES.includes(m)) : undefined;

router.use(protect);

// Liste des centres — accessible à tout utilisateur connecté (sélecteur, listes déroulantes)
router.get('/', async (req, res) => {
  try {
    const rows = await db.query.services.findMany({ orderBy: [asc(services.nom)] });
    // Un gérant ne voit que son centre
    const data = req.user.serviceId ? rows.filter(s => s._id === req.user.serviceId) : rows;
    res.json({ success: true, data });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

router.post('/', adminOnly, async (req, res) => {
  try {
    const { nom, prefixe } = req.body;
    if (!nom || !prefixe) return res.status(400).json({ success: false, message: 'Nom et préfixe requis' });
    const [svc] = await db.insert(services).values({
      nom,
      prefixe: String(prefixe).toUpperCase().trim(),
      modules: nettoieModules(req.body.modules) || ['dashboard', 'recettes', 'depenses', 'clients', 'factures', 'rapports'],
      nomEntreprise: req.body.nomEntreprise || nom,
      logo: req.body.logo,
      couleurPrimaire: req.body.couleurPrimaire,
      piedPage: req.body.piedPage,
      telephone: req.body.telephone,
      email: req.body.email,
      adresse: req.body.adresse,
    }).returning();
    res.status(201).json({ success: true, data: svc });
  } catch (e) {
    const msg = /unique/i.test(e.message) ? 'Ce préfixe est déjà utilisé' : e.message;
    res.status(400).json({ success: false, message: msg });
  }
});

router.put('/:id', adminOnly, async (req, res) => {
  try {
    const patch = {};
    for (const champ of CHAMPS) {
      if (req.body[champ] === undefined) continue;
      if (champ === 'modules') patch.modules = nettoieModules(req.body.modules);
      else if (champ === 'prefixe') patch.prefixe = String(req.body.prefixe).toUpperCase().trim();
      else patch[champ] = req.body[champ];
    }
    if (Object.keys(patch).length === 0) {
      const current = await db.query.services.findFirst({ where: eq(services._id, req.params.id) });
      return res.json({ success: true, data: current });
    }
    const [svc] = await db.update(services).set(patch).where(eq(services._id, req.params.id)).returning();
    if (!svc) return res.status(404).json({ success: false, message: 'Centre introuvable' });
    res.json({ success: true, data: svc });
  } catch (e) {
    const msg = /unique/i.test(e.message) ? 'Ce préfixe est déjà utilisé' : e.message;
    res.status(400).json({ success: false, message: msg });
  }
});

// Désactivation (soft delete) — on ne supprime jamais pour préserver l'historique
router.delete('/:id', adminOnly, async (req, res) => {
  try {
    await db.update(services).set({ actif: false }).where(eq(services._id, req.params.id));
    res.json({ success: true, message: 'Centre désactivé' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
});

module.exports = router;

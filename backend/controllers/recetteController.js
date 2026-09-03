const { eq, and, gte, lte, desc, count } = require('drizzle-orm');
const { db, schema } = require('../db');
const { sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { recettes, factures } = schema;

exports.getRecettes = async (req, res) => {
  try {
    const { dateDebut, dateFin, page = 1, limit = 20 } = req.query;
    const filters = [serviceFilter(recettes, req)];
    if (dateDebut) filters.push(gte(recettes.date, new Date(dateDebut)));
    if (dateFin) filters.push(lte(recettes.date, new Date(dateFin)));
    const where = and(...filters);

    const [{ value: total }] = await db.select({ value: count() }).from(recettes).where(where);
    const rows = await db.query.recettes.findMany({
      where,
      with: {
        client: { columns: { _id: true, nom: true } },
        apprenant: { columns: { _id: true, nom: true } },
        facture: { columns: { _id: true, numero: true } },
      },
      orderBy: [desc(recettes.date)],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
    });

    res.json({ success: true, data: rows, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createRecette = async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { client, apprenant, facture, description, montant, date, modePaiement } = req.body;
    const [recette] = await db.insert(recettes).values({
      serviceId: req.serviceId,
      clientId: client || null,
      apprenantId: apprenant || null,
      factureId: facture || null,
      description,
      montant,
      date: date ? new Date(date) : new Date(),
      modePaiement: modePaiement || 'especes',
      creeParId: req.user._id,
    }).returning();

    if (recette.factureId) {
      const f = await db.query.factures.findFirst({ where: eq(factures._id, recette.factureId) });
      if (sameService(f, req)) {
        await db.update(factures).set({ statut: 'payee' }).where(eq(factures._id, recette.factureId));
      }
    }
    res.status(201).json({ success: true, data: recette });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteRecette = async (req, res) => {
  try {
    const existing = await db.query.recettes.findFirst({ where: eq(recettes._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Recette introuvable' });
    await db.delete(recettes).where(eq(recettes._id, req.params.id));
    res.json({ success: true, message: 'Recette supprimée' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

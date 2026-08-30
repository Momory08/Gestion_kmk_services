const { eq, and, gte, lte, desc, count } = require('drizzle-orm');
const { db, schema } = require('../db');
const { sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { depenses } = schema;

exports.getDepenses = async (req, res) => {
  try {
    const { categorie, dateDebut, dateFin, page = 1, limit = 20 } = req.query;
    const filters = [serviceFilter(depenses, req)];
    if (categorie) filters.push(eq(depenses.categorie, categorie));
    if (dateDebut) filters.push(gte(depenses.date, new Date(dateDebut)));
    if (dateFin) filters.push(lte(depenses.date, new Date(dateFin)));
    const where = and(...filters);

    const [{ value: total }] = await db.select({ value: count() }).from(depenses).where(where);
    const rows = await db.query.depenses.findMany({
      where,
      with: { creePar: { columns: { _id: true, nom: true } } },
      orderBy: [desc(depenses.date)],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
    });

    res.json({ success: true, data: rows, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createDepense = async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { categorie, description, montant, date, modePaiement, justificatif } = req.body;
    const [depense] = await db.insert(depenses).values({
      serviceId: req.serviceId,
      categorie,
      description,
      montant,
      date: date ? new Date(date) : new Date(),
      modePaiement: modePaiement || 'especes',
      justificatif,
      creeParId: req.user._id,
    }).returning();
    res.status(201).json({ success: true, data: depense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateDepense = async (req, res) => {
  try {
    const existing = await db.query.depenses.findFirst({ where: eq(depenses._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Dépense introuvable' });
    const { categorie, description, montant, date, modePaiement, justificatif } = req.body;
    const [depense] = await db.update(depenses).set({
      categorie,
      description,
      montant,
      date: date ? new Date(date) : undefined,
      modePaiement,
      justificatif,
    }).where(eq(depenses._id, req.params.id)).returning();
    res.json({ success: true, data: depense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteDepense = async (req, res) => {
  try {
    const existing = await db.query.depenses.findFirst({ where: eq(depenses._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Dépense introuvable' });
    await db.delete(depenses).where(eq(depenses._id, req.params.id));
    res.json({ success: true, message: 'Dépense supprimée' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const { eq, and, asc, desc } = require('drizzle-orm');
const { db, schema } = require('../db');
const { sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { stocks, mouvementsStock } = schema;

exports.getStocks = async (req, res) => {
  try {
    const { categorie, alerteOnly } = req.query;
    const where = and(serviceFilter(stocks, req), categorie ? eq(stocks.categorie, categorie) : undefined);
    const rows = await db.query.stocks.findMany({ where, orderBy: [asc(stocks.nom)] });
    const enAlerte = rows.filter(s => s.quantite <= s.seuilAlerte);
    const data = alerteOnly === 'true' ? enAlerte : rows;
    res.json({ success: true, data, alertes: enAlerte.length });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createStock = async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { nom, categorie, reference, quantite, seuilAlerte, prixAchat, prixVente, fournisseur, description } = req.body;
    const [stock] = await db.insert(stocks).values({
      serviceId: req.serviceId,
      nom, categorie, reference,
      quantite: quantite ?? 0,
      seuilAlerte: seuilAlerte ?? 5,
      prixAchat, prixVente, fournisseur, description,
    }).returning();
    res.status(201).json({ success: true, data: stock });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateStock = async (req, res) => {
  try {
    const existing = await db.query.stocks.findFirst({ where: eq(stocks._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Produit introuvable' });
    const { nom, categorie, reference, quantite, seuilAlerte, prixAchat, prixVente, fournisseur, description } = req.body;
    const [stock] = await db.update(stocks).set({
      nom, categorie, reference, quantite, seuilAlerte, prixAchat, prixVente, fournisseur, description,
    }).where(eq(stocks._id, req.params.id)).returning();
    res.json({ success: true, data: stock });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.mouvement = async (req, res) => {
  try {
    const { type, quantite, motif } = req.body;
    const stock = await db.query.stocks.findFirst({ where: eq(stocks._id, req.params.id) });
    if (!sameService(stock, req)) return res.status(404).json({ success: false, message: 'Produit introuvable' });

    const qte = Number(quantite);
    if (type === 'sortie' && stock.quantite < qte)
      return res.status(400).json({ success: false, message: 'Stock insuffisant' });

    const nouvelleQuantite = stock.quantite + (type === 'entree' ? qte : -qte);

    const updated = await db.transaction(async (tx) => {
      const [s] = await tx.update(stocks)
        .set({ quantite: nouvelleQuantite })
        .where(eq(stocks._id, stock._id))
        .returning();
      await tx.insert(mouvementsStock).values({
        serviceId: stock.serviceId, produitId: stock._id, type, quantite: qte, motif, creeParId: req.user._id,
      });
      return s;
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getMouvements = async (req, res) => {
  try {
    const stock = await db.query.stocks.findFirst({ where: eq(stocks._id, req.params.id) });
    if (!sameService(stock, req)) return res.status(404).json({ success: false, message: 'Produit introuvable' });
    const mouvements = await db.query.mouvementsStock.findMany({
      where: eq(mouvementsStock.produitId, req.params.id),
      with: { creePar: { columns: { _id: true, nom: true } } },
      orderBy: [desc(mouvementsStock.date)],
      limit: 50,
    });
    res.json({ success: true, data: mouvements });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteStock = async (req, res) => {
  try {
    const existing = await db.query.stocks.findFirst({ where: eq(stocks._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Produit introuvable' });
    await db.delete(stocks).where(eq(stocks._id, req.params.id));
    res.json({ success: true, message: 'Produit supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

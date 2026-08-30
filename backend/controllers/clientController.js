const { eq, and, or, like, desc, count } = require('drizzle-orm');
const { db, schema } = require('../db');
const { sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { clients } = schema;

exports.getClients = async (req, res) => {
  try {
    const { search, page = 1, limit = 20 } = req.query;
    const filters = [eq(clients.actif, true), serviceFilter(clients, req)];
    if (search) {
      const term = `%${search}%`;
      filters.push(or(like(clients.nom, term), like(clients.email, term), like(clients.telephone, term)));
    }
    const where = and(...filters);

    const [{ value: total }] = await db.select({ value: count() }).from(clients).where(where);
    const data = await db.query.clients.findMany({
      where,
      orderBy: [desc(clients.createdAt)],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
    });

    res.json({ success: true, data, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getClient = async (req, res) => {
  try {
    const client = await db.query.clients.findFirst({ where: eq(clients._id, req.params.id) });
    if (!sameService(client, req)) return res.status(404).json({ success: false, message: 'Client introuvable' });
    res.json({ success: true, data: client });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createClient = async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { nom, telephone, email, adresse, entreprise, notes } = req.body;
    const [client] = await db.insert(clients).values({
      serviceId: req.serviceId, nom, telephone, email, adresse, entreprise, notes,
    }).returning();
    res.status(201).json({ success: true, data: client });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateClient = async (req, res) => {
  try {
    const existing = await db.query.clients.findFirst({ where: eq(clients._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Client introuvable' });
    const { nom, telephone, email, adresse, entreprise, notes, actif } = req.body;
    const [client] = await db.update(clients)
      .set({ nom, telephone, email, adresse, entreprise, notes, actif })
      .where(eq(clients._id, req.params.id))
      .returning();
    res.json({ success: true, data: client });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteClient = async (req, res) => {
  try {
    const existing = await db.query.clients.findFirst({ where: eq(clients._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Client introuvable' });
    await db.update(clients).set({ actif: false }).where(eq(clients._id, req.params.id));
    res.json({ success: true, message: 'Client supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

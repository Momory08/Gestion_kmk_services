const express = require('express');
const router = express.Router();
const { eq, desc } = require('drizzle-orm');
const { db, schema } = require('../db');
const { protect, adminOnly } = require('../middleware/auth');

const { users, services } = schema;

const SANS_SECRET = { password: false, resetPasswordToken: false, resetPasswordExpire: false };

router.use(protect, adminOnly);

router.get('/', async (req, res) => {
  const data = await db.query.users.findMany({
    columns: SANS_SECRET,
    with: { service: { columns: { _id: true, nom: true, prefixe: true } } },
    orderBy: [desc(users.createdAt)],
  });
  res.json({ success: true, data });
});

router.put('/:id/toggle', async (req, res) => {
  try {
    const user = await db.query.users.findFirst({ where: eq(users._id, req.params.id) });
    if (!user) return res.status(404).json({ success: false, message: 'Utilisateur introuvable' });
    const [updated] = await db.update(users)
      .set({ actif: !user.actif })
      .where(eq(users._id, user._id))
      .returning();
    delete updated.password;
    res.json({ success: true, data: updated });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

router.put('/:id/role', async (req, res) => {
  try {
    const [user] = await db.update(users)
      .set({ role: req.body.role })
      .where(eq(users._id, req.params.id))
      .returning();
    if (user) delete user.password;
    res.json({ success: true, data: user });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

// (Ré)affecter un gérant à un centre. serviceId null = admin / global.
router.put('/:id/service', async (req, res) => {
  try {
    const { serviceId } = req.body;
    if (serviceId) {
      const svc = await db.query.services.findFirst({ where: eq(services._id, serviceId) });
      if (!svc) return res.status(400).json({ success: false, message: 'Centre introuvable' });
    }
    const [user] = await db.update(users)
      .set({ serviceId: serviceId || null })
      .where(eq(users._id, req.params.id))
      .returning();
    if (!user) return res.status(404).json({ success: false, message: 'Utilisateur introuvable' });
    delete user.password;
    res.json({ success: true, data: user });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
});

module.exports = router;

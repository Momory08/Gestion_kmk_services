const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');
const { eq, and, gt } = require('drizzle-orm');
const { db, schema } = require('../db');
const { hashPassword, verifyPassword } = require('../db/helpers');

const { users } = schema;

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '7d' });

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
});

const findByEmail = (email) =>
  db.query.users.findFirst({
    where: eq(users.email, String(email || '').toLowerCase()),
    with: { service: true },
  });

// Représentation publique d'un utilisateur (sans secret)
const publicUser = (user) => ({
  id: user._id,
  _id: user._id,
  nom: user.nom,
  email: user.email,
  role: user.role,
  serviceId: user.serviceId || null,
  service: user.service
    ? { _id: user.service._id, nom: user.service.nom, prefixe: user.service.prefixe, modules: user.service.modules }
    : null,
});

exports.register = async (req, res) => {
  try {
    const { nom, email, password, role, telephone, serviceId } = req.body;
    const existant = await findByEmail(email);
    if (existant) {
      return res.status(400).json({ success: false, message: 'Email déjà utilisé' });
    }
    if (serviceId) {
      const svc = await db.query.services.findFirst({ where: eq(schema.services._id, serviceId) });
      if (!svc) return res.status(400).json({ success: false, message: 'Centre introuvable' });
    }
    const [user] = await db.insert(users).values({
      nom,
      email: String(email).toLowerCase(),
      password: await hashPassword(password),
      role: role || 'employe',
      telephone,
      serviceId: serviceId || null,
    }).returning();
    res.status(201).json({ success: true, user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email et mot de passe requis' });

    const user = await findByEmail(email);
    if (!user || !(await verifyPassword(password, user.password)))
      return res.status(401).json({ success: false, message: 'Identifiants incorrects' });

    if (!user.actif)
      return res.status(403).json({ success: false, message: 'Compte désactivé' });

    const token = signToken(user._id);
    res.cookie('kmk_token', token, cookieOptions());
    res.json({ success: true, user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.logout = (req, res) => {
  res.clearCookie('kmk_token', { httpOnly: true, path: '/' });
  res.json({ success: true, message: 'Déconnecté' });
};

exports.getMe = async (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
};

exports.updatePassword = async (req, res) => {
  try {
    const user = await db.query.users.findFirst({ where: eq(users._id, req.user._id) });
    const { ancienPassword, nouveauPassword } = req.body;
    if (!(await verifyPassword(ancienPassword, user.password)))
      return res.status(400).json({ success: false, message: 'Ancien mot de passe incorrect' });
    await db.update(users)
      .set({ password: await hashPassword(nouveauPassword) })
      .where(eq(users._id, user._id));
    res.json({ success: true, message: 'Mot de passe mis à jour' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.forgotPassword = async (req, res) => {
  let user;
  try {
    user = await findByEmail(req.body.email);
    if (!user)
      return res.status(404).json({ success: false, message: 'Email introuvable' });

    const rawToken = crypto.randomBytes(20).toString('hex');
    const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    await db.update(users).set({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: new Date(Date.now() + 10 * 60 * 1000),
    }).where(eq(users._id, user._id));

    const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:5000'}?reset=${rawToken}`;

    if (process.env.EMAIL_HOST && process.env.EMAIL_USER) {
      const transporter = nodemailer.createTransport({
        host: process.env.EMAIL_HOST,
        port: parseInt(process.env.EMAIL_PORT) || 587,
        auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
      });
      await transporter.sendMail({
        from: `KMK Services <${process.env.EMAIL_USER}>`,
        to: user.email,
        subject: 'Réinitialisation de mot de passe',
        html: `<p>Cliquez sur ce lien pour réinitialiser votre mot de passe (valable 10 min) :</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
      });
    } else {
      console.warn(`[DEV] Lien de réinitialisation pour ${user.email}: ${resetUrl}`);
    }

    res.json({ success: true, message: 'Si cet email est enregistré, un lien de réinitialisation vous a été envoyé.' });
  } catch (error) {
    if (user) {
      await db.update(users)
        .set({ resetPasswordToken: null, resetPasswordExpire: null })
        .where(eq(users._id, user._id))
        .catch(() => {});
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');
    const user = await db.query.users.findFirst({
      where: and(
        eq(users.resetPasswordToken, hashedToken),
        gt(users.resetPasswordExpire, new Date()),
      ),
    });
    if (!user)
      return res.status(400).json({ success: false, message: 'Token invalide ou expiré' });

    await db.update(users).set({
      password: await hashPassword(req.body.password),
      resetPasswordToken: null,
      resetPasswordExpire: null,
    }).where(eq(users._id, user._id));

    const token = signToken(user._id);
    res.cookie('kmk_token', token, cookieOptions());
    res.json({ success: true, message: 'Mot de passe réinitialisé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

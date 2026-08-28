const User = require('../models/User');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const nodemailer = require('nodemailer');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE || '7d' });

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
});

exports.register = async (req, res) => {
  try {
    const { nom, email, password, role, telephone } = req.body;
    const existant = await User.findOne({ email });
    if (existant) {
      return res.status(400).json({ success: false, message: 'Email déjà utilisé' });
    }
    const user = await User.create({ nom, email, password, role, telephone });
    const token = signToken(user._id);
    res.cookie('kmk_token', token, cookieOptions());
    res.status(201).json({ success: true, user: { id: user._id, nom: user.nom, email: user.email, role: user.role } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ success: false, message: 'Email et mot de passe requis' });

    const user = await User.findOne({ email });
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ success: false, message: 'Identifiants incorrects' });

    if (!user.actif)
      return res.status(403).json({ success: false, message: 'Compte désactivé' });

    const token = signToken(user._id);
    res.cookie('kmk_token', token, cookieOptions());
    res.json({ success: true, user: { id: user._id, nom: user.nom, email: user.email, role: user.role } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.logout = (req, res) => {
  res.clearCookie('kmk_token', { httpOnly: true, path: '/' });
  res.json({ success: true, message: 'Déconnecté' });
};

exports.getMe = async (req, res) => {
  res.json({ success: true, user: req.user });
};

exports.updatePassword = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const { ancienPassword, nouveauPassword } = req.body;
    if (!(await user.comparePassword(ancienPassword)))
      return res.status(400).json({ success: false, message: 'Ancien mot de passe incorrect' });
    user.password = nouveauPassword;
    await user.save();
    res.json({ success: true, message: 'Mot de passe mis à jour' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.forgotPassword = async (req, res) => {
  let user;
  try {
    user = await User.findOne({ email: req.body.email });
    if (!user)
      return res.status(404).json({ success: false, message: 'Email introuvable' });

    const rawToken = crypto.randomBytes(20).toString('hex');
    user.resetPasswordToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000;
    await user.save({ validateBeforeSave: false });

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
      user.resetPasswordToken = undefined;
      user.resetPasswordExpire = undefined;
      await user.save({ validateBeforeSave: false }).catch(() => {});
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const hashedToken = crypto.createHash('sha256').update(req.params.token).digest('hex');
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    });
    if (!user)
      return res.status(400).json({ success: false, message: 'Token invalide ou expiré' });

    user.password = req.body.password;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;
    await user.save();

    const token = signToken(user._id);
    res.cookie('kmk_token', token, cookieOptions());
    res.json({ success: true, message: 'Mot de passe réinitialisé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

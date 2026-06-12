const User = require('../models/User');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRE });

exports.register = async (req, res) => {
  try {
    const { nom, email, password, role, telephone } = req.body;
    const existant = await User.findOne({ email });
    if (existant) {
      return res.status(400).json({ success: false, message: 'Email déjà utilisé' });
    }
    const user = await User.create({ nom, email, password, role, telephone });
    const token = signToken(user._id);
    res.status(201).json({ success: true, token, user: { id: user._id, nom: user.nom, email: user.email, role: user.role } });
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
    res.json({ success: true, token, user: { id: user._id, nom: user.nom, email: user.email, role: user.role } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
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
  try {
    const user = await User.findOne({ email: req.body.email });
    if (!user)
      return res.status(404).json({ success: false, message: 'Email introuvable' });

    const token = crypto.randomBytes(20).toString('hex');
    user.resetPasswordToken = crypto.createHash('sha256').update(token).digest('hex');
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000;
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, message: 'Email de réinitialisation envoyé', resetToken: token });
  } catch (error) {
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
    res.json({ success: true, token, message: 'Mot de passe réinitialisé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

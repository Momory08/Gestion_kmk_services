const jwt = require('jsonwebtoken');
const User = require('../models/User');

exports.protect = async (req, res, next) => {
  let token;

  if (req.cookies && req.cookies.kmk_token) {
    token = req.cookies.kmk_token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query.token) {
    // Fallback pour les liens de téléchargement (PDF, Excel) en mode dev cross-origin
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Non autorisé - Token manquant' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select('-password');
    if (!req.user || !req.user.actif) {
      return res.status(401).json({ success: false, message: 'Compte désactivé ou introuvable' });
    }
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Token invalide' });
  }
};

exports.adminOnly = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Accès réservé aux administrateurs' });
  }
  next();
};

exports.logAction = (module, action) => async (req, res, next) => {
  res.on('finish', async () => {
    if (res.statusCode < 400 && req.user) {
      try {
        const Journal = require('../models/Journal');
        await Journal.create({
          utilisateur: req.user._id,
          action,
          module,
          ip: req.ip,
        });
      } catch {}
    }
  });
  next();
};

const jwt = require('jsonwebtoken');
const { eq } = require('drizzle-orm');
const { db, schema } = require('../db');

// ===========================================================================
// CLOISONNEMENT PAR CENTRE (multi-services)
// ---------------------------------------------------------------------------
// Le cloisonnement est APPLICATIF (SQLite n'a pas de RLS). Règle d'or :
// toute route qui lit/écrit une table possédant `serviceId` DOIT être montée
// derrière `protect` + `resolveService`, puis filtrer sur `req.serviceId`.
//
//   req.user.serviceId = null  -> admin / global : voit tous les centres,
//                                 choisit le centre via ?service= ou body.service
//   req.user.serviceId = <id>  -> gérant : verrouillé sur son centre
//
// Après resolveService :
//   req.serviceId      -> centre courant de la requête (peut être null pour un admin)
//   req.serviceLocked  -> true si l'utilisateur ne peut pas changer de centre
// ===========================================================================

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
    const user = await db.query.users.findFirst({
      where: eq(schema.users._id, decoded.id),
      columns: { password: false, resetPasswordToken: false, resetPasswordExpire: false },
      with: { service: true },
    });
    if (!user || !user.actif) {
      return res.status(401).json({ success: false, message: 'Compte désactivé ou introuvable' });
    }
    req.user = user;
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

// Détermine le centre courant de la requête. À monter juste après `protect`.
exports.resolveService = (req, res, next) => {
  if (req.user.serviceId) {
    req.serviceId = req.user.serviceId;
    req.serviceLocked = true;
  } else {
    const fromQuery = req.query.service;
    const fromBody = req.body && req.body.service;
    req.serviceId = fromQuery || fromBody || null;
    req.serviceLocked = false;
  }
  next();
};

// Bloque un gérant si son centre n'a pas le module demandé. L'admin passe toujours.
exports.requireModule = (mod) => async (req, res, next) => {
  if (!req.user.serviceId) return next(); // admin / global
  try {
    const service = await db.query.services.findFirst({
      where: eq(schema.services._id, req.user.serviceId),
    });
    const modules = Array.isArray(service?.modules) ? service.modules : [];
    if (!modules.includes(mod)) {
      return res.status(403).json({ success: false, message: `Module « ${mod} » non activé pour votre centre` });
    }
    next();
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
};

// Vérifie qu'une ligne appartient bien au centre verrouillé de l'utilisateur.
// Renvoie true si l'accès est autorisé, false sinon (le caller répond 404).
exports.sameService = (row, req) => {
  if (!row) return false;
  if (!req.serviceLocked) return true;
  return row.serviceId === req.serviceId;
};

exports.logAction = (module, action) => async (req, res, next) => {
  res.on('finish', async () => {
    if (res.statusCode < 400 && req.user) {
      try {
        await db.insert(schema.journal).values({
          utilisateurId: req.user._id,
          serviceId: req.serviceId || req.user.serviceId || null,
          action,
          module,
          ip: req.ip,
        });
      } catch {}
    }
  });
  next();
};

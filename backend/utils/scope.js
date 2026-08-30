const { eq } = require('drizzle-orm');

// Filtre Drizzle sur le centre courant de la requête.
// - gérant : toujours son centre
// - admin sans ?service : undefined (pas de filtre -> tous les centres)
// - admin avec ?service=X : ce centre
const serviceFilter = (table, req) =>
  req.serviceId ? eq(table.serviceId, req.serviceId) : undefined;

// À appeler dans les créations. Renvoie false + répond 400 si l'admin n'a
// pas choisi de centre (un gérant a toujours req.serviceId).
const requireServiceChosen = (req, res) => {
  if (!req.serviceId) {
    res.status(400).json({ success: false, message: 'Centre requis : sélectionnez un centre avant de créer cet élément.' });
    return false;
  }
  return true;
};

module.exports = { serviceFilter, requireServiceChosen };

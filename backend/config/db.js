const { client } = require('../db');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Vérifie la connexion Turso au démarrage.
 * Plusieurs tentatives (le endpoint libSQL peut renvoyer un "fetch failed"
 * transitoire, surtout si la base est dans une région éloignée).
 * En cas d'échec persistant on NE bloque PAS le serveur : chaque requête
 * réessaiera d'elle-même dès que le réseau est rétabli.
 */
const connectDB = async ({ retries = 5, delayMs = 2000 } = {}) => {
  const host = (process.env.TURSO_DATABASE_URL || '').replace(/^libsql:\/\//, '');
  for (let tentative = 1; tentative <= retries; tentative++) {
    try {
      await client.execute('SELECT 1');
      console.log(`Turso (libSQL) connecté: ${host}`);
      return true;
    } catch (error) {
      const cause = error.cause?.message || error.message;
      console.warn(`Turso: tentative ${tentative}/${retries} échouée (${cause})`);
      if (tentative < retries) await sleep(delayMs);
    }
  }
  console.error(
    'Turso injoignable au démarrage — le serveur reste en ligne, ' +
    'les requêtes réessaieront automatiquement. Vérifiez TURSO_DATABASE_URL / TURSO_AUTH_TOKEN et votre connexion.'
  );
  return false;
};

module.exports = connectDB;

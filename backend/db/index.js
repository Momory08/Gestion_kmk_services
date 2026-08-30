const { createClient } = require('@libsql/client');
const { drizzle } = require('drizzle-orm/libsql');
const schema = require('./schema');

if (!process.env.TURSO_DATABASE_URL) {
  console.error('Erreur : TURSO_DATABASE_URL manquant dans .env');
  process.exit(1);
}

const client = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const db = drizzle(client, { schema });

module.exports = { db, client, schema };

/**
 * Applique les migrations SQL générées (db/migrations/*.sql) sur la base Turso.
 * Idempotent : les CREATE TABLE échouant sur "already exists" sont ignorés.
 * Exécution : npm run db:migrate
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { createClient } = require('@libsql/client');

const client = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function run() {
  const dir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  if (files.length === 0) {
    console.log('Aucune migration à appliquer.');
    return;
  }

  for (const file of files) {
    const sql = fs.readFileSync(path.join(dir, file), 'utf8');
    const statements = sql.split('--> statement-breakpoint').map(s => s.trim()).filter(Boolean);
    let applied = 0;
    let skipped = 0;
    for (const stmt of statements) {
      try {
        await client.execute(stmt);
        applied++;
      } catch (e) {
        if (/already exists|duplicate column/i.test(e.message)) {
          skipped++;
        } else {
          console.error(`\n❌ Échec sur :\n${stmt.slice(0, 200)}\n`);
          throw e;
        }
      }
    }
    console.log(`✓ ${file} : ${applied} appliquée(s), ${skipped} déjà présente(s)`);
  }

  const tables = await client.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  );
  console.log(`\n${tables.rows.length} tables : ${tables.rows.map(r => r.name).join(', ')}`);
}

run()
  .then(() => { console.log('\n🚀 Schéma synchronisé.'); process.exit(0); })
  .catch(err => { console.error('\nERREUR :', err.message); process.exit(1); });

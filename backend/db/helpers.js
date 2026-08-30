const bcrypt = require('bcryptjs');
const { sql } = require('drizzle-orm');
const { db } = require('./index');
const { counters } = require('./schema');

/**
 * Incrémente atomiquement un compteur et renvoie la nouvelle valeur.
 * Remplace l'ancien modèle Mongoose Counter (findByIdAndUpdate + $inc).
 */
async function nextSeq(name) {
  const rows = await db
    .insert(counters)
    .values({ _id: name, seq: 1 })
    .onConflictDoUpdate({ target: counters._id, set: { seq: sql`${counters.seq} + 1` } })
    .returning({ seq: counters.seq });
  return rows[0].seq;
}

const hashPassword = (plain) => bcrypt.hash(plain, 12);
const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

module.exports = { nextSeq, hashPassword, verifyPassword };

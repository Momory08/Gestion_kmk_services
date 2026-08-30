const { sql, eq, and, gte, lt, count } = require('drizzle-orm');
const { db, schema } = require('../db');

const { clients, factures, recettes, depenses, services } = schema;

const scoped = (col, serviceId) => (serviceId ? eq(col, serviceId) : undefined);

const sommeMontant = async (table, debut, fin, serviceId) => {
  const [row] = await db
    .select({ total: sql`COALESCE(SUM(${table.montant}), 0)`.mapWith(Number) })
    .from(table)
    .where(and(gte(table.date, debut), lt(table.date, fin), scoped(table.serviceId, serviceId)));
  return row.total;
};

const soldeCumule = async (serviceId) => {
  const [r] = await db.select({ total: sql`COALESCE(SUM(${recettes.montant}), 0)`.mapWith(Number) })
    .from(recettes).where(scoped(recettes.serviceId, serviceId));
  const [d] = await db.select({ total: sql`COALESCE(SUM(${depenses.montant}), 0)`.mapWith(Number) })
    .from(depenses).where(scoped(depenses.serviceId, serviceId));
  return r.total - d.total;
};

exports.getDashboard = async (req, res) => {
  try {
    const sid = req.serviceId || null;
    const now = new Date();
    const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const finJour = new Date(debutJour.getTime() + 24 * 60 * 60 * 1000);
    const debutMois = new Date(now.getFullYear(), now.getMonth(), 1);
    const finMois = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const [
      [{ value: totalClients }],
      [{ value: totalFactures }],
      [{ value: facturesImpayees }],
      recettesJour,
      recettesMois,
      depensesJour,
      depensesMois,
      statsRows,
      solde,
    ] = await Promise.all([
      db.select({ value: count() }).from(clients).where(and(eq(clients.actif, true), scoped(clients.serviceId, sid))),
      db.select({ value: count() }).from(factures).where(and(eq(factures.statut, 'payee'), scoped(factures.serviceId, sid))),
      db.select({ value: count() }).from(factures).where(and(eq(factures.statut, 'envoyee'), scoped(factures.serviceId, sid))),
      sommeMontant(recettes, debutJour, finJour, sid),
      sommeMontant(recettes, debutMois, finMois, sid),
      sommeMontant(depenses, debutJour, finJour, sid),
      sommeMontant(depenses, debutMois, finMois, sid),
      db.all(sql`
        SELECT CAST(strftime('%Y', ${recettes.date} / 1000, 'unixepoch') AS INTEGER) AS annee,
               CAST(strftime('%m', ${recettes.date} / 1000, 'unixepoch') AS INTEGER) AS mois,
               COALESCE(SUM(${recettes.montant}), 0) AS recettes
        FROM ${recettes}
        ${sid ? sql`WHERE ${recettes.serviceId} = ${sid}` : sql``}
        GROUP BY annee, mois
        ORDER BY annee, mois
        LIMIT 12
      `),
      soldeCumule(sid),
    ]);

    const statsParMois = statsRows.map(r => ({
      _id: { mois: Number(r.mois), annee: Number(r.annee) },
      recettes: Number(r.recettes),
    }));

    const data = {
      totalClients,
      totalFactures,
      facturesImpayees,
      recettesJour,
      recettesMois,
      depensesJour,
      depensesMois,
      beneficeJour: recettesJour - depensesJour,
      beneficeMois: recettesMois - depensesMois,
      soldeCumule: solde,
      statsParMois,
      consolide: !sid,
    };

    // Vue admin consolidée : ventilation par centre
    if (!sid) {
      const centres = await db.query.services.findMany({ where: eq(services.actif, true) });
      data.parService = await Promise.all(centres.map(async (c) => {
        const [rM, dM, sc] = await Promise.all([
          sommeMontant(recettes, debutMois, finMois, c._id),
          sommeMontant(depenses, debutMois, finMois, c._id),
          soldeCumule(c._id),
        ]);
        return {
          service: { _id: c._id, nom: c.nom, prefixe: c.prefixe },
          recettesMois: rM,
          depensesMois: dM,
          beneficeMois: rM - dM,
          soldeCumule: sc,
        };
      }));
    }

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const { sql, eq, and, gte, lte } = require('drizzle-orm');
const PDFDocument = require('pdfkit');
const XLSX = require('xlsx');
const { db, schema } = require('../db');

const { recettes, depenses, factures, services } = schema;

const scoped = (col, sid) => (sid ? eq(col, sid) : undefined);

const getPeriode = (type) => {
  const now = new Date();
  switch (type) {
    case 'jour':
      return { debut: new Date(now.getFullYear(), now.getMonth(), now.getDate()), fin: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59) };
    case 'semaine': {
      const day = now.getDay() || 7;
      const debut = new Date(now); debut.setDate(now.getDate() - day + 1); debut.setHours(0, 0, 0, 0);
      const fin = new Date(debut); fin.setDate(debut.getDate() + 6); fin.setHours(23, 59, 59, 999);
      return { debut, fin };
    }
    case 'mois':
      return { debut: new Date(now.getFullYear(), now.getMonth(), 1), fin: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59) };
    case 'annee':
      return { debut: new Date(now.getFullYear(), 0, 1), fin: new Date(now.getFullYear(), 11, 31, 23, 59, 59) };
    default:
      return { debut: new Date(0), fin: now };
  }
};

exports.getRapport = async (req, res) => {
  try {
    const sid = req.serviceId || null;
    const { type = 'mois' } = req.query;
    const { debut, fin } = getPeriode(type);

    const [recettesRows, depensesRows, facturesRows] = await Promise.all([
      db.select({
        _id: recettes.modePaiement,
        total: sql`COALESCE(SUM(${recettes.montant}), 0)`.mapWith(Number),
        count: sql`COUNT(*)`.mapWith(Number),
      }).from(recettes).where(and(gte(recettes.date, debut), lte(recettes.date, fin), scoped(recettes.serviceId, sid))).groupBy(recettes.modePaiement),

      db.select({
        _id: depenses.categorie,
        total: sql`COALESCE(SUM(${depenses.montant}), 0)`.mapWith(Number),
        count: sql`COUNT(*)`.mapWith(Number),
      }).from(depenses).where(and(gte(depenses.date, debut), lte(depenses.date, fin), scoped(depenses.serviceId, sid))).groupBy(depenses.categorie),

      db.select({
        _id: factures.statut,
        total: sql`COALESCE(SUM(${factures.total}), 0)`.mapWith(Number),
        count: sql`COUNT(*)`.mapWith(Number),
      }).from(factures).where(and(gte(factures.createdAt, debut), lte(factures.createdAt, fin), scoped(factures.serviceId, sid))).groupBy(factures.statut),
    ]);

    const totalRecettes = recettesRows.reduce((s, r) => s + r.total, 0);
    const totalDepenses = depensesRows.reduce((s, d) => s + d.total, 0);

    res.json({
      success: true,
      data: {
        periode: { type, debut, fin },
        consolide: !sid,
        totalRecettes,
        totalDepenses,
        benefice: totalRecettes - totalDepenses,
        recettesParMode: recettesRows,
        depensesParCategorie: depensesRows,
        facturesParStatut: facturesRows,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// En-tête (nom du centre si ?service, sinon consolidé)
async function enteteRapport(req) {
  const params = await db.query.parametres.findFirst() || {};
  if (req.serviceId) {
    const svc = await db.query.services.findFirst({ where: eq(services._id, req.serviceId) });
    return { titre: svc?.nomEntreprise || svc?.nom || params.nomEntreprise || 'KMK Prestation Services', params };
  }
  return { titre: `${params.nomEntreprise || 'KMK Prestation Services'} — Consolidé (tous centres)`, params };
}

exports.exportPDF = async (req, res) => {
  try {
    const sid = req.serviceId || null;
    const { type = 'jour' } = req.query;
    const { debut, fin } = getPeriode(type);
    const { titre, params } = await enteteRapport(req);

    const [recettesRows, depensesRows] = await Promise.all([
      db.query.recettes.findMany({
        where: and(gte(recettes.date, debut), lte(recettes.date, fin), scoped(recettes.serviceId, sid)),
        with: {
          client: { columns: { _id: true, nom: true } },
          apprenant: { columns: { _id: true, nom: true } },
        },
      }),
      db.query.depenses.findMany({ where: and(gte(depenses.date, debut), lte(depenses.date, fin), scoped(depenses.serviceId, sid)) }),
    ]);

    const totalR = recettesRows.reduce((s, r) => s + r.montant, 0);
    const totalD = depensesRows.reduce((s, d) => s + d.montant, 0);
    const devise = params.devise || 'FCFA';

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Rapport-${type}-${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.pdf`);
    doc.pipe(res);

    doc.fontSize(18).font('Helvetica-Bold').text(titre, { align: 'center' });
    doc.fontSize(13).fillColor('#0d6efd').text(`RAPPORT ${type.toUpperCase()}`, { align: 'center' });
    doc.fillColor('#000').fontSize(10).font('Helvetica').moveDown();
    doc.text(`Période : ${debut.toLocaleDateString('fr-FR')} - ${fin.toLocaleDateString('fr-FR')}`);
    doc.moveDown();

    doc.font('Helvetica-Bold').fontSize(12).fillColor('#28a745').text(`RECETTES : ${totalR.toLocaleString('fr-FR')} ${devise}`);
    recettesRows.forEach(r => doc.font('Helvetica').fontSize(9).fillColor('#000')
      .text(`  - ${r.description} | ${r.client?.nom || r.apprenant?.nom || ''} | ${r.montant.toLocaleString('fr-FR')} ${devise} | ${new Date(r.date).toLocaleDateString('fr-FR')}`));

    doc.moveDown().font('Helvetica-Bold').fontSize(12).fillColor('#dc3545').text(`DÉPENSES : ${totalD.toLocaleString('fr-FR')} ${devise}`);
    depensesRows.forEach(d => doc.font('Helvetica').fontSize(9).fillColor('#000')
      .text(`  - ${d.description} | ${d.categorie} | ${d.montant.toLocaleString('fr-FR')} ${devise} | ${new Date(d.date).toLocaleDateString('fr-FR')}`));

    doc.moveDown(2).font('Helvetica-Bold').fontSize(14).fillColor('#0d6efd')
      .text(`BÉNÉFICE NET : ${(totalR - totalD).toLocaleString('fr-FR')} ${devise}`, { align: 'right' });

    doc.end();
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.exportExcel = async (req, res) => {
  try {
    const sid = req.serviceId || null;
    const { type = 'mois' } = req.query;
    const { debut, fin } = getPeriode(type);
    const devise = 'FCFA';

    const [recettesRows, depensesRows] = await Promise.all([
      db.query.recettes.findMany({
        where: and(gte(recettes.date, debut), lte(recettes.date, fin), scoped(recettes.serviceId, sid)),
        with: {
          client: { columns: { _id: true, nom: true } },
          apprenant: { columns: { _id: true, nom: true } },
        },
      }),
      db.query.depenses.findMany({ where: and(gte(depenses.date, debut), lte(depenses.date, fin), scoped(depenses.serviceId, sid)) }),
    ]);

    const wb = XLSX.utils.book_new();

    const recettesData = recettesRows.map(r => ({
      Date: new Date(r.date).toLocaleDateString('fr-FR'),
      Description: r.description,
      'Client / Apprenant': r.client?.nom || r.apprenant?.nom || '',
      Montant: r.montant,
      'Mode Paiement': r.modePaiement,
      Devise: devise,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(recettesData), 'Recettes');

    const depensesData = depensesRows.map(d => ({
      Date: new Date(d.date).toLocaleDateString('fr-FR'),
      Description: d.description,
      Catégorie: d.categorie,
      Montant: d.montant,
      Devise: devise,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(depensesData), 'Dépenses');

    const totalR = recettesRows.reduce((s, r) => s + r.montant, 0);
    const totalD = depensesRows.reduce((s, d) => s + d.montant, 0);
    const resume = [{ 'Total Recettes': totalR, 'Total Dépenses': totalD, 'Bénéfice Net': totalR - totalD, Devise: devise }];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resume), 'Résumé');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=Rapport-${type}.xlsx`);
    res.send(buffer);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

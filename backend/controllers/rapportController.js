const Recette = require('../models/Recette');
const Depense = require('../models/Depense');
const Facture = require('../models/Facture');
const PDFDocument = require('pdfkit');
const XLSX = require('xlsx');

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
    const { type = 'mois' } = req.query;
    const { debut, fin } = getPeriode(type);

    const [recettes, depenses, facturesParStatut] = await Promise.all([
      Recette.aggregate([{ $match: { date: { $gte: debut, $lte: fin } } }, { $group: { _id: '$modePaiement', total: { $sum: '$montant' }, count: { $sum: 1 } } }]),
      Depense.aggregate([{ $match: { date: { $gte: debut, $lte: fin } } }, { $group: { _id: '$categorie', total: { $sum: '$montant' }, count: { $sum: 1 } } }]),
      Facture.aggregate([{ $match: { createdAt: { $gte: debut, $lte: fin } } }, { $group: { _id: '$statut', total: { $sum: '$total' }, count: { $sum: 1 } } }]),
    ]);

    const totalRecettes = recettes.reduce((s, r) => s + r.total, 0);
    const totalDepenses = depenses.reduce((s, d) => s + d.total, 0);

    res.json({
      success: true,
      data: {
        periode: { type, debut, fin },
        totalRecettes,
        totalDepenses,
        benefice: totalRecettes - totalDepenses,
        recettesParMode: recettes,
        depensesParCategorie: depenses,
        facturesParStatut,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.exportPDF = async (req, res) => {
  try {
    const { type = 'jour' } = req.query;
    const { debut, fin } = getPeriode(type);
    const Parametre = require('../models/Parametre');
    const params = await Parametre.findOne() || {};

    const [recettes, depenses] = await Promise.all([
      Recette.find({ date: { $gte: debut, $lte: fin } }).populate('client', 'nom'),
      Depense.find({ date: { $gte: debut, $lte: fin } }),
    ]);

    const totalR = recettes.reduce((s, r) => s + r.montant, 0);
    const totalD = depenses.reduce((s, d) => s + d.montant, 0);
    const devise = params.devise || 'FCFA';

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Rapport-${type}-${new Date().toLocaleDateString('fr-FR').replace(/\//g, '-')}.pdf`);
    doc.pipe(res);

    doc.fontSize(18).font('Helvetica-Bold').text(params.nomEntreprise || 'KMK Prestation Services', { align: 'center' });
    doc.fontSize(13).fillColor('#0d6efd').text(`RAPPORT ${type.toUpperCase()}`, { align: 'center' });
    doc.fillColor('#000').fontSize(10).font('Helvetica').moveDown();
    doc.text(`Période : ${debut.toLocaleDateString('fr-FR')} - ${fin.toLocaleDateString('fr-FR')}`);
    doc.moveDown();

    doc.font('Helvetica-Bold').fontSize(12).fillColor('#28a745').text(`RECETTES : ${totalR.toLocaleString('fr-FR')} ${devise}`);
    recettes.forEach(r => doc.font('Helvetica').fontSize(9).fillColor('#000')
      .text(`  - ${r.description} | ${r.client?.nom || ''} | ${r.montant.toLocaleString('fr-FR')} ${devise} | ${new Date(r.date).toLocaleDateString('fr-FR')}`));

    doc.moveDown().font('Helvetica-Bold').fontSize(12).fillColor('#dc3545').text(`DÉPENSES : ${totalD.toLocaleString('fr-FR')} ${devise}`);
    depenses.forEach(d => doc.font('Helvetica').fontSize(9).fillColor('#000')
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
    const { type = 'mois' } = req.query;
    const { debut, fin } = getPeriode(type);
    const devise = 'FCFA';

    const [recettes, depenses] = await Promise.all([
      Recette.find({ date: { $gte: debut, $lte: fin } }).populate('client', 'nom'),
      Depense.find({ date: { $gte: debut, $lte: fin } }),
    ]);

    const wb = XLSX.utils.book_new();

    const recettesData = recettes.map(r => ({
      Date: new Date(r.date).toLocaleDateString('fr-FR'),
      Description: r.description,
      Client: r.client?.nom || '',
      Montant: r.montant,
      'Mode Paiement': r.modePaiement,
      Devise: devise,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(recettesData), 'Recettes');

    const depensesData = depenses.map(d => ({
      Date: new Date(d.date).toLocaleDateString('fr-FR'),
      Description: d.description,
      Catégorie: d.categorie,
      Montant: d.montant,
      Devise: devise,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(depensesData), 'Dépenses');

    const totalR = recettes.reduce((s, r) => s + r.montant, 0);
    const totalD = depenses.reduce((s, d) => s + d.montant, 0);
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

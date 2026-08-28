const Devis = require('../models/Devis');
const Facture = require('../models/Facture');
const PDFDocument = require('pdfkit');

exports.getDevis = async (req, res) => {
  try {
    const { statut, page = 1, limit = 20 } = req.query;
    const query = {};
    if (statut) query.statut = statut;

    const total = await Devis.countDocuments(query);
    const devis = await Devis.find(query)
      .populate('client', 'nom telephone email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({ success: true, data: devis, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getDevisById = async (req, res) => {
  try {
    const devis = await Devis.findById(req.params.id)
      .populate('client')
      .populate('lignes.prestation')
      .populate('creePar', 'nom');
    if (!devis) return res.status(404).json({ success: false, message: 'Devis introuvable' });
    res.json({ success: true, data: devis });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createDevis = async (req, res) => {
  try {
    const { client, lignes, remise = 0, tva = 0, notes, validiteJours = 30 } = req.body;

    const lignesCalculees = lignes.map(l => ({
      ...l,
      total: l.quantite * l.prixUnitaire,
    }));
    const sousTotal = lignesCalculees.reduce((sum, l) => sum + l.total, 0);
    const montantRemise = (sousTotal * remise) / 100;
    const montantTVA = ((sousTotal - montantRemise) * tva) / 100;
    const total = sousTotal - montantRemise + montantTVA;

    const devis = await Devis.create({
      client, lignes: lignesCalculees, sousTotal, remise, tva, total,
      notes, validiteJours, creePar: req.user._id,
    });

    await devis.populate('client', 'nom telephone email');
    res.status(201).json({ success: true, data: devis });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateStatut = async (req, res) => {
  try {
    const { statut } = req.body;
    const devis = await Devis.findById(req.params.id);
    if (!devis) return res.status(404).json({ success: false, message: 'Devis introuvable' });
    if (devis.statut === 'converti') return res.status(400).json({ success: false, message: 'Impossible de modifier un devis converti' });

    devis.statut = statut;
    await devis.save();
    await devis.populate('client', 'nom');
    res.json({ success: true, data: devis });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.convertToFacture = async (req, res) => {
  try {
    const devis = await Devis.findById(req.params.id).populate('client');
    if (!devis) return res.status(404).json({ success: false, message: 'Devis introuvable' });
    if (devis.statut === 'converti') return res.status(400).json({ success: false, message: 'Devis déjà converti en facture' });
    if (devis.statut === 'refuse') return res.status(400).json({ success: false, message: 'Impossible de convertir un devis refusé' });

    const facture = await Facture.create({
      client: devis.client._id,
      lignes: devis.lignes,
      sousTotal: devis.sousTotal,
      remise: devis.remise,
      tva: devis.tva,
      total: devis.total,
      notes: devis.notes,
      creePar: req.user._id,
    });

    devis.statut = 'converti';
    devis.factureId = facture._id;
    await devis.save();

    res.json({ success: true, data: facture, message: `Facture ${facture.numero} créée avec succès` });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteDevis = async (req, res) => {
  try {
    const devis = await Devis.findById(req.params.id);
    if (!devis) return res.status(404).json({ success: false, message: 'Devis introuvable' });
    if (devis.statut === 'converti') return res.status(400).json({ success: false, message: 'Impossible de supprimer un devis converti en facture' });
    await devis.deleteOne();
    res.json({ success: true, message: 'Devis supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.generatePDF = async (req, res) => {
  try {
    const Parametre = require('../models/Parametre');
    const devis = await Devis.findById(req.params.id)
      .populate('client')
      .populate('lignes.prestation');
    if (!devis) return res.status(404).json({ success: false, message: 'Devis introuvable' });

    const params = await Parametre.findOne() || {};
    const devise = params.devise || 'GNF';
    const nomEntreprise = params.nomEntreprise || 'KMK Prestation Services';

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Devis-${devis.numero}.pdf`);
    doc.pipe(res);

    doc.fontSize(20).font('Helvetica-Bold').text(nomEntreprise, { align: 'center' });
    doc.fontSize(10).font('Helvetica').text(params.adresse || '', { align: 'center' });
    doc.text(`Tél: ${params.telephone || ''}  |  Email: ${params.email || ''}`, { align: 'center' });
    doc.moveDown();

    doc.fontSize(16).font('Helvetica-Bold').fillColor('#198754').text('DEVIS / PROFORMA', { align: 'center' });
    doc.fillColor('#000').fontSize(11).font('Helvetica');
    doc.moveDown(0.5);
    doc.text(`N° : ${devis.numero}`);
    doc.text(`Date : ${new Date(devis.createdAt).toLocaleDateString('fr-FR')}`);

    const dateValidite = new Date(devis.createdAt);
    dateValidite.setDate(dateValidite.getDate() + (devis.validiteJours || 30));
    doc.text(`Valable jusqu'au : ${dateValidite.toLocaleDateString('fr-FR')}`);

    doc.moveDown();
    doc.font('Helvetica-Bold').text('ÉTABLI POUR :');
    doc.font('Helvetica').text(devis.client.nom);
    if (devis.client.telephone) doc.text(`Tél: ${devis.client.telephone}`);
    if (devis.client.email) doc.text(`Email: ${devis.client.email}`);
    if (devis.client.adresse) doc.text(devis.client.adresse);

    doc.moveDown();
    const tableTop = doc.y;
    const cols = [50, 250, 320, 390, 460];
    const headers = ['Désignation', 'Qté', 'Prix U.', 'Total'];

    doc.font('Helvetica-Bold').fontSize(10);
    doc.rect(50, tableTop, 510, 20).fill('#198754');
    doc.fillColor('#fff');
    headers.forEach((h, i) => doc.text(h, cols[i], tableTop + 5));

    let y = tableTop + 25;
    doc.fillColor('#000').font('Helvetica').fontSize(9);
    devis.lignes.forEach((ligne, idx) => {
      if (idx % 2 === 0) doc.rect(50, y - 3, 510, 18).fill('#f8f9fa');
      doc.fillColor('#000');
      doc.text(ligne.designation, cols[0], y, { width: 195 });
      doc.text(String(ligne.quantite), cols[1], y);
      doc.text(`${ligne.prixUnitaire.toLocaleString('fr-FR')} ${devise}`, cols[2], y);
      doc.text(`${ligne.total.toLocaleString('fr-FR')} ${devise}`, cols[3], y);
      y += 20;
    });

    doc.moveTo(50, y).lineTo(560, y).stroke();
    y += 10;
    doc.font('Helvetica-Bold').fontSize(10);
    doc.text(`Sous-total: ${devis.sousTotal.toLocaleString('fr-FR')} ${devise}`, { align: 'right' });
    if (devis.remise > 0)
      doc.text(`Remise (${devis.remise}%): -${((devis.sousTotal * devis.remise) / 100).toLocaleString('fr-FR')} ${devise}`, { align: 'right' });
    if (devis.tva > 0)
      doc.text(`TVA (${devis.tva}%): ${(((devis.sousTotal - (devis.sousTotal * devis.remise) / 100) * devis.tva) / 100).toLocaleString('fr-FR')} ${devise}`, { align: 'right' });

    doc.fontSize(13).fillColor('#198754')
      .text(`TOTAL : ${devis.total.toLocaleString('fr-FR')} ${devise}`, { align: 'right' });

    if (devis.notes) {
      doc.moveDown().fillColor('#000').fontSize(10).font('Helvetica').text(`Notes : ${devis.notes}`);
    }

    doc.moveDown(2).fillColor('#555').fontSize(9)
      .text(`Ce devis est valable ${devis.validiteJours} jours à compter de sa date d'émission.`);
    doc.moveDown().fillColor('#666').fontSize(9)
      .text(params.piedPage || 'Merci pour votre confiance', { align: 'center' });

    doc.end();
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

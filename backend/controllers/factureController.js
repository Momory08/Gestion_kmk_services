const Facture = require('../models/Facture');
const PDFDocument = require('pdfkit');

exports.getFactures = async (req, res) => {
  try {
    const { statut, page = 1, limit = 20, search } = req.query;
    const query = {};
    if (statut) query.statut = statut;

    const total = await Facture.countDocuments(query);
    const factures = await Facture.find(query)
      .populate('client', 'nom telephone email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({ success: true, data: factures, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getFacture = async (req, res) => {
  try {
    const facture = await Facture.findById(req.params.id)
      .populate('client')
      .populate('lignes.prestation')
      .populate('creePar', 'nom');
    if (!facture) return res.status(404).json({ success: false, message: 'Facture introuvable' });
    res.json({ success: true, data: facture });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createFacture = async (req, res) => {
  try {
    const { client, lignes, remise = 0, tva = 0, notes, dateEcheance } = req.body;

    const lignesCalculees = lignes.map(l => ({
      ...l,
      total: l.quantite * l.prixUnitaire,
    }));
    const sousTotal = lignesCalculees.reduce((sum, l) => sum + l.total, 0);
    const montantRemise = (sousTotal * remise) / 100;
    const montantTVA = ((sousTotal - montantRemise) * tva) / 100;
    const total = sousTotal - montantRemise + montantTVA;

    const facture = await Facture.create({
      client, lignes: lignesCalculees, sousTotal, remise, tva, total,
      notes, dateEcheance, creePar: req.user._id,
    });

    await facture.populate('client', 'nom telephone email');
    res.status(201).json({ success: true, data: facture });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateStatut = async (req, res) => {
  try {
    const facture = await Facture.findByIdAndUpdate(
      req.params.id,
      { statut: req.body.statut },
      { new: true }
    ).populate('client', 'nom');
    if (!facture) return res.status(404).json({ success: false, message: 'Facture introuvable' });
    res.json({ success: true, data: facture });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.generatePDF = async (req, res) => {
  try {
    const Parametre = require('../models/Parametre');
    const facture = await Facture.findById(req.params.id)
      .populate('client')
      .populate('lignes.prestation');
    if (!facture) return res.status(404).json({ success: false, message: 'Facture introuvable' });

    const params = await Parametre.findOne() || {};
    const devise = params.devise || 'FCFA';
    const nomEntreprise = params.nomEntreprise || 'KMK Prestation Services';

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Facture-${facture.numero}.pdf`);
    doc.pipe(res);

    // En-tête
    doc.fontSize(20).font('Helvetica-Bold').text(nomEntreprise, { align: 'center' });
    doc.fontSize(10).font('Helvetica').text(params.adresse || '', { align: 'center' });
    doc.text(`Tél: ${params.telephone || ''}  |  Email: ${params.email || ''}`, { align: 'center' });
    doc.moveDown();

    doc.fontSize(16).font('Helvetica-Bold').fillColor('#0d6efd').text('FACTURE', { align: 'center' });
    doc.fillColor('#000').fontSize(11).font('Helvetica');
    doc.moveDown(0.5);
    doc.text(`N° : ${facture.numero}`);
    doc.text(`Date : ${new Date(facture.createdAt).toLocaleDateString('fr-FR')}`);
    if (facture.dateEcheance)
      doc.text(`Échéance : ${new Date(facture.dateEcheance).toLocaleDateString('fr-FR')}`);

    doc.moveDown();
    doc.font('Helvetica-Bold').text('FACTURER À :');
    doc.font('Helvetica').text(facture.client.nom);
    if (facture.client.telephone) doc.text(`Tél: ${facture.client.telephone}`);
    if (facture.client.email) doc.text(`Email: ${facture.client.email}`);
    if (facture.client.adresse) doc.text(facture.client.adresse);

    // Tableau
    doc.moveDown();
    const tableTop = doc.y;
    const cols = [50, 250, 320, 390, 460];
    const headers = ['Désignation', 'Qté', 'Prix U.', 'Total'];

    doc.font('Helvetica-Bold').fontSize(10);
    doc.rect(50, tableTop, 510, 20).fill('#0d6efd');
    doc.fillColor('#fff');
    headers.forEach((h, i) => doc.text(h, cols[i], tableTop + 5));

    let y = tableTop + 25;
    doc.fillColor('#000').font('Helvetica').fontSize(9);
    facture.lignes.forEach((ligne, idx) => {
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
    doc.text(`Sous-total: ${facture.sousTotal.toLocaleString('fr-FR')} ${devise}`, { align: 'right' });
    if (facture.remise > 0)
      doc.text(`Remise (${facture.remise}%): -${((facture.sousTotal * facture.remise) / 100).toLocaleString('fr-FR')} ${devise}`, { align: 'right' });
    if (facture.tva > 0)
      doc.text(`TVA (${facture.tva}%): ${(((facture.sousTotal - (facture.sousTotal * facture.remise) / 100) * facture.tva) / 100).toLocaleString('fr-FR')} ${devise}`, { align: 'right' });

    doc.fontSize(13).fillColor('#0d6efd')
      .text(`TOTAL : ${facture.total.toLocaleString('fr-FR')} ${devise}`, { align: 'right' });

    if (facture.notes) {
      doc.moveDown().fillColor('#000').fontSize(10).font('Helvetica')
        .text(`Notes : ${facture.notes}`);
    }

    doc.moveDown(3).fontSize(9).fillColor('#666')
      .text(params.piedPage || 'Merci pour votre confiance', { align: 'center' });

    doc.end();
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.addPaiement = async (req, res) => {
  try {
    const { montant, date, modePaiement, note } = req.body;
    const facture = await Facture.findById(req.params.id);
    if (!facture) return res.status(404).json({ success: false, message: 'Facture introuvable' });
    if (facture.statut === 'payee') return res.status(400).json({ success: false, message: 'Facture déjà payée intégralement' });
    if (facture.statut === 'annulee') return res.status(400).json({ success: false, message: 'Impossible d\'ajouter un paiement sur une facture annulée' });

    const resteAPayer = facture.total - facture.montantPaye;
    if (montant > resteAPayer + 0.01) {
      return res.status(400).json({ success: false, message: `Le montant dépasse le reste à payer (${resteAPayer.toLocaleString('fr-FR')})` });
    }

    facture.paiements.push({ montant, date: date || new Date(), modePaiement: modePaiement || 'especes', note });
    facture.montantPaye = facture.paiements.reduce((sum, p) => sum + p.montant, 0);

    if (facture.montantPaye >= facture.total) {
      facture.statut = 'payee';
    } else if (facture.statut === 'brouillon') {
      facture.statut = 'envoyee';
    }

    await facture.save();
    await facture.populate('client', 'nom telephone email');
    res.json({ success: true, data: facture });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deletePaiement = async (req, res) => {
  try {
    const facture = await Facture.findById(req.params.id);
    if (!facture) return res.status(404).json({ success: false, message: 'Facture introuvable' });

    const paiement = facture.paiements.id(req.params.paiementId);
    if (!paiement) return res.status(404).json({ success: false, message: 'Paiement introuvable' });

    paiement.deleteOne();
    facture.montantPaye = facture.paiements.reduce((sum, p) => sum + p.montant, 0);

    if (facture.statut === 'payee' && facture.montantPaye < facture.total) {
      facture.statut = 'envoyee';
    }

    await facture.save();
    res.json({ success: true, data: facture });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteFacture = async (req, res) => {
  try {
    const facture = await Facture.findById(req.params.id);
    if (!facture) return res.status(404).json({ success: false, message: 'Facture introuvable' });
    if (facture.statut === 'payee')
      return res.status(400).json({ success: false, message: 'Impossible de supprimer une facture payée' });
    await facture.deleteOne();
    res.json({ success: true, message: 'Facture supprimée' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const { eq, and, desc, count } = require('drizzle-orm');
const PDFDocument = require('pdfkit');
const { db, schema } = require('../db');
const { nextSeq } = require('../db/helpers');
const { sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { devis, devisLignes, factures, factureLignes, services } = schema;

function calculerTotaux(lignes, remise = 0, tva = 0) {
  const lignesCalculees = lignes.map(l => ({
    prestationId: l.prestation || l.prestationId || null,
    designation: l.designation,
    quantite: l.quantite,
    prixUnitaire: l.prixUnitaire,
    total: l.quantite * l.prixUnitaire,
  }));
  const sousTotal = lignesCalculees.reduce((s, l) => s + l.total, 0);
  const montantRemise = (sousTotal * remise) / 100;
  const montantTVA = ((sousTotal - montantRemise) * tva) / 100;
  const total = sousTotal - montantRemise + montantTVA;
  return { lignesCalculees, sousTotal, total };
}

async function prefixePour(serviceId) {
  const service = await db.query.services.findFirst({ where: eq(services._id, serviceId) });
  return service?.prefixe || 'KMK';
}

function chargerDevisComplet(id) {
  return db.query.devis.findFirst({
    where: eq(devis._id, id),
    with: {
      client: true,
      service: true,
      creePar: { columns: { _id: true, nom: true } },
      lignes: { with: { prestation: true } },
    },
  });
}

exports.getDevis = async (req, res) => {
  try {
    const { statut, page = 1, limit = 20 } = req.query;
    const where = and(serviceFilter(devis, req), statut ? eq(devis.statut, statut) : undefined);

    const [{ value: total }] = await db.select({ value: count() }).from(devis).where(where);
    const data = await db.query.devis.findMany({
      where,
      with: { client: { columns: { _id: true, nom: true, telephone: true, email: true } } },
      orderBy: [desc(devis.createdAt)],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
    });

    res.json({ success: true, data, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getDevisById = async (req, res) => {
  try {
    const d = await chargerDevisComplet(req.params.id);
    if (!sameService(d, req)) return res.status(404).json({ success: false, message: 'Devis introuvable' });
    res.json({ success: true, data: d });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createDevis = async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { client, lignes, remise = 0, tva = 0, notes, validiteJours = 30 } = req.body;
    if (!client || !Array.isArray(lignes) || lignes.length === 0)
      return res.status(400).json({ success: false, message: 'Client et lignes requis' });

    const { lignesCalculees, sousTotal, total } = calculerTotaux(lignes, remise, tva);
    const prefixe = await prefixePour(req.serviceId);
    const seq = await nextSeq(`devis:${req.serviceId}`);
    const numero = `${prefixe}-DEV-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const created = await db.transaction(async (tx) => {
      const [dv] = await tx.insert(devis).values({
        serviceId: req.serviceId,
        numero, clientId: client, sousTotal, remise, tva, total, notes, validiteJours,
        creeParId: req.user._id,
      }).returning();
      await tx.insert(devisLignes).values(lignesCalculees.map(l => ({ ...l, devisId: dv._id })));
      return dv;
    });

    const complete = await chargerDevisComplet(created._id);
    res.status(201).json({ success: true, data: complete });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateStatut = async (req, res) => {
  try {
    const { statut } = req.body;
    const d = await db.query.devis.findFirst({ where: eq(devis._id, req.params.id) });
    if (!sameService(d, req)) return res.status(404).json({ success: false, message: 'Devis introuvable' });
    if (d.statut === 'converti') return res.status(400).json({ success: false, message: 'Impossible de modifier un devis converti' });

    await db.update(devis).set({ statut }).where(eq(devis._id, d._id));
    const complete = await chargerDevisComplet(d._id);
    res.json({ success: true, data: complete });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.convertToFacture = async (req, res) => {
  try {
    const d = await db.query.devis.findFirst({
      where: eq(devis._id, req.params.id),
      with: { lignes: true },
    });
    if (!sameService(d, req)) return res.status(404).json({ success: false, message: 'Devis introuvable' });
    if (d.statut === 'converti') return res.status(400).json({ success: false, message: 'Devis déjà converti en facture' });
    if (d.statut === 'refuse') return res.status(400).json({ success: false, message: 'Impossible de convertir un devis refusé' });

    const prefixe = await prefixePour(d.serviceId);
    const seq = await nextSeq(`facture:${d.serviceId}`);
    const numero = `${prefixe}-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;

    const facture = await db.transaction(async (tx) => {
      const [f] = await tx.insert(factures).values({
        serviceId: d.serviceId,
        numero,
        clientId: d.clientId,
        sousTotal: d.sousTotal,
        remise: d.remise,
        tva: d.tva,
        total: d.total,
        notes: d.notes,
        creeParId: req.user._id,
      }).returning();
      await tx.insert(factureLignes).values(d.lignes.map(l => ({
        factureId: f._id,
        prestationId: l.prestationId,
        designation: l.designation,
        quantite: l.quantite,
        prixUnitaire: l.prixUnitaire,
        total: l.total,
      })));
      await tx.update(devis).set({ statut: 'converti', factureId: f._id }).where(eq(devis._id, d._id));
      return f;
    });

    res.json({ success: true, data: facture, message: `Facture ${facture.numero} créée avec succès` });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteDevis = async (req, res) => {
  try {
    const d = await db.query.devis.findFirst({ where: eq(devis._id, req.params.id) });
    if (!sameService(d, req)) return res.status(404).json({ success: false, message: 'Devis introuvable' });
    if (d.statut === 'converti') return res.status(400).json({ success: false, message: 'Impossible de supprimer un devis converti en facture' });
    await db.delete(devis).where(eq(devis._id, d._id));
    res.json({ success: true, message: 'Devis supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.generatePDF = async (req, res) => {
  try {
    const devisData = await chargerDevisComplet(req.params.id);
    if (!sameService(devisData, req)) return res.status(404).json({ success: false, message: 'Devis introuvable' });

    const params = await db.query.parametres.findFirst() || {};
    const svc = devisData.service || {};
    const devise = params.devise || 'GNF';
    const nomEntreprise = svc.nomEntreprise || svc.nom || params.nomEntreprise || 'KMK Prestation Services';
    const adresse = svc.adresse || params.adresse || '';
    const telephone = svc.telephone || params.telephone || '';
    const email = svc.email || params.email || '';
    const piedPage = svc.piedPage || params.piedPage || 'Merci pour votre confiance';

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Devis-${devisData.numero}.pdf`);
    doc.pipe(res);

    doc.fontSize(20).font('Helvetica-Bold').text(nomEntreprise, { align: 'center' });
    doc.fontSize(10).font('Helvetica').text(adresse, { align: 'center' });
    doc.text(`Tél: ${telephone}  |  Email: ${email}`, { align: 'center' });
    doc.moveDown();

    doc.fontSize(16).font('Helvetica-Bold').fillColor('#198754').text('DEVIS / PROFORMA', { align: 'center' });
    doc.fillColor('#000').fontSize(11).font('Helvetica');
    doc.moveDown(0.5);
    doc.text(`N° : ${devisData.numero}`);
    doc.text(`Date : ${new Date(devisData.createdAt).toLocaleDateString('fr-FR')}`);

    const dateValidite = new Date(devisData.createdAt);
    dateValidite.setDate(dateValidite.getDate() + (devisData.validiteJours || 30));
    doc.text(`Valable jusqu'au : ${dateValidite.toLocaleDateString('fr-FR')}`);

    doc.moveDown();
    doc.font('Helvetica-Bold').text('ÉTABLI POUR :');
    doc.font('Helvetica').text(devisData.client.nom);
    if (devisData.client.telephone) doc.text(`Tél: ${devisData.client.telephone}`);
    if (devisData.client.email) doc.text(`Email: ${devisData.client.email}`);
    if (devisData.client.adresse) doc.text(devisData.client.adresse);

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
    devisData.lignes.forEach((ligne, idx) => {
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
    doc.text(`Sous-total: ${devisData.sousTotal.toLocaleString('fr-FR')} ${devise}`, { align: 'right' });
    if (devisData.remise > 0)
      doc.text(`Remise (${devisData.remise}%): -${((devisData.sousTotal * devisData.remise) / 100).toLocaleString('fr-FR')} ${devise}`, { align: 'right' });
    if (devisData.tva > 0)
      doc.text(`TVA (${devisData.tva}%): ${(((devisData.sousTotal - (devisData.sousTotal * devisData.remise) / 100) * devisData.tva) / 100).toLocaleString('fr-FR')} ${devise}`, { align: 'right' });

    doc.fontSize(13).fillColor('#198754')
      .text(`TOTAL : ${devisData.total.toLocaleString('fr-FR')} ${devise}`, { align: 'right' });

    if (devisData.notes) {
      doc.moveDown().fillColor('#000').fontSize(10).font('Helvetica').text(`Notes : ${devisData.notes}`);
    }

    doc.moveDown(2).fillColor('#555').fontSize(9)
      .text(`Ce devis est valable ${devisData.validiteJours} jours à compter de sa date d'émission.`);
    doc.moveDown().fillColor('#666').fontSize(9)
      .text(piedPage, { align: 'center' });

    doc.end();
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

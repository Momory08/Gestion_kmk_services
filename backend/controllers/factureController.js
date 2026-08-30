const { eq, and, desc, count } = require('drizzle-orm');
const PDFDocument = require('pdfkit');
const { db, schema } = require('../db');
const { nextSeq } = require('../db/helpers');
const { sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { factures, factureLignes, facturePaiements, services } = schema;

// Génère le numéro {PREFIXE}-{année}-{seq} de façon atomique, par centre
async function genererNumero(serviceId) {
  const service = await db.query.services.findFirst({ where: eq(services._id, serviceId) });
  const prefixe = service?.prefixe || 'KMK';
  const seq = await nextSeq(`facture:${serviceId}`);
  return `${prefixe}-${new Date().getFullYear()}-${String(seq).padStart(4, '0')}`;
}

// Calcule les totaux à partir des lignes brutes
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

exports.getFactures = async (req, res) => {
  try {
    const { statut, page = 1, limit = 20 } = req.query;
    const where = and(serviceFilter(factures, req), statut ? eq(factures.statut, statut) : undefined);

    const [{ value: total }] = await db.select({ value: count() }).from(factures).where(where);
    const data = await db.query.factures.findMany({
      where,
      with: { client: { columns: { _id: true, nom: true, telephone: true, email: true } } },
      orderBy: [desc(factures.createdAt)],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
    });

    res.json({ success: true, data, total, pages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

async function chargerFactureComplete(id) {
  return db.query.factures.findFirst({
    where: eq(factures._id, id),
    with: {
      client: true,
      service: true,
      creePar: { columns: { _id: true, nom: true } },
      lignes: { with: { prestation: true } },
      paiements: true,
    },
  });
}

exports.getFacture = async (req, res) => {
  try {
    const facture = await chargerFactureComplete(req.params.id);
    if (!sameService(facture, req)) return res.status(404).json({ success: false, message: 'Facture introuvable' });
    res.json({ success: true, data: facture });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createFacture = async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { client, lignes, remise = 0, tva = 0, notes, dateEcheance } = req.body;
    if (!client || !Array.isArray(lignes) || lignes.length === 0)
      return res.status(400).json({ success: false, message: 'Client et lignes requis' });

    const { lignesCalculees, sousTotal, total } = calculerTotaux(lignes, remise, tva);
    const numero = await genererNumero(req.serviceId);

    const facture = await db.transaction(async (tx) => {
      const [f] = await tx.insert(factures).values({
        serviceId: req.serviceId,
        numero, clientId: client, sousTotal, remise, tva, total,
        notes, dateEcheance: dateEcheance ? new Date(dateEcheance) : null,
        creeParId: req.user._id,
      }).returning();
      await tx.insert(factureLignes).values(lignesCalculees.map(l => ({ ...l, factureId: f._id })));
      return f;
    });

    const complete = await chargerFactureComplete(facture._id);
    res.status(201).json({ success: true, data: complete });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateStatut = async (req, res) => {
  try {
    const existing = await db.query.factures.findFirst({ where: eq(factures._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Facture introuvable' });
    await db.update(factures).set({ statut: req.body.statut }).where(eq(factures._id, req.params.id));
    const complete = await chargerFactureComplete(req.params.id);
    res.json({ success: true, data: complete });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.addPaiement = async (req, res) => {
  try {
    const { montant, date, modePaiement, note } = req.body;
    const facture = await db.query.factures.findFirst({
      where: eq(factures._id, req.params.id),
      with: { paiements: true },
    });
    if (!sameService(facture, req)) return res.status(404).json({ success: false, message: 'Facture introuvable' });
    if (facture.statut === 'payee') return res.status(400).json({ success: false, message: 'Facture déjà payée intégralement' });
    if (facture.statut === 'annulee') return res.status(400).json({ success: false, message: 'Impossible d\'ajouter un paiement sur une facture annulée' });

    const resteAPayer = facture.total - facture.montantPaye;
    if (Number(montant) > resteAPayer + 0.01) {
      return res.status(400).json({ success: false, message: `Le montant dépasse le reste à payer (${resteAPayer.toLocaleString('fr-FR')})` });
    }

    const nouveauMontantPaye = facture.montantPaye + Number(montant);
    let nouveauStatut = facture.statut;
    if (nouveauMontantPaye >= facture.total) nouveauStatut = 'payee';
    else if (facture.statut === 'brouillon') nouveauStatut = 'envoyee';

    await db.transaction(async (tx) => {
      await tx.insert(facturePaiements).values({
        factureId: facture._id,
        montant: Number(montant),
        date: date ? new Date(date) : new Date(),
        modePaiement: modePaiement || 'especes',
        note,
      });
      await tx.update(factures)
        .set({ montantPaye: nouveauMontantPaye, statut: nouveauStatut })
        .where(eq(factures._id, facture._id));
    });

    const complete = await chargerFactureComplete(facture._id);
    res.json({ success: true, data: complete });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deletePaiement = async (req, res) => {
  try {
    const facture = await db.query.factures.findFirst({
      where: eq(factures._id, req.params.id),
      with: { paiements: true },
    });
    if (!sameService(facture, req)) return res.status(404).json({ success: false, message: 'Facture introuvable' });

    const paiement = facture.paiements.find(p => p._id === req.params.paiementId);
    if (!paiement) return res.status(404).json({ success: false, message: 'Paiement introuvable' });

    const nouveauMontantPaye = facture.paiements
      .filter(p => p._id !== paiement._id)
      .reduce((s, p) => s + p.montant, 0);
    let nouveauStatut = facture.statut;
    if (facture.statut === 'payee' && nouveauMontantPaye < facture.total) nouveauStatut = 'envoyee';

    await db.transaction(async (tx) => {
      await tx.delete(facturePaiements).where(eq(facturePaiements._id, paiement._id));
      await tx.update(factures)
        .set({ montantPaye: nouveauMontantPaye, statut: nouveauStatut })
        .where(eq(factures._id, facture._id));
    });

    const complete = await chargerFactureComplete(facture._id);
    res.json({ success: true, data: complete });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteFacture = async (req, res) => {
  try {
    const facture = await db.query.factures.findFirst({ where: eq(factures._id, req.params.id) });
    if (!sameService(facture, req)) return res.status(404).json({ success: false, message: 'Facture introuvable' });
    if (facture.statut === 'payee')
      return res.status(400).json({ success: false, message: 'Impossible de supprimer une facture payée' });
    await db.delete(factures).where(eq(factures._id, facture._id));
    res.json({ success: true, message: 'Facture supprimée' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.generatePDF = async (req, res) => {
  try {
    const facture = await chargerFactureComplete(req.params.id);
    if (!sameService(facture, req)) return res.status(404).json({ success: false, message: 'Facture introuvable' });

    const params = await db.query.parametres.findFirst() || {};
    const svc = facture.service || {};
    const devise = params.devise || 'FCFA';
    const nomEntreprise = svc.nomEntreprise || svc.nom || params.nomEntreprise || 'KMK Prestation Services';
    const adresse = svc.adresse || params.adresse || '';
    const telephone = svc.telephone || params.telephone || '';
    const email = svc.email || params.email || '';
    const couleur = svc.couleurPrimaire || params.couleurPrimaire || '#0d6efd';
    const piedPage = svc.piedPage || params.piedPage || 'Merci pour votre confiance';

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=Facture-${facture.numero}.pdf`);
    doc.pipe(res);

    doc.fontSize(20).font('Helvetica-Bold').text(nomEntreprise, { align: 'center' });
    doc.fontSize(10).font('Helvetica').text(adresse, { align: 'center' });
    doc.text(`Tél: ${telephone}  |  Email: ${email}`, { align: 'center' });
    doc.moveDown();

    doc.fontSize(16).font('Helvetica-Bold').fillColor(couleur).text('FACTURE', { align: 'center' });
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

    doc.moveDown();
    const tableTop = doc.y;
    const cols = [50, 250, 320, 390, 460];
    const headers = ['Désignation', 'Qté', 'Prix U.', 'Total'];

    doc.font('Helvetica-Bold').fontSize(10);
    doc.rect(50, tableTop, 510, 20).fill(couleur);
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

    doc.fontSize(13).fillColor(couleur)
      .text(`TOTAL : ${facture.total.toLocaleString('fr-FR')} ${devise}`, { align: 'right' });

    if (facture.notes) {
      doc.moveDown().fillColor('#000').fontSize(10).font('Helvetica')
        .text(`Notes : ${facture.notes}`);
    }

    doc.moveDown(3).fontSize(9).fillColor('#666')
      .text(piedPage, { align: 'center' });

    doc.end();
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

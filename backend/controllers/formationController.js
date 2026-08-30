const { eq, and, or, like, asc, desc, gte, lt, count } = require('drizzle-orm');
const { db, schema } = require('../db');
const { sameService } = require('../middleware/auth');
const { serviceFilter, requireServiceChosen } = require('../utils/scope');

const { matieres, apprenants, creneaux, seances } = schema;

// Bornes [début, fin[ du jour d'une date 'YYYY-MM-DD' (heure locale serveur)
function bornesJour(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const debut = new Date(y, (m || 1) - 1, d || 1);
  const fin = new Date(debut.getTime() + 24 * 60 * 60 * 1000);
  return { debut, fin };
}
// Jour ISO : lundi=1 .. dimanche=7
const jourISO = (date) => date.getDay() || 7;

// ===================== MATIÈRES =====================

exports.getMatieres = async (req, res) => {
  try {
    const rows = await db.query.matieres.findMany({
      where: and(serviceFilter(matieres, req), eq(matieres.actif, true)),
      orderBy: [asc(matieres.nom)],
    });
    res.json({ success: true, data: rows });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.createMatiere = async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { nom, couleur } = req.body;
    if (!nom) return res.status(400).json({ success: false, message: 'Nom requis' });
    const [m] = await db.insert(matieres).values({
      serviceId: req.serviceId, nom, couleur: couleur || '#6f42c1',
    }).returning();
    res.status(201).json({ success: true, data: m });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.updateMatiere = async (req, res) => {
  try {
    const existing = await db.query.matieres.findFirst({ where: eq(matieres._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Matière introuvable' });
    const { nom, couleur } = req.body;
    const [m] = await db.update(matieres).set({ nom, couleur }).where(eq(matieres._id, req.params.id)).returning();
    res.json({ success: true, data: m });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.deleteMatiere = async (req, res) => {
  try {
    const existing = await db.query.matieres.findFirst({ where: eq(matieres._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Matière introuvable' });
    await db.update(matieres).set({ actif: false }).where(eq(matieres._id, req.params.id));
    res.json({ success: true, message: 'Matière supprimée' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ===================== APPRENANTS =====================

// Normalise le tableau d'horaires reçu du front
function normaliserHoraires(horaires) {
  if (!Array.isArray(horaires)) return [];
  return horaires
    .map(h => ({
      jour: Number(h.jour),
      heureDebut: String(h.heureDebut || '').slice(0, 5),
      heureFin: String(h.heureFin || '').slice(0, 5),
    }))
    .filter(h => h.jour >= 1 && h.jour <= 7 && /^\d{2}:\d{2}$/.test(h.heureDebut) && /^\d{2}:\d{2}$/.test(h.heureFin));
}

exports.getApprenants = async (req, res) => {
  try {
    const { matiere, statut, search, page = 1, limit = 20 } = req.query;
    const filters = [serviceFilter(apprenants, req), eq(apprenants.actif, true)];
    if (matiere) filters.push(eq(apprenants.matiereId, matiere));
    if (statut) filters.push(eq(apprenants.statut, statut));
    if (search) {
      const term = `%${search}%`;
      filters.push(or(like(apprenants.nom, term), like(apprenants.telephone, term)));
    }
    const where = and(...filters);

    const [{ value: total }] = await db.select({ value: count() }).from(apprenants).where(where);
    const data = await db.query.apprenants.findMany({
      where,
      with: { matiere: true, creneaux: true },
      orderBy: [asc(apprenants.nom)],
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
    });
    res.json({ success: true, data, total, pages: Math.ceil(total / limit) });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.getApprenant = async (req, res) => {
  try {
    const a = await db.query.apprenants.findFirst({
      where: eq(apprenants._id, req.params.id),
      with: {
        matiere: true,
        creneaux: true,
        seances: { orderBy: [desc(seances.date)], limit: 12 },
      },
    });
    if (!sameService(a, req)) return res.status(404).json({ success: false, message: 'Apprenant introuvable' });
    res.json({ success: true, data: a });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.createApprenant = async (req, res) => {
  try {
    if (!requireServiceChosen(req, res)) return;
    const { nom, telephone, email, matiereId, statut, niveau, dateInscription, dateFinPrevue, notes, horaires } = req.body;
    if (!nom) return res.status(400).json({ success: false, message: 'Nom requis' });
    const creneauxNorm = normaliserHoraires(horaires);

    const apprenant = await db.transaction(async (tx) => {
      const [a] = await tx.insert(apprenants).values({
        serviceId: req.serviceId,
        nom, telephone, email,
        matiereId: matiereId || null,
        statut: statut || 'en_cours',
        niveau: niveau || null,
        dateInscription: dateInscription ? new Date(dateInscription) : new Date(),
        dateFinPrevue: dateFinPrevue ? new Date(dateFinPrevue) : null,
        notes,
      }).returning();
      if (creneauxNorm.length) {
        await tx.insert(creneaux).values(creneauxNorm.map(c => ({ ...c, apprenantId: a._id })));
      }
      return a;
    });

    const complet = await db.query.apprenants.findFirst({
      where: eq(apprenants._id, apprenant._id),
      with: { matiere: true, creneaux: true },
    });
    res.status(201).json({ success: true, data: complet });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.updateApprenant = async (req, res) => {
  try {
    const existing = await db.query.apprenants.findFirst({ where: eq(apprenants._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Apprenant introuvable' });

    const { nom, telephone, email, matiereId, statut, niveau, dateInscription, dateFinPrevue, notes, horaires } = req.body;
    const creneauxNorm = horaires === undefined ? null : normaliserHoraires(horaires);

    await db.transaction(async (tx) => {
      await tx.update(apprenants).set({
        nom, telephone, email,
        matiereId: matiereId === undefined ? undefined : (matiereId || null),
        statut, niveau: niveau === undefined ? undefined : (niveau || null),
        dateInscription: dateInscription ? new Date(dateInscription) : undefined,
        dateFinPrevue: dateFinPrevue === undefined ? undefined : (dateFinPrevue ? new Date(dateFinPrevue) : null),
        notes,
      }).where(eq(apprenants._id, req.params.id));
      if (creneauxNorm !== null) {
        await tx.delete(creneaux).where(eq(creneaux.apprenantId, req.params.id));
        if (creneauxNorm.length) {
          await tx.insert(creneaux).values(creneauxNorm.map(c => ({ ...c, apprenantId: req.params.id })));
        }
      }
    });

    const complet = await db.query.apprenants.findFirst({
      where: eq(apprenants._id, req.params.id),
      with: { matiere: true, creneaux: true },
    });
    res.json({ success: true, data: complet });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.deleteApprenant = async (req, res) => {
  try {
    const existing = await db.query.apprenants.findFirst({ where: eq(apprenants._id, req.params.id) });
    if (!sameService(existing, req)) return res.status(404).json({ success: false, message: 'Apprenant introuvable' });
    await db.update(apprenants).set({ actif: false }).where(eq(apprenants._id, req.params.id));
    res.json({ success: true, message: 'Apprenant retiré' });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ===================== EMPLOI DU TEMPS =====================

exports.getPlanning = async (req, res) => {
  try {
    const { matiere } = req.query;
    const filters = [serviceFilter(apprenants, req), eq(apprenants.actif, true)];
    if (matiere) filters.push(eq(apprenants.matiereId, matiere));

    const rows = await db.query.apprenants.findMany({
      where: and(...filters),
      with: { matiere: true, creneaux: true },
    });

    const plat = [];
    for (const a of rows) {
      for (const c of a.creneaux) {
        plat.push({
          apprenant: { _id: a._id, nom: a.nom },
          matiere: a.matiere ? { nom: a.matiere.nom, couleur: a.matiere.couleur } : null,
          jour: c.jour,
          heureDebut: c.heureDebut,
          heureFin: c.heureFin,
        });
      }
    }
    plat.sort((x, y) => x.jour - y.jour || x.heureDebut.localeCompare(y.heureDebut));
    res.json({ success: true, data: plat });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

// ===================== PRÉSENCES =====================

exports.getFeuille = async (req, res) => {
  try {
    const dateStr = req.query.date || new Date().toISOString().slice(0, 10);
    const { debut, fin } = bornesJour(dateStr);
    const weekday = jourISO(debut);

    // apprenants actifs du centre avec matière + créneaux
    const rows = await db.query.apprenants.findMany({
      where: and(serviceFilter(apprenants, req), eq(apprenants.actif, true)),
      with: { matiere: true, creneaux: true },
    });
    // séances déjà saisies ce jour-là
    const dejaSaisies = await db.query.seances.findMany({
      where: and(serviceFilter(seances, req), gte(seances.date, debut), lt(seances.date, fin)),
    });
    const seanceParCle = new Map();
    for (const s of dejaSaisies) seanceParCle.set(`${s.apprenantId}|${s.heureDebut || ''}`, s);

    const attendus = [];
    for (const a of rows) {
      const creneauxJour = a.creneaux.filter(c => c.jour === weekday);
      for (const c of creneauxJour) {
        const cle = `${a._id}|${c.heureDebut}`;
        attendus.push({
          apprenant: { _id: a._id, nom: a.nom, telephone: a.telephone },
          matiere: a.matiere ? { nom: a.matiere.nom, couleur: a.matiere.couleur } : null,
          heureDebut: c.heureDebut,
          heureFin: c.heureFin,
          seance: seanceParCle.get(cle) || null,
          prevu: true,
        });
        seanceParCle.delete(cle);
      }
    }
    // séances hors créneau (apprenants ajoutés manuellement ce jour-là)
    const parId = new Map(rows.map(a => [a._id, a]));
    for (const s of seanceParCle.values()) {
      const a = parId.get(s.apprenantId);
      attendus.push({
        apprenant: a ? { _id: a._id, nom: a.nom, telephone: a.telephone } : { _id: s.apprenantId, nom: '(apprenant retiré)' },
        matiere: a && a.matiere ? { nom: a.matiere.nom, couleur: a.matiere.couleur } : null,
        heureDebut: s.heureDebut,
        heureFin: s.heureFin,
        seance: s,
        prevu: false,
      });
    }
    attendus.sort((x, y) => String(x.heureDebut || '').localeCompare(String(y.heureDebut || '')) || x.apprenant.nom.localeCompare(y.apprenant.nom));

    res.json({ success: true, data: { date: dateStr, jour: weekday, attendus } });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.saveFeuille = async (req, res) => {
  try {
    const { date: dateStr, lignes } = req.body;
    if (!dateStr || !Array.isArray(lignes))
      return res.status(400).json({ success: false, message: 'Date et lignes requises' });
    const { debut, fin } = bornesJour(dateStr);

    // apprenants du centre (pour vérifier l'appartenance)
    const idsCentre = new Set(
      (await db.select({ _id: apprenants._id }).from(apprenants).where(serviceFilter(apprenants, req)))
        .map(r => r._id)
    );
    const valides = lignes.filter(l => l.apprenantId && idsCentre.has(l.apprenantId));

    const existantes = await db.query.seances.findMany({
      where: and(serviceFilter(seances, req), gte(seances.date, debut), lt(seances.date, fin)),
    });
    const existeParCle = new Map(existantes.map(s => [`${s.apprenantId}|${s.heureDebut || ''}`, s]));

    await db.transaction(async (tx) => {
      for (const l of valides) {
        const heureDebut = l.heureDebut ? String(l.heureDebut).slice(0, 5) : null;
        const cle = `${l.apprenantId}|${heureDebut || ''}`;
        const statutPresence = ['present', 'absent', 'retard', 'excuse'].includes(l.statutPresence) ? l.statutPresence : null;
        const existante = existeParCle.get(cle);
        if (existante) {
          await tx.update(seances).set({
            heureFin: l.heureFin ? String(l.heureFin).slice(0, 5) : existante.heureFin,
            statutPresence, note: l.note || null,
          }).where(eq(seances._id, existante._id));
        } else {
          await tx.insert(seances).values({
            serviceId: req.serviceId,
            apprenantId: l.apprenantId,
            date: debut,
            heureDebut,
            heureFin: l.heureFin ? String(l.heureFin).slice(0, 5) : null,
            statutPresence,
            note: l.note || null,
          });
        }
      }
    });

    res.json({ success: true, message: 'Feuille de présence enregistrée' });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.getSeances = async (req, res) => {
  try {
    const { apprenantId, jours = 7 } = req.query;
    const filters = [serviceFilter(seances, req)];
    if (apprenantId) {
      const a = await db.query.apprenants.findFirst({ where: eq(apprenants._id, apprenantId) });
      if (!sameService(a, req)) return res.status(404).json({ success: false, message: 'Apprenant introuvable' });
      filters.push(eq(seances.apprenantId, apprenantId));
    } else {
      const depuis = new Date(Date.now() - Number(jours) * 24 * 60 * 60 * 1000);
      filters.push(gte(seances.date, depuis));
    }
    const rows = await db.query.seances.findMany({
      where: and(...filters),
      with: { apprenant: { columns: { _id: true, nom: true } } },
      orderBy: [desc(seances.date), asc(seances.heureDebut)],
      limit: 200,
    });
    res.json({ success: true, data: rows });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

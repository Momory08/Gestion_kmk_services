const Client = require('../models/Client');
const Facture = require('../models/Facture');
const Recette = require('../models/Recette');
const Depense = require('../models/Depense');

exports.getDashboard = async (req, res) => {
  try {
    const now = new Date();
    const debutJour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const finJour = new Date(debutJour.getTime() + 24 * 60 * 60 * 1000);
    const debutMois = new Date(now.getFullYear(), now.getMonth(), 1);
    const finMois = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const [
      totalClients,
      totalFactures,
      facturesImpayees,
      recettesJour,
      recettesMois,
      depensesJour,
      depensesMois,
      statsParMois,
    ] = await Promise.all([
      Client.countDocuments({ actif: true }),
      Facture.countDocuments({ statut: 'payee' }),
      Facture.countDocuments({ statut: 'envoyee' }),
      Recette.aggregate([{ $match: { date: { $gte: debutJour, $lt: finJour } } }, { $group: { _id: null, total: { $sum: '$montant' } } }]),
      Recette.aggregate([{ $match: { date: { $gte: debutMois, $lte: finMois } } }, { $group: { _id: null, total: { $sum: '$montant' } } }]),
      Depense.aggregate([{ $match: { date: { $gte: debutJour, $lt: finJour } } }, { $group: { _id: null, total: { $sum: '$montant' } } }]),
      Depense.aggregate([{ $match: { date: { $gte: debutMois, $lte: finMois } } }, { $group: { _id: null, total: { $sum: '$montant' } } }]),
      Recette.aggregate([
        {
          $group: {
            _id: { mois: { $month: '$date' }, annee: { $year: '$date' } },
            recettes: { $sum: '$montant' },
          },
        },
        { $sort: { '_id.annee': 1, '_id.mois': 1 } },
        { $limit: 12 },
      ]),
    ]);

    const rJ = recettesJour[0]?.total || 0;
    const rM = recettesMois[0]?.total || 0;
    const dJ = depensesJour[0]?.total || 0;
    const dM = depensesMois[0]?.total || 0;

    res.json({
      success: true,
      data: {
        totalClients,
        totalFactures,
        facturesImpayees,
        recettesJour: rJ,
        recettesMois: rM,
        depensesJour: dJ,
        depensesMois: dM,
        beneficeJour: rJ - dJ,
        beneficeMois: rM - dM,
        statsParMois,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

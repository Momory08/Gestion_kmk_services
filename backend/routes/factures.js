const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/factureController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.route('/').get(ctrl.getFactures).post(ctrl.createFacture);
router.route('/:id').get(ctrl.getFacture).delete(ctrl.deleteFacture);
router.put('/:id/statut', ctrl.updateStatut);
router.get('/:id/pdf', ctrl.generatePDF);
router.post('/:id/paiements', ctrl.addPaiement);
router.delete('/:id/paiements/:paiementId', ctrl.deletePaiement);

module.exports = router;

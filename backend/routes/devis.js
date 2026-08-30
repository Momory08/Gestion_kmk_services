const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/devisController');
const { protect, resolveService, requireModule } = require('../middleware/auth');

router.use(protect, resolveService, requireModule('devis'));
router.route('/').get(ctrl.getDevis).post(ctrl.createDevis);
router.route('/:id').get(ctrl.getDevisById).delete(ctrl.deleteDevis);
router.put('/:id/statut', ctrl.updateStatut);
router.post('/:id/convertir', ctrl.convertToFacture);
router.get('/:id/pdf', ctrl.generatePDF);

module.exports = router;

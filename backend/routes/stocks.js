const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/stockController');
const { protect, adminOnly, resolveService, requireModule } = require('../middleware/auth');

router.use(protect, resolveService, requireModule('stocks'));
router.route('/').get(ctrl.getStocks).post(adminOnly, ctrl.createStock);
router.route('/:id').put(adminOnly, ctrl.updateStock).delete(adminOnly, ctrl.deleteStock);
router.post('/:id/mouvement', ctrl.mouvement);
router.get('/:id/mouvements', ctrl.getMouvements);

module.exports = router;

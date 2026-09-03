const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/clientController');
const { protect, resolveService, requireModule } = require('../middleware/auth');

router.use(protect, resolveService, requireModule('clients'));
router.route('/').get(ctrl.getClients).post(ctrl.createClient);
router.route('/:id').get(ctrl.getClient).put(ctrl.updateClient).delete(ctrl.deleteClient);

module.exports = router;

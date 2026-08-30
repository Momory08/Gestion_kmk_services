const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/rapportController');
const { protect, resolveService } = require('../middleware/auth');

router.use(protect, resolveService);
router.get('/', ctrl.getRapport);
router.get('/pdf', ctrl.exportPDF);
router.get('/excel', ctrl.exportExcel);

module.exports = router;

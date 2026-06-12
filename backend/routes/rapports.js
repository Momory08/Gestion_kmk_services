const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/rapportController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/', ctrl.getRapport);
router.get('/pdf', ctrl.exportPDF);
router.get('/excel', ctrl.exportExcel);

module.exports = router;

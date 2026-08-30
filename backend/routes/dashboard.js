const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/dashboardController');
const { protect, resolveService } = require('../middleware/auth');

router.get('/', protect, resolveService, ctrl.getDashboard);

module.exports = router;

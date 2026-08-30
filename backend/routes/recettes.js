const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/recetteController');
const { protect, resolveService } = require('../middleware/auth');

router.use(protect, resolveService);
router.route('/').get(ctrl.getRecettes).post(ctrl.createRecette);
router.delete('/:id', ctrl.deleteRecette);

module.exports = router;

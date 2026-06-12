const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/recetteController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.route('/').get(ctrl.getRecettes).post(ctrl.createRecette);
router.delete('/:id', ctrl.deleteRecette);

module.exports = router;

const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/depenseController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.route('/').get(ctrl.getDepenses).post(ctrl.createDepense);
router.route('/:id').put(ctrl.updateDepense).delete(ctrl.deleteDepense);

module.exports = router;

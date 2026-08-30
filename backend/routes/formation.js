const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/formationController');
const { protect, resolveService, requireModule } = require('../middleware/auth');

// Module « apprenants » = débloque apprenants + emploi du temps + présences
router.use(protect, resolveService, requireModule('apprenants'));

router.route('/matieres').get(ctrl.getMatieres).post(ctrl.createMatiere);
router.route('/matieres/:id').put(ctrl.updateMatiere).delete(ctrl.deleteMatiere);

router.route('/apprenants').get(ctrl.getApprenants).post(ctrl.createApprenant);
router.route('/apprenants/:id').get(ctrl.getApprenant).put(ctrl.updateApprenant).delete(ctrl.deleteApprenant);

router.get('/planning', ctrl.getPlanning);
router.route('/feuille').get(ctrl.getFeuille).post(ctrl.saveFeuille);
router.get('/seances', ctrl.getSeances);

module.exports = router;

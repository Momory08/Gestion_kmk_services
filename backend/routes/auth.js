const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/authController');
const { protect, adminOnly } = require('../middleware/auth');

router.post('/register', protect, adminOnly, ctrl.register);
router.post('/login', ctrl.login);
router.post('/logout', protect, ctrl.logout);
router.get('/me', protect, ctrl.getMe);
router.put('/updatepassword', protect, ctrl.updatePassword);
router.post('/forgotpassword', ctrl.forgotPassword);
router.put('/resetpassword/:token', ctrl.resetPassword);

module.exports = router;

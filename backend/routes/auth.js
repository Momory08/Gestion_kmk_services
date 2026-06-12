const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/authController');
const { protect } = require('../middleware/auth');

router.post('/register', ctrl.register);
router.post('/login', ctrl.login);
router.get('/me', protect, ctrl.getMe);
router.put('/updatepassword', protect, ctrl.updatePassword);
router.post('/forgotpassword', ctrl.forgotPassword);
router.put('/resetpassword/:token', ctrl.resetPassword);

module.exports = router;

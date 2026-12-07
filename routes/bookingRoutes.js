const express = require('express');
const router = express.Router();
const {
  createBooking,
  uploadPaymentProof,
  getMyBookings,
  getAllBookings,
  verifyBooking,
  handoverVehicle,
  returnVehicle,
} = require('../controllers/bookingController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');
const upload = require('../middleware/upload');

// Customer Routes
router.post(
  '/',
  verifyToken,
  authorizeRoles('customer'),
  upload.fields([
    { name: 'ktp_sim', maxCount: 1 },
    { name: 'payment_proof', maxCount: 1 },
  ]),
  createBooking
);
router.put('/:id/payment-proof', verifyToken, authorizeRoles('customer'), upload.single('payment_proof'), uploadPaymentProof);
router.get('/my', verifyToken, authorizeRoles('customer'), getMyBookings);

// Admin Routes
router.get('/', verifyToken, authorizeRoles('admin'), getAllBookings);
router.put('/:id/verify', verifyToken, authorizeRoles('admin'), verifyBooking);
router.put('/:id/handover', verifyToken, authorizeRoles('admin'), handoverVehicle);
router.put('/:id/return', verifyToken, authorizeRoles('admin'), returnVehicle);

module.exports = router;
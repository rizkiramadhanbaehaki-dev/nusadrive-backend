const express = require('express');
const router = express.Router();
const {
  getAllVehicles,
  getVehicleById,
  createVehicle,
  updateVehicle,
  deleteVehicle,
} = require('../controllers/vehicleController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');
const upload = require('../middleware/upload');

// Semua user yang login (Customer, Mitra, Admin) bisa lihat daftar & detail
router.get('/', verifyToken, getAllVehicles);
router.get('/:id', verifyToken, getVehicleById);

// Khusus Admin untuk CRUD kendaraan
router.post('/', verifyToken, authorizeRoles('admin'), upload.single('image'), createVehicle);
router.put('/:id', verifyToken, authorizeRoles('admin'), upload.single('image'), updateVehicle);
router.delete('/:id', verifyToken, authorizeRoles('admin'), deleteVehicle);

module.exports = router;
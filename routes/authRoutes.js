const express = require('express');
const router = express.Router();
const {
  register,
  login,
  getProfile,
  getMitraList,
  getAllUsers,
} = require('../controllers/authController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/me', verifyToken, getProfile);
router.get('/mitras', verifyToken, authorizeRoles('admin'), getMitraList);
router.get('/users', verifyToken, authorizeRoles('admin'), getAllUsers);

module.exports = router;
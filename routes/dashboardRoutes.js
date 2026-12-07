const express = require('express');
const router = express.Router();
const { getAdminDashboard, getMitraDashboard } = require('../controllers/dashboardController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');

router.get('/admin', verifyToken, authorizeRoles('admin'), getAdminDashboard);
router.get('/mitra', verifyToken, authorizeRoles('mitra'), getMitraDashboard);

module.exports = router;
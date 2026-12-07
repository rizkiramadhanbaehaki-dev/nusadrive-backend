const express = require('express');
const router = express.Router();
const { getAllServiceRecords, createServiceRecord } = require('../controllers/serviceController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');

router.get('/', verifyToken, authorizeRoles('admin'), getAllServiceRecords);
router.post('/', verifyToken, authorizeRoles('admin'), createServiceRecord);

module.exports = router;
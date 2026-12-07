const express = require('express');
const router = express.Router();
const { createIncident, getAllIncidents, updateIncidentStatus } = require('../controllers/incidentController');
const { verifyToken, authorizeRoles } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.post('/', verifyToken, authorizeRoles('customer'), upload.single('photo'), createIncident);
router.get('/', verifyToken, authorizeRoles('admin'), getAllIncidents);
router.put('/:id/status', verifyToken, authorizeRoles('admin'), updateIncidentStatus);

module.exports = router;
const express = require('express');
const router = express.Router();
const {
  getActiveServices,
  getAllServicesAdmin,
  updateServiceRate,
  toggleServiceStatus
} = require('../controllers/serviceRateController');

router.get('/', getActiveServices);
router.get('/all', getAllServicesAdmin);
router.put('/:id', updateServiceRate);
router.patch('/:id/toggle', toggleServiceStatus);

module.exports = router;

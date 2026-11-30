const express = require('express');
const router = express.Router();
const ServiceCategory = require('../models/ServiceCategory');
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

// One-time browser seed trigger for Render Free Tier
router.get('/seed-init', async (req, res) => {
  try {
    const initialServices = [
      { nameEn: 'Distemper Paint', nameBn: 'Distemper Paint', slotSqftPerDay: 800, defaultCoats: 2, labourRatePerSqft: 8, withMaterialRatePerSqft: 14, availableBrands: ['Berger', 'Asian Paints', 'Rainbow'] },
      { nameEn: 'Plastic / Emulsion Paint', nameBn: 'Plastic / Emulsion Paint', slotSqftPerDay: 550, defaultCoats: 2, labourRatePerSqft: 10, withMaterialRatePerSqft: 18, availableBrands: ['Berger Robbialac', 'Asian Royale', 'Roxy'] },
      { nameEn: 'Luxury Silk / Royal Finish', nameBn: 'Luxury Silk / Royal Finish', slotSqftPerDay: 450, defaultCoats: 2, labourRatePerSqft: 12, withMaterialRatePerSqft: 24, availableBrands: ['Berger Luxury Silk', 'Asian Royale Luxury'] },
      { nameEn: 'Weathercoat Exterior', nameBn: 'Weathercoat Exterior', slotSqftPerDay: 500, defaultCoats: 2, labourRatePerSqft: 11, withMaterialRatePerSqft: 22, availableBrands: ['Berger WeatherCoat', 'Asian Apex'] },
      { nameEn: 'Enamel Wood & Grill Paint', nameBn: 'Enamel Wood & Grill Paint', slotSqftPerDay: 350, defaultCoats: 2, labourRatePerSqft: 14, withMaterialRatePerSqft: 26, availableBrands: ['Berger Jhilik', 'Asian Apcolite'] },
      { nameEn: 'Damp & Nona Repair', nameBn: 'Damp & Nona Repair', slotSqftPerDay: 300, defaultCoats: 2, labourRatePerSqft: 15, withMaterialRatePerSqft: 28, availableBrands: ['Berger DampGuard', 'Dr. Fixit'] },
      { nameEn: 'Illusion & Texture Design', nameBn: 'Illusion & Texture Design', slotSqftPerDay: 350, defaultCoats: 2, labourRatePerSqft: 18, withMaterialRatePerSqft: 35, availableBrands: ['Berger Illusions', 'Asian Royale Play'] },
      { nameEn: 'Heat-Reducing Roof Paint', nameBn: 'Heat-Reducing Roof Paint', slotSqftPerDay: 600, defaultCoats: 2, labourRatePerSqft: 12, withMaterialRatePerSqft: 25, availableBrands: ['Berger WeatherCoat Kool', 'Asian SmartCare'] }
    ];

    for (const service of initialServices) {
      await ServiceCategory.findOneAndUpdate(
        { nameEn: service.nameEn },
        { $setOnInsert: service },
        { upsert: true, new: true }
      );
    }

    return res.status(200).json({ success: true, message: 'All 8 painting categories seeded successfully!' });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;

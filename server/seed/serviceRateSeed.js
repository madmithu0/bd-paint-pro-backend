const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const ServiceCategory = require('../models/ServiceCategory');

const initialServices = [
  {
    nameEn: 'Distemper Paint',
    nameBn: 'Distemper Paint',
    slotSqftPerDay: 800,
    defaultCoats: 2,
    labourRatePerSqft: 8,
    withMaterialRatePerSqft: 14,
    availableBrands: ['Berger', 'Asian Paints', 'Rainbow']
  },
  {
    nameEn: 'Plastic / Emulsion Paint',
    nameBn: 'Plastic / Emulsion Paint',
    slotSqftPerDay: 550,
    defaultCoats: 2,
    labourRatePerSqft: 10,
    withMaterialRatePerSqft: 18,
    availableBrands: ['Berger Robbialac', 'Asian Royale', 'Roxy']
  },
  {
    nameEn: 'Luxury Silk / Royal Finish',
    nameBn: 'Luxury Silk / Royal Finish',
    slotSqftPerDay: 450,
    defaultCoats: 2,
    labourRatePerSqft: 12,
    withMaterialRatePerSqft: 24,
    availableBrands: ['Berger Luxury Silk', 'Asian Royale Luxury']
  },
  {
    nameEn: 'Weathercoat Exterior',
    nameBn: 'Weathercoat Exterior',
    slotSqftPerDay: 500,
    defaultCoats: 2,
    labourRatePerSqft: 11,
    withMaterialRatePerSqft: 22,
    availableBrands: ['Berger WeatherCoat', 'Asian Apex']
  },
  {
    nameEn: 'Enamel Wood & Grill Paint',
    nameBn: 'Enamel Wood & Grill Paint',
    slotSqftPerDay: 350,
    defaultCoats: 2,
    labourRatePerSqft: 14,
    withMaterialRatePerSqft: 26,
    availableBrands: ['Berger Jhilik', 'Asian Apcolite']
  },
  {
    nameEn: 'Damp & Nona Repair',
    nameBn: 'Damp & Nona Repair',
    slotSqftPerDay: 300,
    defaultCoats: 2,
    labourRatePerSqft: 15,
    withMaterialRatePerSqft: 28,
    availableBrands: ['Berger DampGuard', 'Dr. Fixit']
  },
  {
    nameEn: 'Illusion & Texture Design',
    nameBn: 'Illusion & Texture Design',
    slotSqftPerDay: 350,
    defaultCoats: 2,
    labourRatePerSqft: 18,
    withMaterialRatePerSqft: 35,
    availableBrands: ['Berger Illusions', 'Asian Royale Play']
  },
  {
    nameEn: 'Heat-Reducing Roof Paint',
    nameBn: 'Heat-Reducing Roof Paint',
    slotSqftPerDay: 600,
    defaultCoats: 2,
    labourRatePerSqft: 12,
    withMaterialRatePerSqft: 25,
    availableBrands: ['Berger WeatherCoat Kool', 'Asian SmartCare Damp Proof']
  }
];

const seedDatabase = async () => {
  const mongoUri = process.env.MONGO_URI || process.env.DATABASE_URI;
  if (!mongoUri) {
    console.error('Error: MONGO_URI is not defined in server/.env');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB.');

    for (const service of initialServices) {
      await ServiceCategory.findOneAndUpdate(
        { nameEn: service.nameEn },
        { $setOnInsert: service },
        { upsert: true, new: true }
      );
    }

    console.log('Service categories seeded safely without overwriting existing custom rates.');
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('Database seeding failed:', error.message);
    process.exit(1);
  }
};

seedDatabase();

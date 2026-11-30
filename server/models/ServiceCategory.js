const mongoose = require('mongoose');

const serviceCategorySchema = new mongoose.Schema({
  nameEn: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  nameBn: {
    type: String,
    required: true,
    trim: true
  },
  slotSqftPerDay: {
    type: Number,
    required: true,
    min: 50,
    default: 450
  },
  defaultCoats: {
    type: Number,
    default: 2,
    min: 1,
    max: 5
  },
  perCoatRateMultiplier: {
    type: Number,
    default: 0.25,
    min: 0
  },
  labourRatePerSqft: {
    type: Number,
    required: true,
    min: 1
  },
  withMaterialRatePerSqft: {
    type: Number,
    required: true,
    min: 1
  },
  availableBrands: [{
    type: String,
    trim: true
  }],
  specialtyArea: {
    type: String,
    default: 'Interior & Exterior'
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isLabourOnlyEnabled: {
    type: Boolean,
    default: true
  },
  isWithMaterialEnabled: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

module.exports = mongoose.model('ServiceCategory', serviceCategorySchema);

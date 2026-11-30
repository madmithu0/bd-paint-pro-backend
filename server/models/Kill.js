const mongoose = require('mongoose');

const killSchema = new mongoose.Schema({
  killType: {
    type: String,
    enum: ['FEATURE', 'USER', 'VERSION', 'GOVT', 'HOTLINE', 'MISTRI_SIGNUP'],
    required: true,
    default: 'FEATURE'
  },
  newMistriSignupEnabled: {
    type: Boolean,
    default: true
  },
  maxMistriPerUpazila: {
    type: Number,
    default: 0,
    min: 0
  },
  hotlineConfig: {
    number: {
      type: String,
      trim: true,
      default: '+8801885165203'
    },
    isLive: {
      type: Boolean,
      default: true
    }
  },
  features: {
    siteVisit: { type: Boolean, default: true },
    midJobAddOn: { type: Boolean, default: true },
    directStore: { type: Boolean, default: true },
    chat: { type: Boolean, default: true },
    aiMeasure: { type: Boolean, default: true },
    paymentGateway: { type: Boolean, default: true },
    agentLeadLock: { type: Boolean, default: true }
  },
  govtFeatureFlags: {
    autoVatEnabled: { type: Boolean, default: false },
    nbrBinMandateEnabled: { type: Boolean, default: false },
    govtAuditEnabled: { type: Boolean, default: false }
  },
  auditHistory: [{
    action: { type: String, required: true },
    updatedBy: { type: String, default: 'SuperAdmin' },
    ipAddress: { type: String },
    timestamp: { type: Date, default: Date.now }
  }]
}, { timestamps: true });

module.exports = mongoose.model('Kill', killSchema);

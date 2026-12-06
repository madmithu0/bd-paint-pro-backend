const mongoose = require('mongoose');

const gallerySchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    serviceCategory: { type: String, required: true, trim: true },
    beforeImageUrl: { type: String, required: true },
    afterImageUrl: { type: String, required: true },
    sqft: { type: Number, default: 0 },
    mistriId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isApproved: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    discountType: { type: String, enum: ['PERCENT', 'FLAT'], required: true },
    discountValue: { type: Number, required: true, min: 1 },
    maxDiscountAmount: { type: Number, default: 0 },
    minOrderAmount: { type: Number, default: 0 },
    validFrom: { type: Date, default: Date.now },
    validUntil: { type: Date, required: true },
    usageLimit: { type: Number, default: 100 },
    usedCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const trainingModuleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    videoUrl: { type: String, required: true, trim: true },
    durationMinutes: { type: Number, default: 5 },
    category: { type: String, default: 'General' },
    bonusQualityScore: { type: Number, default: 0.2 },
    completedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const familyVoteSchema = new mongoose.Schema(
  {
    jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    shareToken: { type: String, required: true, unique: true, index: true },
    selectedColorHex: { type: String, default: '#FFFFFF' },
    selectedColorName: { type: String, default: 'Classic White' },
    previewImageUrl: { type: String, default: '' },
    votes: [
      {
        voterName: { type: String, required: true, trim: true },
        relation: { type: String, default: 'Family' },
        approved: { type: Boolean, required: true },
        comment: { type: String, trim: true, default: '' },
        votedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

const Gallery = mongoose.models.Gallery || mongoose.model('Gallery', gallerySchema);
const Coupon = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema);
const TrainingModule =
  mongoose.models.TrainingModule || mongoose.model('TrainingModule', trainingModuleSchema);
const FamilyVote = mongoose.models.FamilyVote || mongoose.model('FamilyVote', familyVoteSchema);

module.exports = {
  Gallery,
  Coupon,
  TrainingModule,
  FamilyVote,
};

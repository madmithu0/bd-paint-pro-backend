const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const walletAccountSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ['bKash', 'Nagad', 'Rocket', 'Bank'],
      required: true,
    },
    accountNumber: {
      type: String,
      required: true,
      trim: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      unique: true,
      trim: true,
      minlength: [3, 'Name must be at least 3 characters'],
      maxlength: [50, 'Name cannot exceed 50 characters'],
    },
    phone: {
      type: String,
      trim: true,
      sparse: true,
      unique: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
    profilePhoto: {
      type: String,
      default: '',
    },
    avatarPublicId: {
      type: String,
      default: '',
    },
    role: {
      type: String,
      enum: ['Customer', 'Mistri', 'Agent', 'Merchant', 'Admin', 'SuperAdmin'],
      default: 'Customer',
      required: true,
    },
    district: {
      type: String,
      trim: true,
      default: '',
    },
    upazila: {
      type: String,
      trim: true,
      default: '',
    },
    walletAccounts: {
      type: [walletAccountSchema],
      default: [],
    },
    termsAcceptedVersion: {
      type: String,
      required: [true, 'Terms acceptance is required'],
    },
    merchantCommissionAgreed: {
      type: Boolean,
      default: false,
    },
    accountStatus: {
      type: String,
      enum: ['Active', 'Suspended', 'Pending', 'Locked'],
      default: 'Active',
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    skills: {
      type: [String],
      default: [],
    },
    averageRating: {
      type: Number,
      default: 5.0,
      min: 0,
      max: 5,
    },
    totalReviews: {
      type: Number,
      default: 0,
    },
    referredByAgent: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    introVideoUrl: {
      type: String,
      default: '',
    },
    isVideoProfileApproved: {
      type: Boolean,
      default: false,
    },
    isCertifiedMistri: {
      type: Boolean,
      default: false,
    },
    isExpatUser: {
      type: Boolean,
      default: false,
    },
    expatCountry: {
      type: String,
      trim: true,
      default: '',
    },
    loyaltyPoints: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ name: 1 }, { collation: { locale: 'en', strength: 2 } });
userSchema.index({ role: 1, district: 1, upazila: 1, accountStatus: 1 });

userSchema.virtual('isLocked').get(function () {
  return Boolean(this.lockUntil && this.lockUntil > Date.now());
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

userSchema.methods.changedPasswordAfter = function (jwtTimestamp) {
  if (this.passwordChangedAt) {
    const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
    return jwtTimestamp < changedTimestamp;
  }
  return false;
};

userSchema.methods.hasVerifiedWallet = function () {
  return this.walletAccounts && this.walletAccounts.some((w) => w.isVerified === true);
};

const User = mongoose.model('User', userSchema);

module.exports = User;

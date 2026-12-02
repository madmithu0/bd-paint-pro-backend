const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const User = require('../../models/User');
const OTP = require('../../models/OTP');
const SuperAdminSecurity = require('../../models/SuperAdminSecurity');

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS, 10) || 12;
const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME_MS = 15 * 60 * 1000;

const validatePasswordStrength = (password) => {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long' };
  }
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  if (!hasUpperCase || !hasLowerCase || !hasNumber) {
    return {
      valid: false,
      message: 'Password must contain uppercase, lowercase, and at least one number',
    };
  }
  return { valid: true };
};

const hashPassword = async (plainPassword) => {
  const salt = await bcrypt.genSalt(SALT_ROUNDS);
  return bcrypt.hash(plainPassword, salt);
};

const verifyPassword = async (plainPassword, hashedPassword) => {
  return bcrypt.compare(plainPassword, hashedPassword);
};

const handleFailedLogin = async (user) => {
  if (user.lockUntil && user.lockUntil < Date.now()) {
    user.failedLoginAttempts = 1;
    user.lockUntil = null;
    await user.save();
    return { isLocked: false, remainingAttempts: MAX_LOGIN_ATTEMPTS - 1 };
  }

  user.failedLoginAttempts += 1;
  if (user.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
    user.lockUntil = new Date(Date.now() + LOCK_TIME_MS);
    await user.save();
    return { isLocked: true, lockUntil: user.lockUntil };
  }

  await user.save();
  return {
    isLocked: false,
    remainingAttempts: MAX_LOGIN_ATTEMPTS - user.failedLoginAttempts,
  };
};

const resetLoginAttempts = async (user) => {
  if (user.failedLoginAttempts > 0 || user.lockUntil) {
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
  }
};
const generateOtpCode = () => {
  return crypto.randomInt(100000, 999999).toString();
};

const createResetOtp = async (userId, targetContact, purpose = 'PASSWORD_RESET') => {
  const code = generateOtpCode();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await OTP.deleteMany({ userId, purpose });
  await OTP.create({
    userId,
    contact: targetContact,
    code,
    purpose,
    expiresAt,
  });

  return code;
};

const verifyOtpCode = async (userId, code, purpose = 'PASSWORD_RESET') => {
  const otpRecord = await OTP.findOne({
    userId,
    code: String(code).trim(),
    purpose,
    expiresAt: { $gt: new Date() },
  });

  if (!otpRecord) {
    return false;
  }

  await OTP.deleteOne({ _id: otpRecord._id });
  return true;
};

const verifySuperAdmin2FA = async (superAdminId, phoneOtp, emailOtp) => {
  const isPhoneValid = await verifyOtpCode(superAdminId, phoneOtp, 'SUPER_ADMIN_PHONE_2FA');
  const isEmailValid = await verifyOtpCode(superAdminId, emailOtp, 'SUPER_ADMIN_EMAIL_2FA');

  if (!isPhoneValid || !isEmailValid) {
    return false;
  }

  await SuperAdminSecurity.findOneAndUpdate(
    { adminId: superAdminId },
    { last2FAVerifiedAt: new Date() }
  );

  return true;
};

module.exports = {
  validatePasswordStrength,
  hashPassword,
  verifyPassword,
  handleFailedLogin,
  resetLoginAttempts,
  generateOtpCode,
  createResetOtp,
  verifyOtpCode,
  verifySuperAdmin2FA,
};

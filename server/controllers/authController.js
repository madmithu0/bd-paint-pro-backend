const User = require('../models/User');
const Kill = require('../models/Kill');
const RoleTerms = require('../models/RoleTerms');
const AgentLead = require('../models/AgentLead');
const AuditLog = require('../models/AuditLog');
const {
  validatePasswordStrength,
  hashPassword,
  verifyPassword,
  handleFailedLogin,
  resetLoginAttempts,
  createResetOtp,
  verifyOtpCode,
} = require('../services/auth/passwordSecurityService');
const { generateTokenPair } = require('../utils/tokenUtils');
const { sendSms } = require('../utils/smsUtils');

const ALLOWED_PUBLIC_ROLES = ['Customer', 'Mistri', 'Agent', 'Merchant'];

const signup = async (req, res, next) => {
  try {
    const {
      name,
      password,
      role = 'Customer',
      district,
      upazila,
      termsAcceptedVersion,
      merchantCommissionAgreed,
      agentReferralCode,
    } = req.body;

    if (!name || !password) {
      return res.status(400).json({ success: false, message: 'Name and password are required' });
    }

    if (!ALLOWED_PUBLIC_ROLES.includes(role)) {
      return res.status(403).json({ success: false, message: 'Invalid role selected' });
    }

    const pwdCheck = validatePasswordStrength(password);
    if (!pwdCheck.valid) {
      return res.status(400).json({ success: false, message: pwdCheck.message });
    }

    const activeTerms = await RoleTerms.findOne({ role, isActive: true });
    if (activeTerms && termsAcceptedVersion !== activeTerms.version) {
      return res.status(400).json({ success: false, message: 'Must accept latest role terms' });
    }

    if (role === 'Merchant' && !merchantCommissionAgreed) {
      return res.status(400).json({
        success: false,
        message: 'Merchant commission agreement is mandatory',
      });
    }

    if (role === 'Mistri') {
      const mistriKill = await Kill.findOne({ killType: 'MISTRI_SIGNUP' });
      if (mistriKill && mistriKill.newMistriSignupEnabled === false) {
        return res.status(403).json({
          success: false,
          code: 'MISTRI_SIGNUP_PAUSED',
          message: 'New Mistri registration is currently paused',
        });
      }

      if (mistriKill && mistriKill.maxMistriPerUpazila > 0) {
        if (!district || !upazila) {
          return res.status(400).json({
            success: false,
            message: 'District and Upazila are required for Mistri registration',
          });
        }
        const upazilaRegex = new RegExp(`^${upazila.trim()}$`, 'i');
        const districtRegex = new RegExp(`^${district.trim()}$`, 'i');
        const currentCount = await User.countDocuments({
          role: 'Mistri',
          district: districtRegex,
          upazila: upazilaRegex,
          accountStatus: { $ne: 'Suspended' },
        });

        if (currentCount >= mistriKill.maxMistriPerUpazila) {
          return res.status(403).json({
            success: false,
            code: 'UPAZILA_MISTRI_QUOTA_FULL',
            message: 'Mistri quota is full for this Upazila',
          });
        }
      }
    }
    const existingUser = await User.findOne({ name: name.trim() }).collation({
      locale: 'en',
      strength: 2,
    });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'This name is already taken. Please choose another unique name',
      });
    }

    let referredByAgent = null;
    if (agentReferralCode && role === 'Customer') {
      const agent = await User.findOne({
        name: agentReferralCode.trim(),
        role: 'Agent',
        accountStatus: 'Active',
      }).collation({ locale: 'en', strength: 2 });
      if (agent) {
        referredByAgent = agent._id;
      }
    }

    const passwordHash = await hashPassword(password);

    const newUser = await User.create({
      name: name.trim(),
      passwordHash,
      role,
      district: district ? district.trim() : '',
      upazila: upazila ? upazila.trim() : '',
      termsAcceptedVersion: termsAcceptedVersion || 'v1.0',
      merchantCommissionAgreed: role === 'Merchant' ? true : false,
      referredByAgent,
    });

    if (referredByAgent) {
      await AgentLead.create({
        agentId: referredByAgent,
        customerId: newUser._id,
        lockExpiryDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      });
    }

    const tokens = generateTokenPair(newUser);

    await AuditLog.create({
      user: newUser._id,
      action: 'USER_SIGNUP',
      ip: req.ip,
      device: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(201).json({
      success: true,
      user: {
        id: newUser._id,
        name: newUser.name,
        role: newUser.role,
        hasVerifiedWallet: false,
      },
      ...tokens,
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { name, password } = req.body;

    if (!name || !password) {
      return res.status(400).json({ success: false, message: 'Name and password are required' });
    }

    const user = await User.findOne({ name: name.trim() })
      .collation({ locale: 'en', strength: 2 })
      .select('+passwordHash');

    if (!user || user.role === 'SuperAdmin') {
      return res.status(401).json({ success: false, message: 'Invalid name or password' });
    }

    if (user.accountStatus === 'Suspended') {
      return res.status(403).json({ success: false, message: 'Account is suspended' });
    }
    if (user.isLocked) {
      return res.status(423).json({
        success: false,
        message: 'Account temporarily locked due to failed attempts. Try again later',
        lockUntil: user.lockUntil,
      });
    }

    const isMatch = await verifyPassword(password, user.passwordHash);
    if (!isMatch) {
      const lockStatus = await handleFailedLogin(user);
      return res.status(401).json({
        success: false,
        message: lockStatus.isLocked
          ? 'Too many failed attempts. Account locked for 15 minutes'
          : `Invalid name or password. ${lockStatus.remainingAttempts} attempts remaining`,
      });
    }

    await resetLoginAttempts(user);

    const tokens = generateTokenPair(user);

    await AuditLog.create({
      user: user._id,
      action: 'USER_LOGIN',
      ip: req.ip,
      device: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        role: user.role,
        district: user.district,
        upazila: user.upazila,
        walletAccounts: user.walletAccounts,
        hasVerifiedWallet: user.hasVerifiedWallet(),
      },
      ...tokens,
    });
  } catch (error) {
    next(error);
  }
};

const requestPasswordReset = async (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'Name is required' });
    }

    const user = await User.findOne({ name: name.trim() }).collation({
      locale: 'en',
      strength: 2,
    });

    if (!user || user.role === 'SuperAdmin') {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const verifiedWallet = user.walletAccounts.find((w) => w.isVerified && w.provider !== 'Bank');
    const targetPhone = verifiedWallet ? verifiedWallet.accountNumber : user.phone;

    if (!targetPhone) {
      return res.status(400).json({
        success: false,
        message: 'No verified wallet phone number linked. Contact Admin to reset password',
      });
    }

    const otpCode = await createResetOtp(user._id, targetPhone, 'PASSWORD_RESET');
    await sendSms(targetPhone, `Your password reset OTP is ${otpCode}. Valid for 5 minutes.`);

    return res.status(200).json({
      success: true,
      message: 'OTP sent to your verified wallet phone number',
      maskedPhone: targetPhone.replace(/(\d{3})\d+(\d{3})/, '$1*****$2'),
    });
  } catch (error) {
    next(error);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    const { name, otp, newPassword } = req.body;
    if (!name || !otp || !newPassword) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    const pwdCheck = validatePasswordStrength(newPassword);
    if (!pwdCheck.valid) {
      return res.status(400).json({ success: false, message: pwdCheck.message });
    }

    const user = await User.findOne({ name: name.trim() }).collation({
      locale: 'en',
      strength: 2,
    });
    if (!user || user.role === 'SuperAdmin') {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isOtpValid = await verifyOtpCode(user._id, otp, 'PASSWORD_RESET');
    if (!isOtpValid) {
      return res.status(400).json({ success: false, message: 'Invalid or expired OTP' });
    }

    user.passwordHash = await hashPassword(newPassword);
    user.passwordChangedAt = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    await AuditLog.create({
      user: user._id,
      action: 'PASSWORD_RESET',
      ip: req.ip,
      device: req.headers['user-agent'] || 'Unknown',
    });

    return res.status(200).json({ success: true, message: 'Password reset successful' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  signup,
  login,
  requestPasswordReset,
  resetPassword,
};

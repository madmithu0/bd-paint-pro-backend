const express = require('express');
const router = express.Router();
const {
  signup,
  login,
  requestPasswordReset,
  resetPassword,
} = require('../controllers/authController');
const { authRateLimiter } = require('../middleware/rateLimitMiddleware');

const validateAuthPayload = (req, res, next) => {
  const { name, password } = req.body;
  if (typeof name !== 'string' || name.trim().length < 3) {
    return res.status(400).json({
      success: false,
      message: 'Valid name (minimum 3 characters) is required',
    });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({
      success: false,
      message: 'Password must be at least 8 characters',
    });
  }
  next();
};

const validateNamePayload = (req, res, next) => {
  const { name } = req.body;
  if (typeof name !== 'string' || name.trim().length < 3) {
    return res.status(400).json({
      success: false,
      message: 'Valid name is required',
    });
  }
  next();
};

router.post('/signup', authRateLimiter, validateAuthPayload, signup);
router.post('/login', authRateLimiter, validateAuthPayload, login);
router.post('/forgot-password', authRateLimiter, validateNamePayload, requestPasswordReset);
router.post('/reset-password', authRateLimiter, resetPassword);

module.exports = router;

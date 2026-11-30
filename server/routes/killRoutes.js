const express = require('express');
const router = express.Router();
const Kill = require('../models/Kill');

// GET /api/v1/kill/public-status
router.get('/public-status', async (req, res) => {
  try {
    let config = await Kill.findOne().lean();
    if (!config) {
      const created = await Kill.create({});
      config = created.toObject();
    }

    return res.status(200).json({
      success: true,
      hotlineConfig: config.hotlineConfig || { number: '+8801700000000', isLive: true },
      features: config.features,
      govtFeatureFlags: config.govtFeatureFlags,
      mistriSignupControl: {
        newMistriSignupEnabled: config.newMistriSignupEnabled,
        maxMistriPerUpazila: config.maxMistriPerUpazila
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch system status', error: error.message });
  }
});

// PATCH /api/v1/kill/hotline
router.patch('/hotline', async (req, res) => {
  try {
    const { number, isLive } = req.body;
    if (!number || typeof number !== 'string') {
      return res.status(400).json({ success: false, message: 'Valid hotline number is required' });
    }

    let config = await Kill.findOne();
    if (!config) {
      config = new Kill();
    }

    config.hotlineConfig = {
      number: number.trim(),
      isLive: typeof isLive === 'boolean' ? isLive : config.hotlineConfig.isLive
    };

    config.auditHistory.push({
      action: `Hotline updated to ${config.hotlineConfig.number} (Live: ${config.hotlineConfig.isLive})`,
      ipAddress: req.ip || req.connection?.remoteAddress || 'unknown'
    });

    await config.save();

    const io = req.app.get('io');
    if (io) {
      io.emit('system:killUpdated', {
        hotlineConfig: config.hotlineConfig,
        features: config.features
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Hotline configuration updated',
      hotlineConfig: config.hotlineConfig
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update hotline', error: error.message });
  }
});

// PATCH /api/v1/kill/mistri-signup
router.patch('/mistri-signup', async (req, res) => {
  try {
    const { newMistriSignupEnabled, maxMistriPerUpazila } = req.body;
    let config = await Kill.findOne();
    if (!config) {
      config = new Kill();
    }

    if (typeof newMistriSignupEnabled === 'boolean') {
      config.newMistriSignupEnabled = newMistriSignupEnabled;
    }
    if (typeof maxMistriPerUpazila === 'number' && maxMistriPerUpazila >= 0) {
      config.maxMistriPerUpazila = Math.floor(maxMistriPerUpazila);
    }

    config.auditHistory.push({
      action: `Mistri signup control updated: enabled=${config.newMistriSignupEnabled}, quota=${config.maxMistriPerUpazila}`,
      ipAddress: req.ip || 'unknown'
    });

    await config.save();

    const io = req.app.get('io');
    if (io) {
      io.emit('system:mistriSignupUpdated', {
        newMistriSignupEnabled: config.newMistriSignupEnabled,
        maxMistriPerUpazila: config.maxMistriPerUpazila
      });
    }

    return res.status(200).json({
      success: true,
      mistriSignupControl: {
        newMistriSignupEnabled: config.newMistriSignupEnabled,
        maxMistriPerUpazila: config.maxMistriPerUpazila
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update Mistri signup control', error: error.message });
  }
});

module.exports = router;

const express = require('express');
const router = express.Router();

const extraController = require('../controllers/extraController');
const { verifyToken: protect, requireRole } = require('../middleware/authMiddleware');
const { Gallery, Coupon, TrainingModule } = require('../models/ExtraModules');

const verifyAdmin = requireRole(['Admin', 'SuperAdmin']);

// Public Routes (No Login Required)
router.post('/one-click-booking', extraController.createOneClickBooking);
router.post('/calculate-estimate', extraController.calculateInstantEstimate);
router.get('/track/:token', extraController.getPublicJobTracking);
router.get('/gallery', extraController.getApprovedGallery);
router.get('/weather', extraController.checkScheduleWeather);
router.get('/family-vote/:shareToken', extraController.getFamilyVoteDetails);
router.post('/family-vote/:shareToken', extraController.submitFamilyVote);

// Authenticated User Routes
router.post('/gallery', protect, extraController.submitGalleryItem);
router.post('/validate-coupon', protect, extraController.validateCoupon);
router.post('/family-vote', protect, extraController.createFamilyVoteLink);
router.get('/training', protect, extraController.getTrainingModules);
router.post('/training/:moduleId/complete', protect, extraController.completeTrainingModule);

// Super Admin / Admin Management Routes
router.get('/admin/gallery/pending', protect, verifyAdmin, async (req, res, next) => {
  try {
    const items = await Gallery.find({ isApproved: false }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, items });
  } catch (error) {
    next(error);
  }
});

router.patch('/admin/gallery/:id/approve', protect, verifyAdmin, async (req, res, next) => {
  try {
    const item = await Gallery.findByIdAndUpdate(
      req.params.id,
      { isApproved: true },
      { new: true }
    );
    if (!item) {
      return res.status(404).json({ success: false, message: 'Gallery item not found' });
    }
    return res.status(200).json({ success: true, item });
  } catch (error) {
    next(error);
  }
});

router.delete('/admin/gallery/:id', protect, verifyAdmin, async (req, res, next) => {
  try {
    await Gallery.findByIdAndDelete(req.params.id);
    return res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

router.get('/admin/coupons', protect, verifyAdmin, async (req, res, next) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, coupons });
  } catch (error) {
    next(error);
  }
});

router.post('/admin/coupons', protect, verifyAdmin, async (req, res, next) => {
  try {
    const coupon = await Coupon.create(req.body);
    return res.status(201).json({ success: true, coupon });
  } catch (error) {
    next(error);
  }
});

router.patch('/admin/coupons/:id/toggle', protect, verifyAdmin, async (req, res, next) => {
  try {
    const coupon = await Coupon.findById(req.params.id);
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Coupon not found' });
    }
    coupon.isActive = !coupon.isActive;
    await coupon.save();
    return res.status(200).json({ success: true, coupon });
  } catch (error) {
    next(error);
  }
});

router.post('/admin/training', protect, verifyAdmin, async (req, res, next) => {
  try {
    const moduleDoc = await TrainingModule.create(req.body);
    return res.status(201).json({ success: true, module: moduleDoc });
  } catch (error) {
    next(error);
  }
});

router.delete('/admin/training/:id', protect, verifyAdmin, async (req, res, next) => {
  try {
    await TrainingModule.findByIdAndDelete(req.params.id);
    return res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

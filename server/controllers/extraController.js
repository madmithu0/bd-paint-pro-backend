const crypto = require('crypto');
const axios = require('axios');
const { Gallery, Coupon, TrainingModule, FamilyVote } = require('../models/ExtraModules');
const Job = require('../models/Job');
const User = require('../models/User');
const ServiceCategory = require('../models/ServiceCategory');

exports.createOneClickBooking = async (req, res, next) => {
  try {
    const { name, phone, district, upazila, serviceCategory, estimatedSqft, isExpat, expatWhatsapp } = req.body;

    if (!phone || !district) {
      return res.status(400).json({ success: false, message: 'Phone and district are required' });
    }

    const trackingToken = crypto.randomBytes(12).toString('hex');

    const leadJob = await Job.create({
      customerName: name || 'Quick Lead Customer',
      customerPhone: phone.trim(),
      district: district.trim(),
      upazila: upazila ? upazila.trim() : '',
      customJobDescription: `One-Click Lead: ${serviceCategory || 'General Painting'}`,
      totalSqft: Number(estimatedSqft) || 0,
      status: 'PENDING_CALL',
      isOneClickLead: true,
      isExpatBooking: Boolean(isExpat),
      expatWhatsapp: expatWhatsapp ? expatWhatsapp.trim() : '',
      publicTrackingToken: trackingToken,
    });

    return res.status(201).json({
      success: true,
      jobId: leadJob._id,
      trackingToken,
      trackingUrl: `/track/${trackingToken}`,
    });
  } catch (error) {
    next(error);
  }
};

exports.calculateInstantEstimate = async (req, res, next) => {
  try {
    const { serviceId, sqft, coatCount = 2, isMistriOnly = false, isUrgent = false } = req.body;

    const numericSqft = Number(sqft);
    if (!serviceId || !numericSqft || numericSqft <= 0) {
      return res.status(400).json({ success: false, message: 'Valid serviceId and sqft are required' });
    }

    const service = await ServiceCategory.findById(serviceId).lean();
    if (!service || !service.isActive) {
      return res.status(404).json({ success: false, message: 'Active service category not found' });
    }

    const baseRate = isMistriOnly ? service.labourRatePerSqft : service.withMaterialRatePerSqft;
    const defaultCoats = service.defaultCoats || 2;
    const extraCoats = Math.max(0, Number(coatCount) - defaultCoats);
    const coatMultiplier = 1 + extraCoats * (service.perCoatRateMultiplier || 0.25);

    let subtotal = Math.round(numericSqft * baseRate * coatMultiplier);
    const urgentSurcharge = isUrgent ? Math.round(subtotal * 0.15) : 0;
    const totalEstimate = subtotal + urgentSurcharge;

    const slotSqftPerDay = service.slotSqftPerDay || 500;
    const estimatedSlots = Math.ceil((numericSqft * coatMultiplier) / slotSqftPerDay);

    return res.status(200).json({
      success: true,
      serviceNameEn: service.nameEn,
      serviceNameBn: service.nameBn,
      sqft: numericSqft,
      coatCount: Number(coatCount),
      isMistriOnly: Boolean(isMistriOnly),
      subtotal,
      urgentSurcharge,
      totalEstimate,
      estimatedSlots,
    });
  } catch (error) {
    next(error);
  }
};

exports.getPublicJobTracking = async (req, res, next) => {
  try {
    const { token } = req.params;
    if (!token) {
      return res.status(400).json({ success: false, message: 'Tracking token required' });
    }

    const job = await Job.findOne({ publicTrackingToken: token })
      .select(
        'status district upazila totalSqft totalBill milestone1Paid milestoneStages selectedServices customerSelectedMistris createdAt updatedAt'
      )
      .lean();

    if (!job) {
      return res.status(404).json({ success: false, message: 'Invalid tracking link' });
    }

    const assignedMistriNames = Array.isArray(job.customerSelectedMistris)
      ? job.customerSelectedMistris.map((m) => m.mistriName)
      : [];

    return res.status(200).json({
      success: true,
      tracking: {
        status: job.status,
        district: job.district,
        upazila: job.upazila,
        totalSqft: job.totalSqft,
        totalBill: job.totalBill,
        milestone1Paid: job.milestone1Paid,
        milestoneStages: job.milestoneStages,
        services: job.selectedServices,
        assignedMistris: assignedMistriNames,
        lastUpdated: job.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.getApprovedGallery = async (req, res, next) => {
  try {
    const { district, category } = req.query;
    const filter = { isApproved: true };
    if (district) filter.district = new RegExp(`^${district.trim()}$`, 'i');
    if (category) filter.serviceCategory = new RegExp(`^${category.trim()}$`, 'i');

    const items = await Gallery.find(filter)
      .populate('mistriId', 'name profilePhoto isCertifiedMistri')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({ success: true, count: items.length, gallery: items });
  } catch (error) {
    next(error);
  }
};

exports.submitGalleryItem = async (req, res, next) => {
  try {
    const { title, district, serviceCategory, beforeImageUrl, afterImageUrl, sqft } = req.body;

    if (!title || !district || !serviceCategory || !beforeImageUrl || !afterImageUrl) {
      return res.status(400).json({ success: false, message: 'All gallery fields and image URLs are required' });
    }

    const isAutoApproved = req.user && (req.user.role === 'SuperAdmin' || req.user.role === 'Admin');

    const item = await Gallery.create({
      title,
      district,
      serviceCategory,
      beforeImageUrl,
      afterImageUrl,
      sqft: Number(sqft) || 0,
      mistriId: req.user && req.user.role === 'Mistri' ? req.user._id : null,
      isApproved: Boolean(isAutoApproved),
    });

    return res.status(201).json({ success: true, item });
  } catch (error) {
    next(error);
  }
};
exports.validateCoupon = async (req, res, next) => {
  try {
    const { code, orderAmount } = req.body;
    const numericAmount = Number(orderAmount) || 0;

    if (!code) {
      return res.status(400).json({ success: false, message: 'Coupon code is required' });
    }

    const coupon = await Coupon.findOne({ code: code.trim().toUpperCase(), isActive: true }).lean();
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Invalid or inactive coupon code' });
    }

    const now = new Date();
    if (now < new Date(coupon.validFrom) || now > new Date(coupon.validUntil)) {
      return res.status(400).json({ success: false, message: 'Coupon has expired' });
    }

    if (coupon.usedCount >= coupon.usageLimit) {
      return res.status(400).json({ success: false, message: 'Coupon usage limit reached' });
    }

    if (numericAmount < coupon.minOrderAmount) {
      return res.status(400).json({
        success: false,
        message: `Minimum order amount of ${coupon.minOrderAmount} required`,
      });
    }

    let discountAmount = 0;
    if (coupon.discountType === 'PERCENT') {
      discountAmount = Math.round((numericAmount * coupon.discountValue) / 100);
      if (coupon.maxDiscountAmount > 0 && discountAmount > coupon.maxDiscountAmount) {
        discountAmount = coupon.maxDiscountAmount;
      }
    } else {
      discountAmount = coupon.discountValue;
    }

    discountAmount = Math.min(discountAmount, numericAmount);

    return res.status(200).json({
      success: true,
      code: coupon.code,
      discountAmount,
      finalAmount: numericAmount - discountAmount,
    });
  } catch (error) {
    next(error);
  }
};

exports.checkScheduleWeather = async (req, res, next) => {
  try {
    const { district, targetDate } = req.query;
    if (!district) {
      return res.status(400).json({ success: false, message: 'District name is required' });
    }

    const apiKey = process.env.OPENWEATHER_API_KEY;
    if (!apiKey) {
      return res.status(200).json({
        success: true,
        district,
        targetDate: targetDate || new Date().toISOString().split('T')[0],
        rainRisk: false,
        condition: 'Clear',
        recommendation: 'Suitable for exterior and interior painting',
      });
    }

    const url = `https://openweathermap.org{encodeURIComponent(
      district.trim()
    )},BD&units=metric&appid=${apiKey}`;

    const response = await axios.get(url, { timeout: 5000 });
    const forecasts = response.data && response.data.list ? response.data.list : [];

    const rainEntry = forecasts.find(
      (item) =>
        item.weather &&
        item.weather.some((w) => ['Rain', 'Thunderstorm', 'Drizzle'].includes(w.main))
    );

    return res.status(200).json({
      success: true,
      district,
      rainRisk: Boolean(rainEntry),
      condition: rainEntry ? rainEntry.weather[0].main : 'Clear',
      recommendation: rainEntry
        ? 'Rain expected soon. Reschedule exterior painting or choose interior work.'
        : 'Weather is clear and ideal for exterior painting.',
    });
  } catch (error) {
    return res.status(200).json({
      success: true,
      rainRisk: false,
      condition: 'Unavailable',
      recommendation: 'Proceed with standard scheduling.',
    });
  }
};

exports.getTrainingModules = async (req, res, next) => {
  try {
    const modules = await TrainingModule.find({ isActive: true }).sort({ createdAt: 1 }).lean();
    return res.status(200).json({ success: true, count: modules.length, modules });
  } catch (error) {
    next(error);
  }
};

exports.completeTrainingModule = async (req, res, next) => {
  try {
    const { moduleId } = req.params;
    const userId = req.user._id;

    const moduleDoc = await TrainingModule.findById(moduleId);
    if (!moduleDoc || !moduleDoc.isActive) {
      return res.status(404).json({ success: false, message: 'Training module not found' });
    }

    const alreadyCompleted = moduleDoc.completedBy.some(
      (id) => id.toString() === userId.toString()
    );

    if (!alreadyCompleted) {
      moduleDoc.completedBy.push(userId);
      await moduleDoc.save();
    }

    const totalActiveCount = await TrainingModule.countDocuments({ isActive: true });
    const userCompletedCount = await TrainingModule.countDocuments({
      isActive: true,
      completedBy: userId,
    });

    const isCertified = totalActiveCount > 0 && userCompletedCount >= totalActiveCount;

    if (isCertified) {
      await User.findByIdAndUpdate(userId, { isCertifiedMistri: true });
    }

    return res.status(200).json({
      success: true,
      completedCount: userCompletedCount,
      totalModules: totalActiveCount,
      isCertifiedMistri: isCertified,
    });
  } catch (error) {
    next(error);
  }
};

exports.createFamilyVoteLink = async (req, res, next) => {
  try {
    const { jobId, selectedColorHex, selectedColorName, previewImageUrl } = req.body;
    if (!jobId) {
      return res.status(400).json({ success: false, message: 'jobId is required' });
    }

    let voteDoc = await FamilyVote.findOne({ jobId });
    if (!voteDoc) {
      const shareToken = crypto.randomBytes(10).toString('hex');
      voteDoc = await FamilyVote.create({
        jobId,
        shareToken,
        selectedColorHex: selectedColorHex || '#FFFFFF',
        selectedColorName: selectedColorName || 'Classic White',
        previewImageUrl: previewImageUrl || '',
      });
    } else {
      if (selectedColorHex) voteDoc.selectedColorHex = selectedColorHex;
      if (selectedColorName) voteDoc.selectedColorName = selectedColorName;
      if (previewImageUrl) voteDoc.previewImageUrl = previewImageUrl;
      await voteDoc.save();
    }

    return res.status(200).json({
      success: true,
      shareToken: voteDoc.shareToken,
      shareUrl: `/family-vote/${voteDoc.shareToken}`,
      voteDoc,
    });
  } catch (error) {
    next(error);
  }
};

exports.getFamilyVoteDetails = async (req, res, next) => {
  try {
    const { shareToken } = req.params;
    const voteDoc = await FamilyVote.findOne({ shareToken })
      .populate('jobId', 'district totalSqft totalBill selectedServices')
      .lean();

    if (!voteDoc) {
      return res.status(404).json({ success: false, message: 'Family vote link not found' });
    }

    const approveCount = voteDoc.votes.filter((v) => v.approved).length;
    const rejectCount = voteDoc.votes.filter((v) => !v.approved).length;

    return res.status(200).json({
      success: true,
      voteDoc,
      summary: {
        approveCount,
        rejectCount,
        totalVotes: voteDoc.votes.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

exports.submitFamilyVote = async (req, res, next) => {
  try {
    const { shareToken } = req.params;
    const { voterName, relation, approved, comment } = req.body;

    if (!voterName || typeof approved !== 'boolean') {
      return res.status(400).json({ success: false, message: 'voterName and approved boolean are required' });
    }

    const voteDoc = await FamilyVote.findOne({ shareToken });
    if (!voteDoc) {
      return res.status(404).json({ success: false, message: 'Family vote link not found' });
    }

    voteDoc.votes.push({
      voterName: voterName.trim(),
      relation: relation ? relation.trim() : 'Family',
      approved,
      comment: comment ? comment.trim() : '',
    });

    await voteDoc.save();

    return res.status(201).json({ success: true, totalVotes: voteDoc.votes.length });
  } catch (error) {
    next(error);
  }
};

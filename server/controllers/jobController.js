const crypto = require('crypto');
const Job = require('../models/Job');
const User = require('../models/User');
const Kill = require('../models/Kill');
const AgentLead = require('../models/AgentLead');
const ServiceCategory = require('../models/ServiceCategory');
const { Coupon } = require('../models/ExtraModules');
const { calculateJobPriceAndDays } = require('../utils/priceUtils');
const { extractSlotIntent } = require('../utils/aiMeasureUtils');
const { maskMistriContactIfUnpaid } = require('../middleware/advancePaymentGate');

const createJob = async (req, res, next) => {
  try {
    const {
      selectedServices = [],
      inputMedia = [],
      customerSelectedMistris = [],
      customJobDescription = '',
      sqft,
      materialSource = 'Platform',
      isMistriOnly = false,
      isSiteVisitRequested = false,
      wallProblem = ['None'],
      wallDamageLevel = 'Low',
      wallPhotos = [],
      agentId = null,
      mistriCount,
      district = '',
      upazila = '',
      isUrgent = false,
      isExpatBooking = false,
      expatWhatsapp = '',
      couponCode = '',
      redeemPoints = 0,
      weatherChecked = false,
    } = req.body;

    let resolvedServices = [];
    let numericSqft = Number(sqft) || 0;
    let totalBill = 0;
    let totalMaterialCost = 0;
    let totalLabourCost = 0;
    let totalSlots = 0;
    let allMistriOnly = Boolean(isMistriOnly) || materialSource === 'CustomerOwn';

    if ((!Array.isArray(selectedServices) || selectedServices.length === 0) && numericSqft <= 0) {
      const voiceOrText =
        (Array.isArray(inputMedia) && inputMedia.find((m) => m.transcribedText)?.transcribedText) ||
        customJobDescription;
      if (voiceOrText) {
        const extracted = extractSlotIntent({ text: voiceOrText, defaultSqft: 0 });
        if (extracted.detectedSqft > 0) numericSqft = extracted.detectedSqft;
        if (extracted.isMistriOnly) allMistriOnly = true;
      }
    }

    if (Array.isArray(selectedServices) && selectedServices.length > 0) {
      const serviceIds = selectedServices.map((item) => item.serviceId);
      const dbCategories = await ServiceCategory.find({ _id: { $in: serviceIds }, isActive: true });
      const categoryMap = new Map(dbCategories.map((cat) => [String(cat._id), cat]));

      allMistriOnly = true;
      numericSqft = 0;

      for (const item of selectedServices) {
        const cat = categoryMap.get(String(item.serviceId));
        if (!cat) {
          return res.status(400).json({ success: false, message: 'One or more selected services are unavailable.' });
        }

        const itemMistriOnly = Boolean(item.isMistriOnly);
        if (itemMistriOnly && !cat.isLabourOnlyEnabled) {
          return res.status(400).json({ success: false, message: `Labour-only option is disabled for ${cat.name}.` });
        }
        if (!itemMistriOnly && !cat.isWithMaterialEnabled) {
          return res.status(400).json({ success: false, message: `With-material option is disabled for ${cat.name}.` });
        }

        const est = cat.calculateEstimate(item.sqft, itemMistriOnly, item.coatCount);
        if (est.sqft <= 0) {
          return res.status(400).json({ success: false, message: `Valid Sqft is required for ${cat.name}.` });
        }

        resolvedServices.push({
          serviceId: cat._id,
          code: cat.code,
          name: cat.name,
          serviceName: cat.name,
          sqft: est.sqft,
          coatCount: Number(item.coatCount) || cat.defaultCoats || 2,
          isMistriOnly: itemMistriOnly,
          paintBrand: item.paintBrand || '',
          slotSqftPerDay: cat.slotSqftPerDay,
          calculatedSlots: est.calculatedSlots,
          appliedRate: est.appliedRate,
          subTotal: est.subTotal,
          estimatedMaterialCost: est.estimatedMaterialCost,
          addedMidJob: false,
        });
        numericSqft += est.sqft;
        totalSlots += est.calculatedSlots;
        totalBill += est.subTotal;
        totalMaterialCost += est.estimatedMaterialCost;
        totalLabourCost += est.subTotal - est.estimatedMaterialCost;
        if (!itemMistriOnly) allMistriOnly = false;
      }
    } else {
      if (!numericSqft || numericSqft <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Valid square feet (Sqft) or service checklist is required.',
        });
      }
      const legacyEstimate = calculateJobPriceAndDays({
        sqft: numericSqft,
        isMistriOnly: allMistriOnly,
        wallProblem,
        wallDamageLevel,
        requestedMistriCount: mistriCount,
      });

      totalBill = legacyEstimate.totalPrice;
      totalMaterialCost = legacyEstimate.materialCost;
      totalLabourCost = legacyEstimate.labourCost;
      totalSlots = legacyEstimate.totalDays;
    }

    const killDoc = await Kill.findOne().lean();
    const urgentPercent =
      killDoc && killDoc.extraConfig && typeof killDoc.extraConfig.urgentChargePercent === 'number'
        ? killDoc.extraConfig.urgentChargePercent
        : 15;
    const urgentSurcharge = isUrgent ? Math.round((totalBill * urgentPercent) / 100) : 0;

    let appliedCouponCode = '';
    let couponDiscount = 0;
    if (couponCode && String(couponCode).trim()) {
      const coupon = await Coupon.findOne({
        code: String(couponCode).trim().toUpperCase(),
        isActive: true,
      });
      const now = new Date();
      if (
        coupon &&
        now >= new Date(coupon.validFrom) &&
        now <= new Date(coupon.validUntil) &&
        coupon.usedCount < coupon.usageLimit &&
        totalBill >= coupon.minOrderAmount
      ) {
        if (coupon.discountType === 'PERCENT') {
          couponDiscount = Math.round((totalBill * coupon.discountValue) / 100);
          if (coupon.maxDiscountAmount > 0 && couponDiscount > coupon.maxDiscountAmount) {
            couponDiscount = coupon.maxDiscountAmount;
          }
        } else {
          couponDiscount = coupon.discountValue;
        }
        couponDiscount = Math.min(couponDiscount, totalBill);
        appliedCouponCode = coupon.code;
        coupon.usedCount += 1;
        await coupon.save();
      }
    }

    let pointsRedeemed = 0;
    const customerDoc = await User.findById(req.user.id);
    if (customerDoc && Number(redeemPoints) > 0 && customerDoc.loyaltyPoints >= Number(redeemPoints)) {
      pointsRedeemed = Math.min(Number(redeemPoints), Math.max(0, totalBill + urgentSurcharge - couponDiscount));
      customerDoc.loyaltyPoints -= pointsRedeemed;
      await customerDoc.save();
    }

    let resolvedAgentId = agentId || (req.user.role === 'Agent' ? req.user.id : null);
    if (!resolvedAgentId && req.user.phone) {
      const activeLead = await AgentLead.findOne({
        customerPhone: req.user.phone,
        lockExpiryDate: { $gt: new Date() },
      }).lean();
      if (activeLead && activeLead.agentId) {
        resolvedAgentId = activeLead.agentId;
      }
    }

    let validatedManualMistris = [];
    let preAssignedMistriIds = [];
    if (Array.isArray(customerSelectedMistris) && customerSelectedMistris.length > 0) {
      const requestedIds = customerSelectedMistris.map((m) => m.mistriId || m._id || m).filter(Boolean);
      const dbMistris = await User.find({
        _id: { $in: requestedIds },
        role: 'Mistri',
        accountStatus: 'Active',
      }).select('_id name');

      validatedManualMistris = dbMistris.map((m) => ({ mistriId: m._id, mistriName: m.name }));
      preAssignedMistriIds = dbMistris.map((m) => m._id);
    }
    const finalMistriCount =
      preAssignedMistriIds.length > 0
        ? preAssignedMistriIds.length
        : Math.max(1, Number(mistriCount) || Math.ceil(totalSlots / 5) || 1);
    const calculatedDays = Number((totalSlots / finalMistriCount).toFixed(2));
    const publicTrackingToken = crypto.randomBytes(12).toString('hex');

    const job = await Job.create({
      customer: req.user.id,
      customerName: customerDoc ? customerDoc.name : '',
      customerPhone: customerDoc ? customerDoc.phone : '',
      district: String(district || (customerDoc && customerDoc.district) || '').trim(),
      upazila: String(upazila || (customerDoc && customerDoc.upazila) || '').trim(),
      agent: resolvedAgentId,
      assignedMistri: preAssignedMistriIds,
      customerSelectedMistris: validatedManualMistris,
      customJobDescription: String(customJobDescription || '').trim(),
      selectedServices: resolvedServices,
      inputMedia: Array.isArray(inputMedia) ? inputMedia : [],
      sqft: numericSqft,
      price: totalBill,
      materialSource: allMistriOnly ? 'CustomerOwn' : materialSource,
      materialCost: totalMaterialCost,
      labourCost: totalLabourCost,
      isMistriOnly: allMistriOnly,
      totalSlots: Number(totalSlots.toFixed(2)),
      totalDays: calculatedDays,
      mistriCount: finalMistriCount,
      isSiteVisitRequested: Boolean(isSiteVisitRequested),
      siteVisitStatus: isSiteVisitRequested ? 'Requested' : 'None',
      wallProblem,
      wallDamageLevel,
      wallPhotos,
      isUrgent: Boolean(isUrgent),
      urgentSurcharge,
      isExpatBooking: Boolean(isExpatBooking),
      expatWhatsapp: String(expatWhatsapp || '').trim(),
      publicTrackingToken,
      couponCode: appliedCouponCode,
      couponDiscount,
      pointsRedeemed,
      weatherChecked: Boolean(weatherChecked),
      startOtp: String(crypto.randomInt(1000, 9999)),
      endOtp: String(crypto.randomInt(1000, 9999)),
    });

    const estimate = {
      totalSqft: numericSqft,
      totalSlots: Number(totalSlots.toFixed(2)),
      totalDays: calculatedDays,
      mistriCount: finalMistriCount,
      basePrice: totalBill,
      urgentSurcharge,
      couponDiscount,
      pointsRedeemed,
      totalPrice: job.totalBill,
      materialCost: totalMaterialCost,
      labourCost: totalLabourCost,
      netProfit: job.netProfit,
      advance30Percent: job.milestoneStages.stage1Amount,
    };

    return res.status(201).json({
      success: true,
      message: 'Job created successfully.',
      trackingUrl: `/track/${publicTrackingToken}`,
      estimate,
      job,
    });
  } catch (error) {
    next(error);
  }
};

const getJobList = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (status) filter.status = status;

    if (req.user.role === 'Customer') filter.customer = req.user.id;
    else if (req.user.role === 'Mistri') filter.assignedMistri = req.user.id;
    else if (req.user.role === 'Agent') filter.agent = req.user.id;

    const skip = (Number(page) - 1) * Number(limit);
    const [rawJobs, total] = await Promise.all([
      Job.find(filter)
        .populate('customer', 'name phone profilePhoto')
        .populate('assignedMistri', 'name phone profilePhoto qualityScore isCertifiedMistri')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      Job.countDocuments(filter),
    ]);
    const jobs = rawJobs.map((j) => {
      const isAdvancePaid = Boolean(j.milestone1Paid || (j.milestoneStages && j.milestoneStages.stage1Paid));
      if (Array.isArray(j.assignedMistri)) {
        j.assignedMistri = j.assignedMistri.map((m) =>
          maskMistriContactIfUnpaid(m, isAdvancePaid)
        );
      }
      return j;
    });

    return res.status(200).json({
      success: true,
      total,
      page: Number(page),
      jobs,
    });
  } catch (error) {
    next(error);
  }
};

const getJobDetails = async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id)
      .populate('customer', 'name phone profilePhoto')
      .populate('agent', 'name phone')
      .populate('assignedMistri', 'name phone profilePhoto qualityScore isCertifiedMistri introVideoUrl')
      .populate('assignedTeam', 'teamName')
      .lean();

    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found.' });
    }

    const isAdvancePaid = Boolean(
      job.milestone1Paid || (job.milestoneStages && job.milestoneStages.stage1Paid)
    );

    if (Array.isArray(job.assignedMistri)) {
      job.assignedMistri = job.assignedMistri.map((m) =>
        maskMistriContactIfUnpaid(m, isAdvancePaid)
      );
    }

    const baseNetProfit = Math.max(0, job.totalBill - (job.materialCost || 0));
    const mistriAmount = Number(((baseNetProfit * job.mistriSharePercent) / 100).toFixed(2));
    const agentAmount = Number(((baseNetProfit * job.agentSharePercent) / 100).toFixed(2));
    const platformAmount = Number(((baseNetProfit * job.platformSharePercent) / 100).toFixed(2));

    return res.status(200).json({
      success: true,
      advance30Unlocked: isAdvancePaid,
      job,
      shareBreakup: {
        netProfit: baseNetProfit,
        mistriAmount,
        agentAmount,
        platformAmount,
      },
    });
  } catch (error) {
    next(error);
  }
};

const assignJob = async (req, res, next) => {
  try {
    const { mistriIds = [], teamId = null } = req.body;
    const job = await Job.findById(req.params.id);

    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found.' });
    }
    if (mistriIds.length > 0) {
      const validMistris = await User.find({
        _id: { $in: mistriIds },
        role: 'Mistri',
        accountStatus: 'Active',
      }).select('_id');

      if (validMistris.length !== mistriIds.length) {
        return res.status(400).json({
          success: false,
          message: 'One or more selected Mistris are inactive or suspended.',
        });
      }

      job.assignedMistri = mistriIds;
      job.mistriCount = mistriIds.length;
    }

    if (teamId) {
      job.assignedTeam = teamId;
    }

    job.status = 'Assigned';
    await job.save();

    return res.status(200).json({
      success: true,
      message: 'Job assigned and schedule days recalculated.',
      job,
    });
  } catch (error) {
    next(error);
  }
};
const addMidJobService = async (req, res, next) => {
  try {
    const { serviceId, sqft, coatCount = 2, isMistriOnly = false, paintBrand = '' } = req.body;
    const job = await Job.findById(req.params.id);

    if (!job || ['Completed', 'Cancelled'].includes(job.status)) {
      return res.status(400).json({
        success: false,
        message: 'Mid-job add-on can only be appended to an active job.',
      });
    }

    const cat = await ServiceCategory.findById(serviceId);
    if (!cat || !cat.isActive) {
      return res.status(404).json({ success: false, message: 'Selected service category is unavailable.' });
    }

    const est = cat.calculateEstimate(sqft, Boolean(isMistriOnly), coatCount);
    if (est.sqft <= 0) {
      return res.status(400).json({ success: false, message: 'Valid Sqft is required for add-on service.' });
    }

    job.selectedServices.push({
      serviceId: cat._id,
      code: cat.code,
      name: cat.name,
      serviceName: cat.name,
      sqft: est.sqft,
      coatCount: Number(coatCount) || cat.defaultCoats || 2,
      isMistriOnly: Boolean(isMistriOnly),
      paintBrand: String(paintBrand || '').trim(),
      slotSqftPerDay: cat.slotSqftPerDay,
      calculatedSlots: est.calculatedSlots,
      appliedRate: est.appliedRate,
      subTotal: est.subTotal,
      estimatedMaterialCost: est.estimatedMaterialCost,
      addedMidJob: true,
    });

    await job.save();

    const supplementaryAdvance30 = Math.round(est.subTotal * 0.30);

    return res.status(200).json({
      success: true,
      message: 'Mid-job add-on service appended successfully.',
      addedService: {
        serviceName: cat.name,
        sqft: est.sqft,
        subTotal: est.subTotal,
        supplementaryAdvance30,
      },
      job,
    });
  } catch (error) {
    next(error);
  }
};

const updateJobStatus = async (req, res, next) => {
  try {
    const { status, otp, cancelReason } = req.body;
    const job = await Job.findById(req.params.id);

    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found.' });
    }

    if (status === 'In-Progress') {
      if (otp && String(otp) !== job.startOtp) {
        return res.status(400).json({ success: false, message: 'Invalid Job Start OTP.' });
      }
      job.startedAt = new Date();
    }

    if (status === 'Completed') {
      if (otp && String(otp) !== job.endOtp) {
        return res.status(400).json({ success: false, message: 'Invalid Job Completion OTP.' });
      }
      job.completedAt = new Date();

      if (job.customer && job.cashbackEarned === 0 && job.totalBill > 0) {
        const killDoc = await Kill.findOne().lean();
        const cashbackPercent =
          killDoc && killDoc.extraConfig && typeof killDoc.extraConfig.cashbackPercent === 'number'
            ? killDoc.extraConfig.cashbackPercent
            : 2;
        const earnedPoints = Math.round((job.totalBill * cashbackPercent) / 100);
        if (earnedPoints > 0) {
          job.cashbackEarned = earnedPoints;
          await User.findByIdAndUpdate(job.customer, {
            $inc: { loyaltyPoints: earnedPoints },
          });
        }
      }
    }

    if (status === 'Cancelled') {
      job.cancelReason = cancelReason || 'Cancelled by user';
    }

    job.status = status;
    await job.save();

    return res.status(200).json({
      success: true,
      message: `Job status updated to ${status}.`,
      job,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createJob,
  getJobList,
  getJobDetails,
  assignJob,
  addMidJobService,
  updateJobStatus,
};

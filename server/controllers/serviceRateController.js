const mongoose = require('mongoose');
const ServiceCategory = require('../models/ServiceCategory');

exports.getActiveServices = async (req, res) => {
  try {
    const services = await ServiceCategory.find({ isActive: true })
      .sort({ createdAt: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: services.length,
      services
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load services', error: error.message });
  }
};

exports.getAllServicesAdmin = async (req, res) => {
  try {
    const services = await ServiceCategory.find().sort({ createdAt: 1 }).lean();
    return res.status(200).json({ success: true, count: services.length, services });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to load all services', error: error.message });
  }
};

exports.updateServiceRate = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid service ID' });
    }

    const allowedFields = [
      'nameEn',
      'nameBn',
      'slotSqftPerDay',
      'defaultCoats',
      'perCoatRateMultiplier',
      'labourRatePerSqft',
      'withMaterialRatePerSqft',
      'availableBrands',
      'isActive',
      'isLabourOnlyEnabled',
      'isWithMaterialEnabled'
    ];

    const updatePayload = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        updatePayload[key] = req.body[key];
      }
    }

    const updated = await ServiceCategory.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Service category not found' });
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('services:rateUpdated', updated);
    }

    return res.status(200).json({
      success: true,
      message: 'Service rate updated successfully',
      service: updated
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update service rate', error: error.message });
  }
};

exports.toggleServiceStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid service ID' });
    }

    const service = await ServiceCategory.findById(id);
    if (!service) {
      return res.status(404).json({ success: false, message: 'Service category not found' });
    }

    service.isActive = !service.isActive;
    await service.save();

    const io = req.app.get('io');
    if (io) {
      io.emit('services:rateUpdated', service);
    }

    return res.status(200).json({
      success: true,
      isActive: service.isActive,
      service
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to toggle service status', error: error.message });
  }
};

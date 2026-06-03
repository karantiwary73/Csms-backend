const express = require('express');
const router = express.Router();
const authenticateToken = require('./authenticateToken');
const { requireRole } = require('./requireRole');
const Organization = require('./organization');

// Get system settings
router.get('/', authenticateToken, async (req, res) => {
  try {
    const organization = await Organization.findOne();
    
    if (!organization) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    res.json({
      success: true,
      data: organization.systemSettings || {}
    });
  } catch (err) {
    console.error('Error fetching system settings:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch system settings'
    });
  }
});

// Update system settings (ADMIN only)
router.post('/', authenticateToken, requireRole(['ADMIN']), async (req, res) => {
  try {
    const { category, settings } = req.body;

    if (!category || !settings) {
      return res.status(400).json({
        success: false,
        error: 'Category and settings are required'
      });
    }

    const organization = await Organization.findOne();
    
    if (!organization) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    // Initialize systemSettings if it doesn't exist
    if (!organization.systemSettings) {
      organization.systemSettings = {};
    }

    // Update the specific category
    organization.systemSettings[category] = {
      ...organization.systemSettings[category],
      ...settings
    };

    organization.updatedBy = req.user.id;
    await organization.save();

    res.json({
      success: true,
      message: `${category} settings updated successfully`,
      data: organization.systemSettings
    });
  } catch (err) {
    console.error('Error updating system settings:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to update system settings'
    });
  }
});

module.exports = router;

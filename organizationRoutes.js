/**
 * Organization Routes
 * 
 * Provides endpoints for organization management operations:
 * - POST /api/organization - Create organization (ADMIN only)
 * - GET /api/organization/:id - Get organization
 * - PUT /api/organization/:id - Update organization (ADMIN only)
 * 
 * Requirements: 6.1, 6.4, 6.5
 */

const express = require('express');
const router = express.Router();
const organizationService = require('./organizationService');
const authenticateToken = require('./authenticateToken');
const { requireRole } = require('./requireRole');
const { validateOrganizationCreate, validateOrganizationUpdate } = require('./validateRequest');
const Organization = require('./organization');


router.post('/',
  authenticateToken,
  requireRole('ADMIN'),
  validateOrganizationCreate,
  async (req, res) => {
    try {
      const orgData = req.body;
      const createdBy = req.user.id;

      // Create organization
      const organization = await organizationService.createOrganization(orgData, createdBy);

      // Return success response
      res.status(201).json({
        success: true,
        message: 'Organization created successfully',
        organization: organization
      });
    } catch (error) {
      // Handle validation errors
      if (error.message.includes('required') || error.message.includes('SMTP configuration')) {
        return res.status(400).json({
          error: error.message,
          code: 'VALIDATION_ERROR'
        });
      }

      // Handle other errors
      console.error('Create organization error:', error);
      res.status(500).json({
        error: 'Failed to create organization',
        code: 'CREATE_ORGANIZATION_FAILED',
        message: 'An error occurred while creating the organization'
      });
    }
  }
);

/**
 * GET /api/organization/first
 * 
 * Get the first organization (for single-tenant setup)
 * NOTE: This must come BEFORE /:id route to avoid matching "first" as an ID
 */
router.get('/first', authenticateToken, async (req, res) => {
  try {
    const organization = await organizationService.getFirstOrganization();
    
    if (!organization) {
      return res.status(404).json({
        error: 'No organization found',
        code: 'ORGANIZATION_NOT_FOUND'
      });
    }

    res.status(200).json({
      success: true,
      organization: organization
    });
  } catch (error) {
    console.error('Get first organization error:', error);
    res.status(500).json({
      error: 'Failed to retrieve organization',
      code: 'GET_ORGANIZATION_FAILED'
    });
  }
});

/**
 * DELETE /api/organization/delete-user/:id
 * 
 * Delete a user (ADMIN can delete any user, OPERATOR can delete WORKER in their unit)
 * NOTE: This must come BEFORE /:id route to avoid matching "delete-user" as an ID
 */
router.delete('/delete-user/:id',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR']),
  async (req, res) => {
    try {
      const { id } = req.params;
      const currentUser = req.user;
      const userService = require('./userService');

      console.log('🗑️ Delete user request via organization routes:');
      console.log('  - Current user:', currentUser.email, 'Role:', currentUser.role);
      console.log('  - Target user ID:', id);

      // Get the user to be deleted first
      const userToDelete = await userService.getUserById(id);
      
      if (!userToDelete) {
        return res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND'
        });
      }

      // Role-based authorization
      if (currentUser.role === 'WORKER') {
        return res.status(403).json({
          error: 'Workers cannot delete users',
          code: 'AUTH_INSUFFICIENT_PERMISSIONS'
        });
      }

      // OPERATOR restrictions
      if (currentUser.role === 'OPERATOR') {
        // OPERATOR can only delete WORKER users
        if (userToDelete.role !== 'WORKER') {
          return res.status(403).json({
            error: 'Operators can only delete WORKER users',
            code: 'AUTH_ROLE_RESTRICTION'
          });
        }

        // OPERATOR can only delete users in their own unit
        if (!currentUser.unitId || userToDelete.unitId?.toString() !== currentUser.unitId.toString()) {
          return res.status(403).json({
            error: 'Operators can only delete users in their own unit',
            code: 'AUTH_UNIT_RESTRICTION'
          });
        }
      }

      // Delete user
      await userService.deleteUser(id, currentUser.id);

      console.log('✅ User deleted successfully via organization routes');

      res.status(200).json({
        success: true,
        message: 'User deleted successfully'
      });
    } catch (error) {
      console.error('❌ Delete user error:', error);
      res.status(500).json({
        error: 'Failed to delete user',
        code: 'DELETE_USER_FAILED'
      });
    }
  }
);

/**
 * POST /api/organization/delete-user/:id
 * 
 * Delete user via POST (workaround for DELETE issues)
 * NOTE: This must come BEFORE /:id route to avoid matching "delete-user" as an ID
 */
router.post('/delete-user/:id',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR']),
  async (req, res) => {
    try {
      const { id } = req.params;
      const currentUser = req.user;
      const userService = require('./userService');

      console.log('🗑️ Delete user request (via POST):');
      console.log('  - Current user:', currentUser.email, 'Role:', currentUser.role);
      console.log('  - Target user ID:', id);

      // Get the user to be deleted first
      const userToDelete = await userService.getUserById(id);
      
      if (!userToDelete) {
        return res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND'
        });
      }

      // Role-based authorization
      if (currentUser.role === 'WORKER') {
        return res.status(403).json({
          error: 'Workers cannot delete users',
          code: 'AUTH_INSUFFICIENT_PERMISSIONS'
        });
      }

      // OPERATOR restrictions
      if (currentUser.role === 'OPERATOR') {
        // OPERATOR can only delete WORKER users
        if (userToDelete.role !== 'WORKER') {
          return res.status(403).json({
            error: 'Operators can only delete WORKER users',
            code: 'AUTH_ROLE_RESTRICTION'
          });
        }

        // OPERATOR can only delete users in their own unit
        if (!currentUser.unitId || userToDelete.unitId?.toString() !== currentUser.unitId.toString()) {
          return res.status(403).json({
            error: 'Operators can only delete users in their own unit',
            code: 'AUTH_UNIT_RESTRICTION'
          });
        }
      }

      // Delete user
      await userService.deleteUser(id, currentUser.id);

      console.log('✅ User deleted successfully via POST');

      res.status(200).json({
        success: true,
        message: 'User deleted successfully'
      });
    } catch (error) {
      console.error('❌ Delete user error:', error);
      res.status(500).json({
        error: 'Failed to delete user',
        code: 'DELETE_USER_FAILED'
      });
    }
  }
);

/**
 * GET /api/organization/report-emails
 * Get daily report email recipients
 */
router.get('/report-emails', authenticateToken, requireRole(['ADMIN']), async (req, res) => {
  try {
    const org = await Organization.findOne().select('reportEmails').lean();
    res.json({ success: true, reportEmails: org?.reportEmails || [] });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to fetch report emails' });
  }
});

/**
 * PUT /api/organization/report-emails
 * Save daily report email recipients
 */
router.put('/report-emails', authenticateToken, requireRole(['ADMIN']), async (req, res) => {
  try {
    const { reportEmails } = req.body;
    if (!Array.isArray(reportEmails)) {
      return res.status(400).json({ success: false, error: 'reportEmails must be an array' });
    }
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    for (const email of reportEmails) {
      if (!emailRegex.test(email)) {
        return res.status(400).json({ success: false, error: `Invalid email: ${email}` });
      }
    }
    const org = await Organization.findOneAndUpdate(
      {},
      { reportEmails },
      { new: true, runValidators: true }
    ).select('reportEmails');
    res.json({ success: true, reportEmails: org.reportEmails });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to save report emails' });
  }
});

/**
 * POST /api/organization/report-emails/send-now
 * Manually trigger sending the daily report
 */
router.post('/report-emails/send-now', authenticateToken, requireRole(['ADMIN']), async (req, res) => {
  try {
    const { unitId } = req.body;
    const reportScheduler = require('./reportScheduler');
    const result = await reportScheduler.sendReportNow(unitId || null);
    res.json(result);
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/organization/:id
 * 
 * Get organization by ID
 * 
 * Path parameters:
 * - id: string (required, MongoDB ObjectId)
 * 
 * Response:
 * - 200: Organization data
 * - 401: Authentication required
 * - 404: Organization not found
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - All authenticated users can access
 * 
 * Validates: Requirements 6.1, 6.2, 6.3
 */
router.get('/:id',
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;

      // Get organization by ID
      const organization = await organizationService.getOrganizationById(id);

      if (!organization) {
        return res.status(404).json({
          error: 'Organization not found',
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'No organization found with the specified ID'
        });
      }

      // Return organization data
      res.status(200).json({
        success: true,
        organization: organization
      });
    } catch (error) {
      console.error('Get organization error:', error);
      res.status(500).json({
        error: 'Failed to retrieve organization',
        code: 'GET_ORGANIZATION_FAILED',
        message: 'An error occurred while retrieving organization data'
      });
    }
  }
);

/**
 * PUT /api/organization/:id
 * 
 * Update organization profile
 * 
 * Path parameters:
 * - id: string (required, MongoDB ObjectId)
 * 
 * Request body (all optional):
 * - name: string
 * - address: object - { street, city, state, zipCode, country }
 * - contactInfo: object - { phone, email, website }
 * - geoLocation: object - { latitude, longitude }
 * - smtpConfig: object - { host, port, secure, auth: { user, pass }, from }
 * 
 * Response:
 * - 200: Organization updated successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions (ADMIN only)
 * - 404: Organization not found
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - ADMIN only
 * 
 * Validates: Requirements 6.1, 6.4, 6.5, 6.6
 */
router.put('/:id',
  authenticateToken,
  requireRole('ADMIN'),
  validateOrganizationUpdate,
  async (req, res) => {
    try {
      const { id } = req.params;
      const updateData = req.body;
      const updatedBy = req.user.id;

      // Update organization
      const updatedOrganization = await organizationService.updateOrganization(id, updateData, updatedBy);

      // Return success response
      res.status(200).json({
        success: true,
        message: 'Organization updated successfully',
        organization: updatedOrganization
      });
    } catch (error) {
      // Handle organization not found
      if (error.message === 'Organization not found') {
        return res.status(404).json({
          error: error.message,
          code: 'ORGANIZATION_NOT_FOUND'
        });
      }

      // Handle validation errors
      if (error.message.includes('required') || error.message.includes('Update data')) {
        return res.status(400).json({
          error: error.message,
          code: 'VALIDATION_ERROR'
        });
      }

      // Handle other errors
      console.error('Update organization error:', error);
      res.status(500).json({
        error: 'Failed to update organization',
        code: 'UPDATE_ORGANIZATION_FAILED',
        message: 'An error occurred while updating organization data'
      });
    }
  }
);

module.exports = router;
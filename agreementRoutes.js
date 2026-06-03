/**
 * Agreement Routes
 * 
 * Provides endpoints for agreement management operations:
 * - POST /api/agreements - Create new agreement from reservation
 * - GET /api/agreements/existing/:reservationId - Get existing agreements for reservation
 * - GET /api/agreements/history - Search and filter agreements
 * - GET /api/agreements/:agreementId - Get agreement details
 * - PUT /api/agreements/:agreementId - Update agreement
 * - POST /api/agreements/:agreementId/storage - Add storage allocation
 * - GET /api/agreements/:agreementId/storage - Get storage allocations
 * - DELETE /api/agreements/:agreementId/storage/:storageId - Delete storage allocation
 * - GET /api/agreements/overview - Admin overview dashboard
 */

const express = require('express');
const router = express.Router();
const authenticateToken = require('./authenticateToken');
const { requireRole } = require('./requireRole');
const agreementService = require('./agreementService');
const PaymentService = require('./paymentService');

/**
 * POST /api/agreements
 * 
 * Create new agreement from reservation
 * 
 * Request body:
 * - reservationNumber: string (required, user-entered reservation number)
 * - agreementDate: string (required, ISO date format)
 * - product: string (required, max 100 chars)
 * - ratePerQuintal: number (required, positive)
 * - weightInQuintal: number (required, positive)
 * - numberOfBags: number (required, positive integer)
 * - notes: string (optional, max 255 chars)
 * - charges: object (optional, all charge fields)
 * 
 * Response:
 * - 201: Agreement created successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: Reservation not found
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin, Operator, Worker roles allowed
 */
router.post(
  '/',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const {
        reservationNumber,
        agreementDate,
        product,
        ratePerQuintal,
        weightInQuintal,
        numberOfBags,
        notes,
        charges
      } = req.body;

      const currentUser = req.user;

      console.log('📝 Agreement creation request received:');
      console.log('  - Current user:', currentUser.email, 'Role:', currentUser.role);
      console.log('  - Reservation Number:', reservationNumber);
      console.log('  - Product:', product);

      // Validate required fields
      if (!reservationNumber || !agreementDate || !product || !ratePerQuintal || !weightInQuintal || !numberOfBags) {
        return res.status(400).json({
          success: false,
          error: 'Missing required fields',
          code: 'VALIDATION_ERROR'
        });
      }

      // Create agreement using service
      const agreement = await agreementService.createAgreement(
        reservationNumber, // Pass reservationNumber instead of reservationId
        {
          agreementDate,
          product,
          ratePerQuintal,
          weightInQuintal,
          numberOfBags,
          notes,
          charges
        },
        currentUser.id,
        currentUser.name,
        currentUser.unitId // Pass unitId to ensure unit-specific reservation lookup
      );

      console.log('✅ Agreement creation successful');
      res.status(201).json({
        success: true,
        message: 'Agreement created successfully',
        data: {
          agreementId: agreement.agreementId,
          lotNumber: agreement.lotNumber,
          agreementDate: agreement.agreementDate,
          product: agreement.product,
          weightInQuintal: agreement.weightInQuintal,
          numberOfBags: agreement.numberOfBags
        }
      });
    } catch (error) {
      console.error('❌ Agreement creation error:', error);
      
      if (error.message === 'Reservation not found' || error.message === 'Reservation not found for this unit') {
        return res.status(404).json({
          success: false,
          error: 'Reservation not found for this unit',
          code: 'RESERVATION_NOT_FOUND'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to create agreement',
        code: 'AGREEMENT_CREATION_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/agreements/existing/:reservationNumber
 * 
 * Get existing agreements for a reservation by reservation number (for Create Agreement page)
 * Filters by user's unitId to ensure unit-specific data
 * 
 * Response:
 * - 200: List of existing agreements
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.get(
  '/existing/:reservationNumber',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { reservationNumber } = req.params;
      const currentUser = req.user;

      console.log('📋 Existing agreements request for reservation number:', reservationNumber);
      console.log('📋 User unitId:', currentUser.unitId);

      const agreements = await agreementService.getExistingAgreements(reservationNumber, currentUser.unitId);

      console.log(`✅ Found ${agreements.length} existing agreements for this unit`);
      res.status(200).json({
        success: true,
        data: agreements
      });
    } catch (error) {
      console.error('❌ Error fetching existing agreements:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch existing agreements',
        code: 'FETCH_EXISTING_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/agreements/history
 * 
 * Search and filter agreements with pagination
 * 
 * Query parameters:
 * - agreementNumber: string (optional, partial match)
 * - customerName: string (optional, partial match)
 * - mobile: string (optional, partial match)
 * - village: string (optional, partial match)
 * - postOffice: string (optional, partial match)
 * - city: string (optional, partial match)
 * - district: string (optional, partial match)
 * - dateFrom: string (optional, ISO date format)
 * - dateTo: string (optional, ISO date format)
 * - page: number (optional, default 1)
 * - limit: number (optional, default 100)
 * 
 * Response:
 * - 200: Search results with summary statistics
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.get(
  '/history',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const {
        agreementNumber,
        customerName,
        mobile,
        village,
        postOffice,
        city,
        district,
        dateFrom,
        dateTo,
        page = 1,
        limit = 100
      } = req.query;

      console.log('📜 Agreement history request received:');
      console.log('  - Current user:', req.user.email, 'Role:', req.user.role, 'Unit:', req.user.unitId);
      console.log('  - Filters:', { agreementNumber, customerName, mobile, village, district, dateFrom, dateTo });
      console.log('  - Pagination:', { page, limit });

      // Special debug logging for agreement number searches
      if (agreementNumber) {
        console.log(`🔍 DEBUGGING: Searching for agreement number "${agreementNumber}"`);
      }

      // Build filters object
      const filters = {};
      if (agreementNumber) filters.agreementNumber = agreementNumber;
      if (customerName) filters.customerName = customerName;
      if (mobile) filters.mobile = mobile;
      if (village) filters.village = village;
      if (postOffice) filters.postOffice = postOffice;
      if (city) filters.city = city;
      if (district) filters.district = district;
      if (dateFrom) filters.dateFrom = dateFrom;
      if (dateTo) filters.dateTo = dateTo;

      // Add unit-based filtering for ALL users (including admin)
      // Everyone should only see data from their assigned unit
      if (req.user.unitId) {
        filters.unitId = req.user.unitId;
        console.log('  - Unit filter applied:', req.user.unitId);
      } else {
        // If user has no unit assigned, they see no agreements
        console.log('  - No unit assigned, returning empty results');
        return res.status(200).json({
          success: true,
          data: [],
          summary: {
            totalAgreements: 0,
            totalBags: 0,
            totalQuintals: 0,
            totalPaldariCost: 0,
            totalPaldariPaid: 0,
            totalPaldariDues: 0
          },
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            hasMore: false
          }
        });
      }

      const result = await agreementService.searchAgreements(filters, page, limit);

      console.log(`✅ Found ${result.data.length} agreements (total: ${result.summary.totalAgreements})`);
      
      // Special debug logging for agreement number searches
      if (agreementNumber) {
        console.log(`🔍 DEBUGGING: Search results for agreement number "${agreementNumber}":`);
        result.data.forEach((agreement, index) => {
          console.log(`   ${index + 1}. Agreement ID: ${agreement.agreementId}, MongoDB ID: ${agreement._id}, Bags: ${agreement.numberOfBags}`);
        });
      }
      
      res.status(200).json({
        success: true,
        data: result.data,
        summary: result.summary,
        pagination: result.pagination
      });
    } catch (error) {
      console.error('❌ Agreement history error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve agreement history',
        code: 'HISTORY_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/agreements/overview
 * 
 * Agreement overview dashboard
 * 
 * Query parameters:
 * - page: number (optional, default 1)
 * - limit: number (optional, default 100)
 * 
 * Response:
 * - 200: Overview data with unit-based summary statistics
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin, Operator, Worker roles allowed
 * - Shows agreements from all units (monitoring dashboard)
 */
router.get(
  '/overview',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { page = 1, limit = 100 } = req.query;

      console.log('📊 Agreement overview request received:');
      console.log('  - Current user:', req.user.email, 'Role:', req.user.role, 'Unit:', req.user.unitId);
      console.log('  - Pagination:', { page, limit });

      // Overview shows ALL agreements from all units (monitoring dashboard)
      // Similar to reservation overview, admin can see the full picture
      const filters = {};

      const result = await agreementService.searchAgreements(filters, page, limit, true);

      console.log(`✅ Found ${result.data.length} agreements (total: ${result.pagination.total})`);
      console.log('📊 Unit-based summary stats:', result.summary);

      res.status(200).json({
        success: true,
        data: result.data,
        summary: result.summary, // Per-unit summaries from all units
        pagination: result.pagination
      });
    } catch (error) {
      console.error('❌ Agreement overview error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve agreement overview',
        code: 'OVERVIEW_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/agreements/:agreementId
 * 
 * Get agreement details by ID (for Edit Agreement page)
 * 
 * Response:
 * - 200: Agreement details with customer information
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: Agreement not found
 * - 500: Server error
 */
router.get(
  '/:agreementId',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;

      console.log('📄 Agreement details request for ID:', agreementId);

      const agreement = await agreementService.getAgreementById(agreementId);

      // Check if agreement has active payments (for frontend edit-lock logic)
      const hasActivePayments = await PaymentService.hasActivePayments(agreementId);

      console.log('✅ Agreement details retrieved');
      res.status(200).json({
        success: true,
        data: agreement,
        hasActivePayments
      });
    } catch (error) {
      console.error('❌ Error fetching agreement details:', error);
      
      if (error.message === 'Agreement not found') {
        return res.status(404).json({
          success: false,
          error: 'Agreement not found',
          code: 'AGREEMENT_NOT_FOUND'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to fetch agreement details',
        code: 'FETCH_DETAILS_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * PUT /api/agreements/:agreementId
 * 
 * Update agreement details and charges
 * 
 * Request body:
 * - agreementDate: string (optional, ISO date format)
 * - product: string (optional, max 100 chars)
 * - ratePerQuintal: number (optional, positive)
 * - weightInQuintal: number (optional, positive)
 * - numberOfBags: number (optional, positive integer)
 * - notes: string (optional, max 255 chars)
 * - charges: object (optional, charge fields to update)
 * 
 * Response:
 * - 200: Agreement updated successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: Agreement not found
 * - 500: Server error
 */
router.put(
  '/:agreementId',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;
      const updateData = req.body;
      const currentUser = req.user;

      console.log('✏️ Agreement update request for ID:', agreementId);
      console.log('  - Update data:', Object.keys(updateData));

      // Block non-ADMIN users from editing agreements with active payments
      if (currentUser.role !== 'ADMIN') {
        const hasPayments = await PaymentService.hasActivePayments(agreementId);
        if (hasPayments) {
          return res.status(403).json({
            success: false,
            error: 'Cannot edit agreement after payments have been received. Contact an admin.',
            code: 'PAYMENTS_EXIST'
          });
        }
      }

      const updatedAgreement = await agreementService.updateAgreement(
        agreementId,
        updateData,
        currentUser.name
      );

      console.log('✅ Agreement updated successfully');
      res.status(200).json({
        success: true,
        message: 'Agreement updated successfully',
        data: updatedAgreement
      });
    } catch (error) {
      console.error('❌ Agreement update error:', error);
      
      if (error.message === 'Agreement not found') {
        return res.status(404).json({
          success: false,
          error: 'Agreement not found',
          code: 'AGREEMENT_NOT_FOUND'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to update agreement',
        code: 'UPDATE_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/agreements/:agreementId/storage
 * 
 * Add storage allocation for agreement
 * 
 * Request body:
 * - level1: string (required, chamber identifier, max 6 chars)
 * - level2: string (required, floor, max 6 chars)
 * - level3: string (required, storage slot, max 6 chars)
 * - numberOfBags: number (required, positive integer)
 * 
 * Response:
 * - 201: Storage allocation added successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.post(
  '/:agreementId/storage',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;
      const { level1, level2, level3, numberOfBags } = req.body;
      const currentUser = req.user;
      
      // Check if this is a relocation allocation (via query parameter)
      const isRelocation = req.query.relocation === 'true';

      console.log('📦 Storage allocation request for agreement:', agreementId);
      console.log('  - Storage location:', { level1, level2, level3, numberOfBags });
      console.log('  - Query params:', req.query);
      console.log('  - Is relocation:', isRelocation);
      console.log('  - User:', currentUser.name);

      // Validate required fields
      if (!level1 || !level2 || !level3 || !numberOfBags) {
        return res.status(400).json({
          success: false,
          error: 'Missing required storage fields',
          code: 'VALIDATION_ERROR'
        });
      }

      const storage = await agreementService.addStorageAllocation(
        agreementId,
        { level1, level2, level3, numberOfBags },
        currentUser.name,
        isRelocation
      );

      console.log('✅ Storage allocation added successfully');
      res.status(201).json({
        success: true,
        message: 'Storage allocation added successfully',
        data: storage
      });
    } catch (error) {
      console.error('❌ Storage allocation error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to add storage allocation',
        code: 'STORAGE_ADD_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/agreements/:agreementId/storage
 * 
 * Get storage allocations for agreement
 * 
 * Response:
 * - 200: List of storage allocations
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.get(
  '/:agreementId/storage',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;
      const { includeAll } = req.query;

      console.log('📦 Storage allocations request received:');
      console.log('   - Agreement ID:', agreementId);
      console.log('   - Include all:', includeAll === 'true');
      console.log('   - Request headers:', {
        authorization: req.headers.authorization ? 'Bearer [TOKEN]' : 'MISSING',
        'content-type': req.headers['content-type'],
        'cache-control': req.headers['cache-control']
      });

      // If includeAll is true, include relocated allocations
      const includeOutForRelocation = includeAll === 'true';
      const allocations = await agreementService.getStorageAllocations(agreementId, includeOutForRelocation);

      console.log(`✅ Returning ${allocations.length} storage allocations`);
      if (allocations.length > 0) {
        allocations.forEach((alloc, i) => {
          console.log(`   ${i+1}. ${alloc.level1}/${alloc.level2}/${alloc.level3}: ${alloc.numberOfBags} bags (${alloc.relocationStatus || 'active'})`);
        });
      } else {
        console.log('   ⚠️ No allocations found for this agreement');
      }
      
      res.status(200).json({
        success: true,
        data: allocations
      });
    } catch (error) {
      console.error('❌ Error fetching storage allocations:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch storage allocations',
        code: 'STORAGE_FETCH_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/agreements/:agreementId/storage/transfer
 * 
 * Transfer bags between storage locations
 * 
 * Request body:
 * - sourceStorageId: string (required, source storage allocation _id)
 * - numberOfBags: number (required, bags to transfer)
 * - toLocation: object (required, {level1, level2, level3})
 * - reason: string (optional, reason for transfer)
 * 
 * Response:
 * - 200: Transfer completed successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: Agreement or storage not found
 * - 500: Server error
 */
router.post(
  '/:agreementId/storage/transfer',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;
      const { sourceStorageId, numberOfBags, toLocation, reason } = req.body;
      const currentUser = req.user;

      console.log('🔄 Storage transfer request for agreement:', agreementId);
      console.log('  - From storage:', sourceStorageId);
      console.log('  - Bags:', numberOfBags);
      console.log('  - To location:', toLocation);

      // Validate required fields
      if (!sourceStorageId || !numberOfBags || !toLocation) {
        return res.status(400).json({
          success: false,
          error: 'Missing required fields: sourceStorageId, numberOfBags, toLocation',
          code: 'VALIDATION_ERROR'
        });
      }

      if (!toLocation.level1 || !toLocation.level2 || !toLocation.level3) {
        return res.status(400).json({
          success: false,
          error: 'toLocation must include level1, level2, and level3',
          code: 'VALIDATION_ERROR'
        });
      }

      const result = await agreementService.transferStorage(
        agreementId,
        sourceStorageId,
        numberOfBags,
        toLocation,
        reason,
        currentUser.name
      );

      console.log('✅ Storage transfer completed successfully');
      console.log('   Transfer ID:', result.transfer._id);
      console.log('   Source:', result.sourceStorage ? 'Updated' : 'Deleted (empty)');
      console.log('   Destination:', result.destStorage._id);
      
      res.status(200).json({
        success: true,
        message: 'Storage transfer completed successfully',
        data: result
      });
    } catch (error) {
      console.error('❌ Storage transfer error:', error);
      console.error('   Error stack:', error.stack);
      
      if (error.message.includes('not found')) {
        return res.status(404).json({
          success: false,
          error: error.message,
          code: 'NOT_FOUND'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to transfer storage',
        code: 'TRANSFER_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * DELETE /api/agreements/:agreementId/storage/:storageId
 * 
 * Delete storage allocation
 * 
 * Response:
 * - 200: Storage allocation deleted successfully
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: Storage allocation not found
 * - 500: Server error
 */
router.delete(
  '/:agreementId/storage/:storageId',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { storageId } = req.params;

      console.log('🗑️ Storage allocation deletion request for ID:', storageId);

      await agreementService.deleteStorageAllocation(storageId);

      console.log('✅ Storage allocation deleted successfully');
      res.status(200).json({
        success: true,
        message: 'Storage allocation deleted successfully'
      });
    } catch (error) {
      console.error('❌ Storage deletion error:', error);
      
      if (error.message === 'Storage allocation not found') {
        return res.status(404).json({
          success: false,
          error: 'Storage allocation not found',
          code: 'STORAGE_NOT_FOUND'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to delete storage allocation',
        code: 'STORAGE_DELETE_FAILED',
        details: error.message
      });
    }
  }
);



/**
 * GET /api/agreements/:agreementId/storage/transfers
 * 
 * Get transfer history for an agreement
 * 
 * Response:
 * - 200: Transfer history
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.get(
  '/:agreementId/storage/transfers',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;

      console.log('📜 Transfer history request for agreement:', agreementId);

      const transfers = await agreementService.getTransferHistory(agreementId);

      console.log(`✅ Found ${transfers.length} transfer records`);
      res.status(200).json({
        success: true,
        data: transfers
      });
    } catch (error) {
      console.error('❌ Get transfer history error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get transfer history',
        code: 'HISTORY_FAILED',
        details: error.message
      });
    }
  }
);



/**
 * POST /api/agreements/:agreementId/storage/relocation/start
 * 
 * Start relocation process - marks allocations as out for relocation instead of deleting them
 * 
 * Response:
 * - 200: Relocation started and logged
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.post(
  '/:agreementId/storage/relocation/start',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;
      const currentUser = req.user;

      console.log('🔄 Relocation start request for agreement:', agreementId);
      console.log('👤 User object:', JSON.stringify(currentUser, null, 2));
      console.log('👤 User name:', currentUser?.name);
      console.log('👤 User role:', currentUser?.role);

      // Validate user object
      if (!currentUser) {
        console.error('❌ No user object in request');
        return res.status(401).json({
          success: false,
          error: 'User not authenticated',
          code: 'USER_NOT_AUTHENTICATED'
        });
      }

      if (!currentUser.name) {
        console.error('❌ User object missing name field');
        return res.status(400).json({
          success: false,
          error: 'User name not available',
          code: 'USER_NAME_MISSING'
        });
      }

      // Start relocation using the new service function
      const result = await agreementService.startRelocation(agreementId, currentUser.name);

      console.log('✅ Relocation started successfully');
      res.status(200).json({
        success: true,
        message: 'Relocation started successfully',
        data: result
      });
    } catch (error) {
      console.error('❌ Relocation start error:', error);
      console.error('❌ Error stack:', error.stack);
      res.status(500).json({
        success: false,
        error: 'Failed to start relocation',
        message: error.message,
        code: 'RELOCATION_START_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/agreements/:agreementId/storage/relocation/complete
 * 
 * Complete relocation process - marks old allocations as relocated
 * 
 * Response:
 * - 200: Relocation completed
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.post(
  '/:agreementId/storage/relocation/complete',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;
      const currentUser = req.user;

      console.log('✅ Relocation complete request for agreement:', agreementId);
      console.log('👤 User:', currentUser.name, 'Role:', currentUser.role);

      // Complete relocation using the service function
      const result = await agreementService.completeRelocation(agreementId, currentUser.name);

      console.log('✅ Relocation completed successfully');
      res.status(200).json({
        success: true,
        message: 'Relocation completed successfully',
        data: result
      });
    } catch (error) {
      console.error('❌ Relocation complete error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to complete relocation',
        code: 'RELOCATION_COMPLETE_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/agreements/:agreementId/storage/out-for-relocation
 * 
 * Get storage allocations that are currently out for relocation
 * 
 * Response:
 * - 200: List of allocations out for relocation
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.get(
  '/:agreementId/storage/out-for-relocation',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;

      console.log('📦 Out for relocation allocations request for agreement:', agreementId);

      const allocations = await agreementService.getOutForRelocationAllocations(agreementId);

      console.log(`✅ Found ${allocations.length} allocations out for relocation`);
      res.status(200).json({
        success: true,
        data: allocations
      });
    } catch (error) {
      console.error('❌ Error fetching out for relocation allocations:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch out for relocation allocations',
        code: 'FETCH_OUT_FOR_RELOCATION_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/agreements/:agreementId/storage/relocation/start
 * 
 * Start relocation process - logs all bags being taken out
 * 
 * Response:
 * - 200: Relocation started and logged
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.post(
  '/:agreementId/storage/relocation/start-old',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;
      const currentUser = req.user;

      console.log('🔄 Relocation start request for agreement:', agreementId);
      console.log('👤 User:', currentUser.name, 'Role:', currentUser.role);

      // Get current storage allocations
      const storageAllocations = await agreementService.getStorageAllocations(agreementId);
      
      console.log('📦 Found storage allocations:', storageAllocations.length);
      
      if (storageAllocations.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'No storage allocations found to relocate',
          code: 'NO_ALLOCATIONS'
        });
      }

      // Log the relocation start
      const transfers = await agreementService.logRelocationStart(
        agreementId,
        storageAllocations,
        currentUser.name
      );

      console.log('✅ Relocation start logged successfully');
      res.status(200).json({
        success: true,
        message: 'Relocation started and logged successfully',
        data: {
          transferRecords: transfers.length,
          totalBags: storageAllocations.reduce((sum, alloc) => sum + alloc.numberOfBags, 0)
        }
      });
    } catch (error) {
      console.error('❌ Relocation start error:', error);
      console.error('❌ Error stack:', error.stack);
      res.status(500).json({
        success: false,
        error: 'Failed to start relocation',
        message: error.message,
        code: 'RELOCATION_START_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/agreements/:agreementId/storage/relocation/allocate
 * 
 * Log allocation during relocation process
 * 
 * Request body:
 * - storageAllocationId: string (required, the new allocation ID)
 * 
 * Response:
 * - 200: Allocation logged
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 */
router.post(
  '/:agreementId/storage/relocation/allocate',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { agreementId } = req.params;
      const { storageAllocationId } = req.body;
      const currentUser = req.user;

      console.log('📦 Relocation allocation logging for:', storageAllocationId);

      if (!storageAllocationId) {
        return res.status(400).json({
          success: false,
          error: 'Storage allocation ID is required',
          code: 'VALIDATION_ERROR'
        });
      }

      // Get the storage allocation details
      const StorageAllocation = require('./storageAllocation');
      const allocation = await StorageAllocation.findById(storageAllocationId);
      
      if (!allocation) {
        return res.status(404).json({
          success: false,
          error: 'Storage allocation not found',
          code: 'ALLOCATION_NOT_FOUND'
        });
      }

      // Log the relocation allocation
      const transfer = await agreementService.logRelocationAllocation(
        agreementId,
        allocation,
        currentUser.name
      );

      console.log('✅ Relocation allocation logged successfully');
      res.status(200).json({
        success: true,
        message: 'Relocation allocation logged successfully',
        data: transfer
      });
    } catch (error) {
      console.error('❌ Relocation allocation logging error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to log relocation allocation',
        code: 'RELOCATION_LOG_FAILED',
        details: error.message
      });
    }
  }
);

module.exports = router;
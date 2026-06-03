/**
 * Rebate Routes
 * 
 * API endpoints for rebate management
 */

const express = require('express');
const router = express.Router();
const rebateService = require('./rebateService');
const agreementService = require('./agreementService');
const authenticateToken = require('./authenticateToken');
const { requireRole } = require('./requireRole');

console.log('🔥 REBATE ROUTES FILE LOADED - This should appear on server start');

// Apply authentication to all routes
router.use(authenticateToken);

/**
 * GET /api/rebates/agreement/:agreementId
 * Get agreement details for rebate calculation (with unit access check)
 */
router.get('/agreement/:agreementId', async (req, res) => {
  try {
    const { agreementId } = req.params;
    const userUnitId = req.user.unitId; // Get user's unit ID
    
    // Get agreement details
    const agreement = await agreementService.getAgreementById(agreementId);
    
    if (!agreement) {
      return res.status(404).json({
        success: false,
        error: 'Agreement not found'
      });
    }
    
    // Check if user has access to this agreement's unit
    if (userUnitId && agreement.unitId.toString() !== userUnitId.toString()) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: Agreement belongs to a different unit'
      });
    }
    
    // Calculate current payable amount (using due amounts, not totals)
    const currentPayableAmount = (agreement.charges?.dueStorageCharge || 0) +
                                (agreement.charges?.handlingChargeDue || 0) +
                                (agreement.charges?.bagChargeTotal || 0) -
                                (agreement.charges?.bagChargePaid || 0);
    
    // Check if agreement already has an active rebate
    const existingRebates = await rebateService.getRebateHistory(agreementId);
    const activeRebate = existingRebates.find(r => r.status === 'active');
    
    res.json({
      success: true,
      data: {
        agreement,
        currentPayableAmount,
        hasActiveRebate: !!activeRebate,
        activeRebate: activeRebate || null
      }
    });
  } catch (error) {
    console.error('Get agreement for rebate error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/rebates/preview
 * Preview rebate calculation without saving (with unit access check)
 */
router.post('/preview', async (req, res) => {
  try {
    const { agreementId, rebateAmount, rebatePerQuintalRate, rebateType } = req.body;
    const userUnitId = req.user.unitId; // Get user's unit ID
    
    if (!agreementId) {
      return res.status(400).json({
        success: false,
        error: 'Agreement ID is required'
      });
    }
    
    if (!rebateType || !['amount', 'rate'].includes(rebateType)) {
      return res.status(400).json({
        success: false,
        error: 'Valid rebate type (amount or rate) is required'
      });
    }
    
    if (rebateType === 'amount' && (!rebateAmount || rebateAmount <= 0)) {
      return res.status(400).json({
        success: false,
        error: 'Valid rebate amount is required'
      });
    }
    
    if (rebateType === 'rate' && (!rebatePerQuintalRate || rebatePerQuintalRate <= 0)) {
      return res.status(400).json({
        success: false,
        error: 'Valid rebate per quintal rate is required'
      });
    }
    
    const preview = await rebateService.previewRebateCalculation(agreementId, {
      rebateAmount,
      rebatePerQuintalRate,
      rebateType
    }, userUnitId);
    
    res.json({
      success: true,
      data: preview
    });
  } catch (error) {
    console.error('Preview rebate calculation error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/rebates/issue
 * Issue a rebate for an agreement (with unit access check)
 */
router.post('/issue', requireRole(['ADMIN', 'OPERATOR', 'WORKER']), async (req, res) => {
  try {
    const { agreementId, rebateAmount, rebatePerQuintalRate, rebateType, rebateReason } = req.body;
    const userName = req.user.name || req.user.username; // Use name if available, fallback to username
    const userUnitId = req.user.unitId; // Get user's unit ID
    
    if (!agreementId) {
      return res.status(400).json({
        success: false,
        error: 'Agreement ID is required'
      });
    }
    
    if (!rebateType || !['amount', 'rate'].includes(rebateType)) {
      return res.status(400).json({
        success: false,
        error: 'Valid rebate type (amount or rate) is required'
      });
    }
    
    if (rebateType === 'amount' && (!rebateAmount || rebateAmount <= 0)) {
      return res.status(400).json({
        success: false,
        error: 'Valid rebate amount is required'
      });
    }
    
    if (rebateType === 'rate' && (!rebatePerQuintalRate || rebatePerQuintalRate <= 0)) {
      return res.status(400).json({
        success: false,
        error: 'Valid rebate per quintal rate is required'
      });
    }
    
    const rebate = await rebateService.issueRebate(agreementId, {
      rebateAmount,
      rebatePerQuintalRate,
      rebateType,
      rebateReason
    }, userName, userUnitId);
    
    res.json({
      success: true,
      message: 'Rebate issued successfully',
      data: rebate
    });
  } catch (error) {
    console.error('Issue rebate error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/rebates/history/:agreementId
 * Get rebate history for an agreement
 */
router.get('/history/:agreementId', async (req, res) => {
  try {
    const { agreementId } = req.params;
    
    const history = await rebateService.getRebateHistory(agreementId);
    
    res.json({
      success: true,
      data: history
    });
  } catch (error) {
    console.error('Get rebate history error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/rebates
 * Get all rebates with optional filtering (filtered by user's unit)
 */
router.get('/', async (req, res) => {
  try {
    const { agreementNumber, dateFrom, dateTo, page = 1, limit = 50 } = req.query;
    const userUnitId = req.user.unitId; // Get user's unit ID
    
    const filters = {};
    if (agreementNumber) filters.agreementNumber = agreementNumber;
    if (dateFrom) filters.dateFrom = dateFrom;
    if (dateTo) filters.dateTo = dateTo;
    
    const result = await rebateService.getAllRebates(filters, page, limit, userUnitId);
    
    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Get rebates error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/rebates/:rebateId/cancel
 * Cancel a rebate
 */
router.post('/:rebateId/cancel', requireRole(['ADMIN']), async (req, res) => {
  try {
    const { rebateId } = req.params;
    const { cancellationReason } = req.body;
    const userName = req.user.name || req.user.username; // Use name if available, fallback to username
    
    if (!cancellationReason) {
      return res.status(400).json({
        success: false,
        error: 'Cancellation reason is required'
      });
    }
    
    const cancelledRebate = await rebateService.cancelRebate(rebateId, cancellationReason, userName);
    
    res.json({
      success: true,
      message: 'Rebate cancelled successfully',
      data: cancelledRebate
    });
  } catch (error) {
    console.error('Cancel rebate error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
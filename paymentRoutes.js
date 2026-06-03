const express = require('express');
const router = express.Router();
const PaymentService = require('./paymentService');
const authenticateToken = require('./authenticateToken');
const { requireRole } = require('./requireRole');
const { body, validationResult, query } = require('express-validator');

// Get agreement with payment summary
router.get('/agreement/:agreementNumber', authenticateToken, async (req, res) => {
  try {
    const { agreementNumber } = req.params;
    const userUnitId = req.user.unitId; // Get user's current unit ID (from unit switcher)
    
    console.log('🔍 Payment Agreement Lookup Debug:');
    console.log(`   - Agreement Number: ${agreementNumber}`);
    console.log(`   - User: ${req.user.name || req.user.username}`);
    console.log(`   - User Unit ID: ${userUnitId}`);
    
    // Use the user's current unit ID for filtering (respects unit switcher)
    const result = await PaymentService.getAgreementWithPaymentSummary(agreementNumber, userUnitId);
    
    console.log('🔍 Backend Response Debug:');
    console.log(`   - Agreement ID: ${result.agreement?.agreementId}`);
    console.log(`   - Customer Name: ${result.agreement?.reservationId?.customerId?.customerName}`);
    console.log(`   - Customer Mobile: ${result.agreement?.reservationId?.customerId?.mobile}`);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching agreement for payment:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Process new payment
router.post('/process', [
  authenticateToken,
  body('agreementId').notEmpty().withMessage('Agreement ID is required'),
  body('paymentMode').isIn(['Cash', 'UPI', 'Credit', 'Debit Card', 'Bank Transfer', 'Cheque', 'Other'])
    .withMessage('Invalid payment mode'),
  body('amountPaid').isFloat({ min: 0.01 }).withMessage('Amount paid must be greater than 0'),
  body('notes').optional().isLength({ max: 500 }).withMessage('Notes cannot exceed 500 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const errorMessages = errors.array().map(err => err.msg).join(', ');
      return res.status(400).json({
        success: false,
        error: errorMessages
      });
    }

    const { agreementId, paymentMode, amountPaid, notes } = req.body;
    const userId = req.user.id;
    const userName = req.user.name;

    const result = await PaymentService.processPayment(
      { agreementId, paymentMode, amountPaid, notes },
      userId,
      userName
    );

    res.json({
      success: true,
      message: 'Payment processed successfully',
      data: result
    });
  } catch (error) {
    console.error('Error processing payment:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Search payments
router.get('/search', [
  authenticateToken,
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
  query('fromDate').optional().isISO8601().withMessage('Invalid from date format'),
  query('toDate').optional().isISO8601().withMessage('Invalid to date format')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const errorMessages = errors.array().map(err => err.msg).join(', ');
      return res.status(400).json({
        success: false,
        error: errorMessages
      });
    }

    const filters = {
      fromDate: req.query.fromDate,
      toDate: req.query.toDate,
      name: req.query.name,
      mobile: req.query.mobile,
      agreementNumber: req.query.agreementNumber,
      page: parseInt(req.query.page) || 1,
      limit: parseInt(req.query.limit) || 50
    };

    console.log('🔍 Payment Search Request:');
    console.log(`   - User: ${req.user.email}`);
    console.log(`   - Unit ID: ${req.user.unitId}`);
    console.log(`   - Query params:`, req.query);
    console.log(`   - Filters:`, filters);

    const userUnitId = req.user.unitId; // Get user's unit ID
    const result = await PaymentService.searchPayments(filters, userUnitId);

    console.log('📊 Payment Search Results:');
    console.log(`   - Found ${result.payments.length} payments`);
    console.log(`   - Total: ${result.pagination.total}`);
    if (result.payments.length > 0) {
      console.log(`   - First payment customer: ${result.payments[0].customerSnapshot?.name || 'undefined'}`);
    }

    res.json({
      success: true,
      data: result.payments,
      pagination: result.pagination,
      summary: result.summary
    });
  } catch (error) {
    console.error('Error searching payments:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// Get payment receipt
router.get('/receipt/:paymentId', authenticateToken, async (req, res) => {
  try {
    const { paymentId } = req.params;
    
    const receiptData = await PaymentService.getPaymentReceipt(paymentId);
    
    res.json({
      success: true,
      data: receiptData
    });
  } catch (error) {
    console.error('Error fetching payment receipt:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// Void a payment (ADMIN only)
router.post('/:paymentId/void', [
  authenticateToken,
  requireRole(['ADMIN']),
  body('reason').notEmpty().withMessage('Void reason is required')
    .isLength({ max: 500 }).withMessage('Reason cannot exceed 500 characters')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const errorMessages = errors.array().map(err => err.msg).join(', ');
      return res.status(400).json({
        success: false,
        error: errorMessages
      });
    }

    const { paymentId } = req.params;
    const { reason } = req.body;
    const adminName = req.user.name;

    const result = await PaymentService.voidPayment(paymentId, reason, adminName);

    res.json({
      success: true,
      message: 'Payment voided successfully',
      data: result
    });
  } catch (error) {
    console.error('Error voiding payment:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
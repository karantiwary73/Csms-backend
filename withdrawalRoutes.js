const express = require('express');
const router = express.Router();
const authenticateToken = require('./authenticateToken');
const withdrawalService = require('./withdrawalService');

/**
 * GET /api/withdrawals/agreement/:agreementNumber
 * Get agreement details for withdrawal
 */
router.get('/agreement/:agreementNumber', authenticateToken, async (req, res) => {
  try {
    const { agreementNumber } = req.params;
    const userUnitId = req.user.unitId; // Get user's current unit ID
    
    console.log('🔍 Withdrawal Agreement Lookup:');
    console.log(`   - Agreement Number: ${agreementNumber}`);
    console.log(`   - User: ${req.user.username}`);
    console.log(`   - User Unit ID: ${userUnitId}`);
    
    const result = await withdrawalService.getAgreementForWithdrawal(
      agreementNumber,
      userUnitId
    );

    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Error fetching agreement for withdrawal:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/withdrawals/create
 * Create a new withdrawal
 */
router.post('/create', authenticateToken, async (req, res) => {
  try {
    const result = await withdrawalService.createWithdrawal(req.body, req.user);

    res.json({
      success: true,
      data: result.data
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/withdrawals/history
 * Search withdrawal history
 */
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const { agreementNumber, withdrawalDate, page = 1, limit = 100 } = req.query;
    const userUnitId = req.user.unitId; // Get user's current unit ID

    const filters = {};
    if (agreementNumber) filters.agreementNumber = agreementNumber;
    if (withdrawalDate) filters.withdrawalDate = withdrawalDate;

    const result = await withdrawalService.searchWithdrawals(
      filters,
      userUnitId,
      parseInt(page),
      parseInt(limit)
    );

    res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('Error fetching withdrawal history:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;

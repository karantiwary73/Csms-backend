const express = require('express');
const router = express.Router();
const authenticateToken = require('./authenticateToken');
const moneyTransferService = require('./moneyTransferService');

/**
 * POST /api/money-transfers/create
 * Create a new money transfer
 */
router.post('/create', authenticateToken, async (req, res) => {
  try {
    const result = await moneyTransferService.createMoneyTransfer(req.body, req.user);

    res.json({
      success: true,
      data: result.data
    });
  } catch (error) {
    console.error('Error creating money transfer:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/money-transfers/history
 * Search money transfer history
 */
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const { fromDate, toDate, type, page = 1, limit = 100 } = req.query;
    const userUnitId = req.user.unitId;

    const filters = {};
    if (fromDate) filters.fromDate = fromDate;
    if (toDate) filters.toDate = toDate;
    if (type) filters.type = type;

    const result = await moneyTransferService.searchMoneyTransfers(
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
    console.error('Error fetching money transfer history:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;

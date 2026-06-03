const express = require('express');
const router = express.Router();
const authenticateToken = require('./authenticateToken');
const expenditureService = require('./expenditureService');

/**
 * POST /api/expenditures/create
 * Create a new expenditure voucher
 */
router.post('/create', authenticateToken, async (req, res) => {
  try {
    const result = await expenditureService.createExpenditure(req.body, req.user);

    res.json({
      success: true,
      data: result.data
    });
  } catch (error) {
    console.error('Error creating expenditure:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/expenditures/history
 * Search expenditure history
 */
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const { fromDate, toDate, expenseType, page = 1, limit = 100 } = req.query;
    const userUnitId = req.user.unitId;

    const filters = {};
    if (fromDate) filters.fromDate = fromDate;
    if (toDate) filters.toDate = toDate;
    if (expenseType) filters.expenseType = expenseType;

    const result = await expenditureService.searchExpenditures(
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
    console.error('Error fetching expenditure history:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;

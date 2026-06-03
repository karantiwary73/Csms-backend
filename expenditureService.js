const Expenditure = require('./expenditure');

/**
 * Create a new expenditure voucher
 */
async function createExpenditure(data, user) {
  try {
    const expenditure = new Expenditure({
      expenseId: data.expenseId,
      unitId: user.unitId, // Filter by unit, not organization
      expenseType: data.expenseType,
      expenseDate: new Date(data.expenseDate),
      expenseDescription: data.expenseDescription,
      paymentMode: data.paymentMode,
      paymentApproval: data.paymentApproval,
      paidTo: data.paidTo,
      amount: parseFloat(data.amount)
    });

    await expenditure.save();
    return {
      success: true,
      data: expenditure
    };
  } catch (error) {
    throw error;
  }
}

/**
 * Search expenditure history with filters - ONLY by unitId
 */
async function searchExpenditures(filters, userUnitId, page = 1, limit = 100) {
  try {
    const query = {};
    
    // Filter by unit ONLY (not organization)
    if (userUnitId) {
      query.unitId = userUnitId;
    }

    // Apply date filters
    if (filters.fromDate || filters.toDate) {
      query.expenseDate = {};
      if (filters.fromDate) {
        const startDate = new Date(filters.fromDate);
        startDate.setHours(0, 0, 0, 0);
        query.expenseDate.$gte = startDate;
      }
      if (filters.toDate) {
        const endDate = new Date(filters.toDate);
        endDate.setHours(23, 59, 59, 999);
        query.expenseDate.$lte = endDate;
      }
    }

    // Filter by expense type
    if (filters.expenseType) {
      query.expenseType = filters.expenseType;
    }

    // Get total count
    const total = await Expenditure.countDocuments(query);

    // Get paginated results
    const expenditures = await Expenditure.find(query)
      .sort({ expenseDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    // Calculate summary
    const allExpenditures = await Expenditure.find(query).lean();
    
    const summary = {
      totalVouchers: allExpenditures.length,
      totalAmount: allExpenditures.reduce((sum, exp) => sum + exp.amount, 0)
    };

    // Calculate amount by expense type
    const amountByType = {};
    
    allExpenditures.forEach(exp => {
      if (!amountByType[exp.expenseType]) {
        amountByType[exp.expenseType] = 0;
      }
      amountByType[exp.expenseType] += exp.amount;
    });

    return {
      data: expenditures,
      summary,
      amountByType,
      pagination: {
        page,
        limit,
        total,
        hasMore: page * limit < total
      }
    };
  } catch (error) {
    throw error;
  }
}

module.exports = {
  createExpenditure,
  searchExpenditures
};

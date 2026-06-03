const MoneyTransfer = require('./moneyTransfer');

/**
 * Generate unique transfer ID
 */
function generateTransferId() {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `MT${timestamp}${random}`;
}

/**
 * Create a new money transfer
 */
async function createMoneyTransfer(data, user) {
  try {
    const transfer = new MoneyTransfer({
      transferId: generateTransferId(),
      date: new Date(data.date),
      type: data.type, // INWARD or OUTWARD
      mode: data.mode,
      amount: parseFloat(data.amount),
      onRequestOf: data.onRequestOf,
      referenceNumber: data.referenceNumber || '',
      createdBy: user.username,
      unitId: user.unitId,
      organizationId: user.organizationId
    });

    await transfer.save();

    return {
      success: true,
      data: transfer
    };
  } catch (error) {
    throw error;
  }
}

/**
 * Search money transfer history with filters
 */
async function searchMoneyTransfers(filters, userUnitId, page = 1, limit = 100) {
  try {
    const query = {};
    
    // Filter by unit
    if (userUnitId) {
      query.unitId = userUnitId;
    }

    // Apply date filters
    if (filters.fromDate || filters.toDate) {
      query.date = {};
      if (filters.fromDate) {
        const startDate = new Date(filters.fromDate);
        startDate.setHours(0, 0, 0, 0);
        query.date.$gte = startDate;
      }
      if (filters.toDate) {
        const endDate = new Date(filters.toDate);
        endDate.setHours(23, 59, 59, 999);
        query.date.$lte = endDate;
      }
    }

    // Filter by type (INWARD/OUTWARD)
    if (filters.type && filters.type !== 'ALL') {
      query.type = filters.type;
    }

    // Get total count
    const total = await MoneyTransfer.countDocuments(query);

    // Get paginated results
    const transfers = await MoneyTransfer.find(query)
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    // Calculate summary
    const allTransfers = await MoneyTransfer.find(query).lean();
    
    const summary = {
      totalCredit: 0,
      totalDebit: 0,
      surplus: 0
    };

    allTransfers.forEach(transfer => {
      if (transfer.type === 'INWARD') {
        summary.totalCredit += transfer.amount;
      } else if (transfer.type === 'OUTWARD') {
        summary.totalDebit += transfer.amount;
      }
    });

    summary.surplus = summary.totalCredit - summary.totalDebit;

    return {
      data: transfers,
      summary,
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
  createMoneyTransfer,
  searchMoneyTransfers
};

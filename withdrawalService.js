const Withdrawal = require('./withdrawal');
const Agreement = require('./agreement');
const { generateWithdrawalId } = require('./idGenerationService');

/**
 * Get agreement details with withdrawal summary
 */
async function getAgreementForWithdrawal(agreementNumber, userUnitId = null) {
  try {
    console.log('🔍 Searching for agreement:', {
      agreementNumber,
      userUnitId
    });

    // Build query to find agreement by number within user's unit
    let agreementQuery = { agreementId: agreementNumber };
    if (userUnitId) {
      agreementQuery.unitId = userUnitId;
    }

    // Find agreement - search by agreementId and unitId
    const agreement = await Agreement.findOne(agreementQuery)
      .populate({
        path: 'reservationId',
        populate: {
          path: 'customerId'
        }
      })
      .lean();

    console.log('📋 Agreement found:', agreement ? 'Yes' : 'No');

    if (!agreement) {
      throw new Error(`Agreement ${agreementNumber} not found in your assigned unit`);
    }

    // Calculate total withdrawn bags
    const withdrawals = await Withdrawal.find({
      agreementId: agreement._id
    }).lean();

    const totalWithdrawn = withdrawals.reduce((sum, w) => sum + w.bagsWithdrawn, 0);
    const remainingBags = agreement.numberOfBags - totalWithdrawn;

    console.log('✅ Withdrawal data prepared:', {
      totalBags: agreement.numberOfBags,
      totalWithdrawn,
      remainingBags
    });

    return {
      agreement,
      totalBags: agreement.numberOfBags,
      totalWithdrawn,
      remainingBags,
      withdrawalHistory: withdrawals.sort((a, b) => b.createdOn - a.createdOn)
    };
  } catch (error) {
    console.error('❌ Error in getAgreementForWithdrawal:', error.message);
    throw error;
  }
}

/**
 * Create a new withdrawal
 */
async function createWithdrawal(data, user) {
  try {
    const { agreementNumber, bagsToWithdraw, dispatchDate, notes } = data;

    // Get agreement details - use unitId instead of organizationId
    const agreementData = await getAgreementForWithdrawal(agreementNumber, user.unitId);
    
    if (agreementData.remainingBags <= 0) {
      throw new Error('No bags remaining for withdrawal');
    }

    if (bagsToWithdraw > agreementData.remainingBags) {
      throw new Error(`Cannot withdraw ${bagsToWithdraw} bags. Only ${agreementData.remainingBags} bags remaining`);
    }

    // Generate withdrawal ID
    const withdrawalId = await generateWithdrawalId(user.organizationId);

    // Create withdrawal record
    const withdrawal = new Withdrawal({
      withdrawalId,
      agreementId: agreementData.agreement._id,
      lotNumber: agreementData.agreement.lotNumber,
      bagsBeforeWithdrawal: agreementData.remainingBags,
      bagsWithdrawn: bagsToWithdraw,
      bagsRemaining: agreementData.remainingBags - bagsToWithdraw,
      dispatchDate: new Date(dispatchDate),
      notes: notes || '',
      createdBy: user.name || user.username,
      organizationId: user.organizationId
    });

    await withdrawal.save();

    return {
      success: true,
      data: withdrawal
    };
  } catch (error) {
    throw error;
  }
}

/**
 * Search withdrawal history
 */
async function searchWithdrawals(filters, userUnitId = null, page = 1, limit = 100) {
  try {
    const query = {};
    
    // Build agreement query for unit filtering
    let agreementQuery = {};
    if (userUnitId) {
      agreementQuery.unitId = userUnitId;
    }

    // Apply filters
    if (filters.agreementNumber) {
      agreementQuery.agreementId = filters.agreementNumber;
      
      const agreement = await Agreement.findOne(agreementQuery);
      if (agreement) {
        query.agreementId = agreement._id;
      } else {
        // No matching agreement, return empty results
        return {
          data: [],
          summary: {
            todayWithdrawal: 0,
            totalWithdrawal: 0,
            totalRemaining: 0
          },
          pagination: {
            page: 1,
            limit,
            total: 0,
            hasMore: false
          }
        };
      }
    } else if (userUnitId) {
      // If no specific agreement filter, get all agreements in this unit
      const agreements = await Agreement.find(agreementQuery).select('_id');
      const agreementIds = agreements.map(a => a._id);
      query.agreementId = { $in: agreementIds };
    }

    if (filters.withdrawalDate) {
      const startDate = new Date(filters.withdrawalDate);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(filters.withdrawalDate);
      endDate.setHours(23, 59, 59, 999);
      query.createdOn = { $gte: startDate, $lte: endDate };
    }

    // Get total count
    const total = await Withdrawal.countDocuments(query);

    // Get paginated results
    const withdrawals = await Withdrawal.find(query)
      .populate({
        path: 'agreementId',
        select: 'agreementId lotNumber numberOfBags weightInQuintal charges reservationId',
        populate: {
          path: 'reservationId',
          select: 'reservationNumber customerId',
          populate: {
            path: 'customerId',
            select: 'customerName fatherName mobile addressLine1 addressLine2 district'
          }
        }
      })
      .sort({ createdOn: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    // Calculate summary
    const allWithdrawals = await Withdrawal.find(query).lean();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const todayWithdrawals = allWithdrawals.filter(w => 
      w.createdOn >= todayStart && w.createdOn <= todayEnd
    );

    const summary = {
      todayWithdrawal: todayWithdrawals.reduce((sum, w) => sum + w.bagsWithdrawn, 0),
      totalWithdrawal: allWithdrawals.reduce((sum, w) => sum + w.bagsWithdrawn, 0),
      totalRemaining: allWithdrawals.reduce((sum, w) => sum + w.bagsRemaining, 0)
    };

    return {
      data: withdrawals,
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
  getAgreementForWithdrawal,
  createWithdrawal,
  searchWithdrawals
};

/**
 * Rebate Service
 * 
 * Business logic for rebate management
 */

const Rebate = require('./rebate');
const Agreement = require('./agreement');
const Reservation = require('./reservation');
const Customer = require('./customer');
const mongoose = require('mongoose');

/**
 * Calculate rebate details based on input
 */
function calculateRebate(agreement, rebateInput) {
  const { rebateAmount, rebatePerQuintalRate, rebateType } = rebateInput;
  
  // Get current charges (use due amounts to account for what's already paid)
  const originalStorageCharge = agreement.charges.totalStorageCharge || 0;
  const advancePaid = agreement.charges.advanceStorageChargesPaid || 0;
  const handlingCharge = agreement.charges.handlingChargeDue || 0;
  const bagCharges = (agreement.charges.bagChargeTotal || 0) - (agreement.charges.bagChargePaid || 0);
  const dueStorageCharge = agreement.charges.dueStorageCharge || (originalStorageCharge - advancePaid);
  const originalPayableAmount = dueStorageCharge + handlingCharge + bagCharges;
  
  let finalRebateAmount = 0;
  let rebatedStorageCharge = dueStorageCharge;
  
  if (rebateType === 'amount') {
    // Direct rebate amount
    finalRebateAmount = rebateAmount;
    rebatedStorageCharge = Math.max(0, dueStorageCharge - rebateAmount);
  } else if (rebateType === 'rate') {
    // Rebate based on per quintal rate (rebatePerQuintalRate is the NEW rate, not discount)
    const weightInQuintal = agreement.weightInQuintal || 0;
    
    // Calculate original rate per quintal
    const originalRatePerQuintal = originalStorageCharge / weightInQuintal;
    
    // rebatePerQuintalRate is the NEW rate per quintal
    const newRatePerQuintal = rebatePerQuintalRate;
    
    // Calculate discount amount per quintal
    const discountPerQuintal = Math.max(0, originalRatePerQuintal - newRatePerQuintal);
    finalRebateAmount = discountPerQuintal * weightInQuintal;
    
    // Apply rebate to due storage charge
    rebatedStorageCharge = Math.max(0, dueStorageCharge - finalRebateAmount);
    
    console.log('🔍 DEBUG - Per Quintal Rate Calculation:');
    console.log(`   - Original Storage Charge: ₹${originalStorageCharge}`);
    console.log(`   - Weight in Quintal: ${weightInQuintal}`);
    console.log(`   - Original Rate Per Quintal: ₹${originalRatePerQuintal}`);
    console.log(`   - New Rate Per Quintal: ₹${newRatePerQuintal}`);
    console.log(`   - Discount Per Quintal: ₹${discountPerQuintal}`);
    console.log(`   - Final Rebate Amount (discount): ₹${finalRebateAmount}`);
    console.log(`   - Rebated Storage Charge (new charge): ₹${rebatedStorageCharge}`);
  }
  
  // Calculate net payable (rebate only applies to storage charges)
  const netPayableAfterRebate = rebatedStorageCharge + handlingCharge + bagCharges;
  
  return {
    originalPayableAmount,
    rebateAmount: finalRebateAmount,
    rebatedStorageCharge,
    netPayableAfterRebate,
    handlingCharge,
    bagCharges,
    originalStorageCharge
  };
}

/**
 * Issue a rebate for an agreement (with unit access check)
 */
async function issueRebate(agreementId, rebateData, userName, userUnitId = null) {
  try {
    // Get agreement
    const agreement = await Agreement.findById(agreementId);
    if (!agreement) {
      throw new Error('Agreement not found');
    }
    
    // Check if user has access to this agreement's unit
    if (userUnitId && agreement.unitId.toString() !== userUnitId.toString()) {
      throw new Error('Access denied: Agreement belongs to a different unit');
    }
    
    // Check if agreement already has an active rebate
    const existingRebate = await Rebate.findOne({
      agreementId: agreementId,
      status: 'active'
    });
    
    if (existingRebate) {
      throw new Error('Agreement already has an active rebate. Cancel existing rebate first.');
    }
    
    // Calculate rebate details
    const rebateCalculation = calculateRebate(agreement, rebateData);
    
    // Validate rebate amount
    if (rebateCalculation.rebateAmount <= 0) {
      throw new Error('Rebate amount must be greater than zero');
    }
    
    if (rebateCalculation.rebateAmount > rebateCalculation.originalPayableAmount) {
      throw new Error('Rebate amount cannot exceed original payable amount');
    }
    
    if (rebateCalculation.netPayableAfterRebate < 0) {
      throw new Error('Net payable amount cannot be negative');
    }
    
    // Create rebate record
    const rebate = new Rebate({
      agreementId: agreementId,
      agreementNumber: agreement.agreementId,
      originalPayableAmount: rebateCalculation.originalPayableAmount,
      rebateAmount: rebateCalculation.rebateAmount,
      rebatePerQuintalRate: rebateData.rebatePerQuintalRate || null,
      rebatedStorageCharge: rebateCalculation.rebatedStorageCharge,
      netPayableAfterRebate: rebateCalculation.netPayableAfterRebate,
      rebateReason: rebateData.rebateReason || '',
      rebateType: rebateData.rebateType,
      issuedBy: userName,
      issuedOn: new Date(),
      status: 'active'
    });
    
    await rebate.save();
    
    // Update agreement's net payable amount
    agreement.netPayableAmount = rebateCalculation.netPayableAfterRebate;
    agreement.updatedBy = userName;
    agreement.updatedDate = new Date();
    
    await agreement.save();
    
    console.log('✅ Rebate issued successfully:');
    console.log(`   - Agreement: ${agreement.agreementId}`);
    console.log(`   - Original Payable: ₹${rebateCalculation.originalPayableAmount}`);
    console.log(`   - Rebate Amount: ₹${rebateCalculation.rebateAmount}`);
    console.log(`   - Net Payable: ₹${rebateCalculation.netPayableAfterRebate}`);
    
    return rebate;
    
  } catch (error) {
    console.error('❌ Error issuing rebate:', error.message);
    throw error;
  }
}

/**
 * Get rebate history for an agreement
 */
async function getRebateHistory(agreementId) {
  try {
    const rebates = await Rebate.find({ agreementId })
      .sort({ issuedOn: -1 })
      .lean();
    
    return rebates;
  } catch (error) {
    console.error('❌ Error fetching rebate history:', error.message);
    throw error;
  }
}

/**
 * Get all rebates with optional filtering and unit restriction
 */
async function getAllRebates(filters = {}, page = 1, limit = 50, userUnitId = null) {
  try {
    const User = require('./user');
    
    const query = { status: 'active' };
    
    // Add filters
    if (filters.agreementNumber) {
      query.agreementNumber = filters.agreementNumber;
    }
    
    if (filters.dateFrom || filters.dateTo) {
      query.issuedOn = {};
      if (filters.dateFrom) {
        query.issuedOn.$gte = new Date(filters.dateFrom);
      }
      if (filters.dateTo) {
        const toDate = new Date(filters.dateTo);
        toDate.setDate(toDate.getDate() + 1);
        query.issuedOn.$lte = toDate;
      }
    }
    
    // Get total count
    const totalCount = await Rebate.countDocuments(query);
    
    // Get rebates with pagination and populate agreement to check unitId
    const skip = (page - 1) * limit;
    let rebatesQuery = Rebate.find(query)
      .populate({
        path: 'agreementId',
        select: 'agreementId lotNumber weightInQuintal numberOfBags reservationId unitId',
        populate: {
          path: 'reservationId',
          select: 'customerId',
          populate: {
            path: 'customerId',
            select: 'customerName'
          }
        }
      })
      .sort({ issuedOn: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .lean();
    
    const allRebates = await rebatesQuery;
    
    // Filter by user's unit if userUnitId is provided
    let rebates = allRebates;
    if (userUnitId) {
      rebates = allRebates.filter(rebate => 
        rebate.agreementId && 
        rebate.agreementId.unitId && 
        rebate.agreementId.unitId.toString() === userUnitId.toString()
      );
    }
    
    // Enhance rebates with user names
    // For old rebates that have email in issuedBy, look up the user
    const enhancedRebates = await Promise.all(rebates.map(async (rebate) => {
      // Check if issuedBy looks like an email
      if (rebate.issuedBy && rebate.issuedBy.includes('@')) {
        try {
          const user = await User.findOne({ email: rebate.issuedBy }).select('name').lean();
          if (user) {
            rebate.issuedByName = user.name;
          } else {
            rebate.issuedByName = rebate.issuedBy; // Fallback to email if user not found
          }
        } catch (err) {
          console.error('Error looking up user:', err);
          rebate.issuedByName = rebate.issuedBy; // Fallback to email on error
        }
      } else {
        // Already a name, use as is
        rebate.issuedByName = rebate.issuedBy;
      }
      
      // Same for cancelledBy if exists
      if (rebate.cancelledBy && rebate.cancelledBy.includes('@')) {
        try {
          const user = await User.findOne({ email: rebate.cancelledBy }).select('name').lean();
          if (user) {
            rebate.cancelledByName = user.name;
          } else {
            rebate.cancelledByName = rebate.cancelledBy;
          }
        } catch (err) {
          console.error('Error looking up cancelled by user:', err);
          rebate.cancelledByName = rebate.cancelledBy;
        }
      } else if (rebate.cancelledBy) {
        rebate.cancelledByName = rebate.cancelledBy;
      }
      
      return rebate;
    }));
    
    // Calculate summary for user's unit only
    let summaryRebates = allRebates;
    if (userUnitId) {
      summaryRebates = allRebates.filter(rebate => 
        rebate.agreementId && 
        rebate.agreementId.unitId && 
        rebate.agreementId.unitId.toString() === userUnitId.toString()
      );
    }
    
    const totalRebatesIssued = summaryRebates.length;
    const totalRebateAmount = summaryRebates.reduce((sum, rebate) => sum + rebate.rebateAmount, 0);
    
    return {
      data: enhancedRebates,
      summary: {
        totalRebatesIssued,
        totalRebateAmount
      },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: enhancedRebates.length, // Use filtered count
        hasMore: skip + enhancedRebates.length < totalRebatesIssued
      }
    };
  } catch (error) {
    console.error('❌ Error fetching rebates:', error.message);
    throw error;
  }
}

/**
 * Cancel a rebate
 */
async function cancelRebate(rebateId, cancellationReason, userName) {
  try {
    // Get rebate
    const rebate = await Rebate.findById(rebateId);
    if (!rebate) {
      throw new Error('Rebate not found');
    }
    
    if (rebate.status !== 'active') {
      throw new Error('Only active rebates can be cancelled');
    }
    
    // Get agreement
    const agreement = await Agreement.findById(rebate.agreementId);
    if (!agreement) {
      throw new Error('Associated agreement not found');
    }
    
    // Cancel rebate
    rebate.status = 'cancelled';
    rebate.cancelledBy = userName;
    rebate.cancelledOn = new Date();
    rebate.cancellationReason = cancellationReason;
    
    await rebate.save();
    
    // Restore original payable amount in agreement
    agreement.netPayableAmount = rebate.originalPayableAmount;
    agreement.updatedBy = userName;
    agreement.updatedDate = new Date();
    
    await agreement.save();
    
    console.log('✅ Rebate cancelled successfully:');
    console.log(`   - Rebate ID: ${rebateId}`);
    console.log(`   - Agreement: ${agreement.agreementId}`);
    console.log(`   - Restored Amount: ₹${rebate.originalPayableAmount}`);
    
    return rebate;
    
  } catch (error) {
    console.error('❌ Error cancelling rebate:', error.message);
    throw error;
  }
}

/**
 * Get rebate calculation preview (without saving) with unit access check
 */
async function previewRebateCalculation(agreementId, rebateInput, userUnitId = null) {
  try {
    const agreement = await Agreement.findById(agreementId);
    if (!agreement) {
      throw new Error('Agreement not found');
    }
    
    // Check if user has access to this agreement's unit
    if (userUnitId && agreement.unitId.toString() !== userUnitId.toString()) {
      throw new Error('Access denied: Agreement belongs to a different unit');
    }
    
    const calculation = calculateRebate(agreement, rebateInput);
    
    return {
      agreement: {
        agreementId: agreement.agreementId,
        lotNumber: agreement.lotNumber,
        weightInQuintal: agreement.weightInQuintal,
        numberOfBags: agreement.numberOfBags
      },
      calculation
    };
  } catch (error) {
    console.error('❌ Error previewing rebate calculation:', error.message);
    throw error;
  }
}

module.exports = {
  issueRebate,
  getRebateHistory,
  getAllRebates,
  cancelRebate,
  previewRebateCalculation,
  calculateRebate
};
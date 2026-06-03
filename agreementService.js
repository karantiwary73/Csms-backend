/**
 * Agreement Service
 * 
 * Business logic for agreement management with sequential numbering
 */

const Agreement = require('./agreement');
const StorageAllocation = require('./storageAllocation');
const StorageTransfer = require('./storageTransfer');
const Reservation = require('./reservation');
const Customer = require('./customer');
const SequenceCounter = require('./sequenceCounter');
const productService = require('./productService');
const mongoose = require('mongoose');

/**
 * Generate sequential agreement number per unit within a transaction session
 * @param {ObjectId} unitId - The unit ID
 * @param {ClientSession} session - MongoDB transaction session (optional)
 */
async function generateAgreementNumber(unitId, session = null) {
  try {
    // Use per-unit sequence counter to ensure each unit starts from 1
    const options = { 
      returnDocument: 'after', 
      upsert: true,
      setDefaultsOnInsert: true
    };
    
    // Add session to options if provided (for transaction support)
    if (session) {
      options.session = session;
    }
    
    const counter = await SequenceCounter.findOneAndUpdate(
      { 
        organizationId: new mongoose.Types.ObjectId(unitId), // Use unitId as organizationId for per-unit counting
        entityType: 'AGREEMENT'
      },
      { 
        $inc: { currentSequence: 1 } 
      },
      options
    );

    return counter.currentSequence;
  } catch (error) {
    console.error('❌ Error generating agreement number:', error.message);
    throw error;
  }
}

/**
 * Generate lot number based on agreement number and number of bags
 */
function generateLotNumber(agreementNumber, numberOfBags) {
  try {
    // Format: agreementNumber/numberOfBags (e.g., "1/25", "2/30")
    return `${agreementNumber}/${numberOfBags}`;
  } catch (error) {
    console.error('❌ Error generating lot number:', error.message);
    throw error;
  }
}

/**
 * Create new agreement from reservation with sequential numbering
 * Uses MongoDB transactions to ensure atomicity - sequence number only increments if agreement is successfully created
 * Falls back to non-transactional mode if transactions are not supported
 */
async function createAgreement(reservationNumber, agreementData, userId, userName, unitId) {
  // Check if transactions are supported
  let useTransactions = true;
  let session = null;
  
  try {
    session = await mongoose.startSession();
    // Test if transactions are available
    session.startTransaction();
  } catch (error) {
    console.warn('⚠️  Transactions not supported, using fallback mode (may have number gaps)');
    useTransactions = false;
    if (session) {
      session.endSession();
      session = null;
    }
  }
  
  try {
    if (useTransactions) {
      console.log('🔄 Starting agreement creation transaction...');
    }

    // Fetch reservation by reservationNumber AND unitId to ensure unit-specific data
    const reservationQuery = Reservation.findOne({ reservationNumber, unitId }).populate('customerId');
    const reservation = useTransactions ? await reservationQuery.session(session) : await reservationQuery;
      
    if (!reservation) {
      throw new Error('Reservation not found for this unit');
    }

    // Get product details for rate information
    const product = await productService.getProductByName(agreementData.product);
    if (!product) {
      throw new Error(`Product not found: ${agreementData.product}`);
    }

    // Calculate charges automatically using Product service
    const calculatedCharges = await productService.calculateAgreementCharges(
      agreementData.product,
      agreementData.weightInQuintal,
      agreementData.numberOfBags,
      agreementData.charges?.bagChargeTotal || 0,
      agreementData.charges?.advanceStorageChargesPaid || 0,
      agreementData.charges?.handlingChargePaid || 0,
      agreementData.charges?.bagChargePaid || 0
    );

    // Generate sequential agreement number within transaction (if supported)
    // If anything fails after this, the transaction will rollback and the number won't be consumed
    const agreementNumber = await generateAgreementNumber(reservation.unitId, session);
    const lotNumber = generateLotNumber(agreementNumber, agreementData.numberOfBags);

    console.log(`📝 Generated agreement number ${agreementNumber}${useTransactions ? ' within transaction' : ''}`);

    // Create agreement with sequential numbering per unit
    const agreement = new Agreement({
      agreementId: agreementNumber.toString(), // Sequential number per unit (1, 2, 3, etc.)
      unitId: reservation.unitId, // Store unit reference for per-unit numbering
      reservationId: reservation._id, // Store MongoDB ObjectId reference
      agreementDate: agreementData.agreementDate,
      product: agreementData.product,
      ratePerQuintal: product.ratePerQuintal, // Use product's fixed rate
      weightInQuintal: agreementData.weightInQuintal,
      numberOfBags: agreementData.numberOfBags,
      lotNumber: lotNumber, // Format: agreementNumber/numberOfBags (e.g., "1/25")
      notes: agreementData.notes || '',
      charges: calculatedCharges, // Use calculated charges
      createdBy: userName,
      createdOn: new Date()
      // Don't set updatedBy and updatedDate on creation - only on actual updates
    });

    // Save agreement within transaction (if supported)
    if (useTransactions) {
      await agreement.save({ session });
      // Commit transaction - both sequence increment and agreement creation succeed together
      await session.commitTransaction();
      console.log('✅ Transaction committed successfully');
    } else {
      await agreement.save();
    }

    console.log('✅ Agreement created with per-unit sequential numbering:');
    console.log(`   - Unit: ${reservation.unitId}`);
    console.log(`   - Agreement Number: ${agreementNumber} (Unit-specific)`);
    console.log(`   - Lot Number: ${lotNumber}`);
    console.log(`   - Product: ${agreementData.product} (₹${product.ratePerQuintal}/quintal)`);
    console.log(`   - Weight: ${agreementData.weightInQuintal} quintals`);
    console.log(`   - Bags: ${agreementData.numberOfBags}`);
    console.log(`   - Total Storage Charge: ₹${calculatedCharges.totalStorageCharge}`);
    console.log(`   - Total Handling Charge: ₹${calculatedCharges.handlingChargeTotal}`);
    console.log(`   - Total Payable: ₹${calculatedCharges.totalPayable}`);
    
    return agreement;
  } catch (error) {
    // Abort transaction on any error - sequence counter will rollback (if transactions supported)
    if (useTransactions && session) {
      await session.abortTransaction();
      console.error('❌ Transaction aborted - agreement number not consumed');
    }
    console.error('❌ Error creating agreement:', error.message);
    throw error;
  } finally {
    // End session
    if (session) {
      session.endSession();
    }
  }
}

/**
 * Get existing agreements for a reservation by reservation number and unitId
 */
async function getExistingAgreements(reservationNumber, unitId) {
  try {
    // First find the reservation by reservationNumber AND unitId to ensure unit-specific data
    const reservation = await Reservation.findOne({ reservationNumber, unitId });
    if (!reservation) {
      throw new Error('Reservation not found for this unit');
    }

    // Then find agreements by the reservation's MongoDB _id
    const agreements = await Agreement.find({ reservationId: reservation._id })
      .select('agreementId agreementDate lotNumber weightInQuintal charges.advanceStorageChargesPaid')
      .sort({ agreementDate: -1, createdAt: -1, _id: -1 });

    return agreements;
  } catch (error) {
    console.error('❌ Error fetching existing agreements:', error.message);
    throw error;
  }
}

/**
 * Search and filter agreements
 */
async function searchAgreements(filters, page = 1, limit = 100, includeUnitSummary = false) {
  try {
    const query = {};

    // Build filter query
    if (filters.agreementNumber) {
      query.agreementId = filters.agreementNumber; // Exact match instead of regex
    }

    if (filters.dateFrom || filters.dateTo) {
      query.agreementDate = {};
      if (filters.dateFrom) {
        query.agreementDate.$gte = new Date(filters.dateFrom);
      }
      if (filters.dateTo) {
        const toDate = new Date(filters.dateTo);
        toDate.setDate(toDate.getDate() + 1);
        query.agreementDate.$lt = toDate;
      }
    }

    // Handle unit-based filtering
    let reservationQuery = {};
    
    // Unit-based filtering: filter by agreement's unitId directly
    if (filters.unitId) {
      query.unitId = new mongoose.Types.ObjectId(filters.unitId);
      console.log('🔍 Filtering agreements by unit (direct):', filters.unitId);
    }

    // Customer-based filters (need to query through reservation -> customer)
    let customerQuery = {};
    if (filters.customerName) {
      customerQuery.customerName = { $regex: filters.customerName, $options: 'i' };
    }
    if (filters.mobile) {
      customerQuery.mobile = { $regex: filters.mobile, $options: 'i' };
    }
    if (filters.village) {
      customerQuery.addressLine1 = { $regex: filters.village, $options: 'i' };
    }
    if (filters.postOffice) {
      customerQuery.addressLine2 = { $regex: filters.postOffice, $options: 'i' };
    }
    if (filters.city) {
      customerQuery.city = { $regex: filters.city, $options: 'i' };
    }
    if (filters.district) {
      customerQuery.district = { $regex: filters.district, $options: 'i' };
    }

    // If we have customer filters, we need to find matching reservations first
    let reservationIds = null;
    if (Object.keys(customerQuery).length > 0) {
      console.log('🔍 Finding reservations with customer filters:', { customerQuery });
      
      // First find customers matching the criteria
      const customers = await Customer.find(customerQuery).select('_id');
      const customerIds = customers.map(c => c._id);
      console.log(`🔍 Found ${customerIds.length} matching customers`);
      
      if (customerIds.length === 0) {
        // No customers match, so no agreements will match
        return {
          data: [],
          summary: {
            totalAgreements: 0,
            totalBags: 0,
            totalQuintals: 0,
            totalPaldariCost: 0,
            totalPaldariPaid: 0,
            totalPaldariDues: 0,
            totalAmount: 0
          },
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            hasMore: false
          }
        };
      }
      
      // Find reservations for these customers
      const reservations = await Reservation.find({ customerId: { $in: customerIds } }).select('_id');
      reservationIds = reservations.map(r => r._id);
      console.log(`🔍 Found ${reservationIds.length} matching reservations`);
      
      if (reservationIds.length === 0) {
        // No reservations match, so no agreements will match
        return {
          data: [],
          summary: {
            totalAgreements: 0,
            totalBags: 0,
            totalQuintals: 0,
            totalPaldariCost: 0,
            totalPaldariPaid: 0,
            totalPaldariDues: 0,
            totalAmount: 0
          },
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: 0,
            hasMore: false
          }
        };
      }

      // Add reservation filter to agreement query
      query.reservationId = { $in: reservationIds };
    }

    // Get total count
    const totalCount = await Agreement.countDocuments(query);

    // Fetch agreements with pagination
    const skip = (page - 1) * limit;
    
    // First get all matching agreements to sort them properly
    const allMatchingAgreements = await Agreement.find(query)
      .populate('reservationId');
    
    // Sort by creation date in descending order (newest first)
    allMatchingAgreements.sort((a, b) => {
      // Sort by creation date (newest first) - using createdOn field from Agreement model
      const dateComparison = new Date(b.createdOn) - new Date(a.createdOn);
      if (dateComparison !== 0) return dateComparison;
      
      // If creation dates are the same, sort by agreement ID numerically (descending)
      const aNum = parseInt(a.agreementId) || 0;
      const bNum = parseInt(b.agreementId) || 0;
      return bNum - aNum; // Descending order (newest/highest first)
    });
    
    // Apply pagination after sorting
    const agreements = allMatchingAgreements.slice(skip, skip + parseInt(limit));

    // Enrich with customer details using proper field names from models
    const enrichedAgreements = await Promise.all(
      agreements.map(async (agreement) => {
        const customer = await Customer.findById(agreement.reservationId.customerId);
        const agreementObj = agreement.toObject();
        
        // Remove the populated reservationId to avoid object rendering issues
        delete agreementObj.reservationId;
        
        return {
          ...agreementObj,
          // Add customer fields with their actual model field names
          customerName: customer?.customerName,
          fatherName: customer?.fatherName,
          mobile: customer?.mobile,
          altMobile: customer?.altMobile,
          email: customer?.email,
          addressLine1: customer?.addressLine1,
          addressLine2: customer?.addressLine2,
          city: customer?.city,
          district: customer?.district,
          state: customer?.state,
          pinCode: customer?.pinCode,
          // Add customer quantity/rate fields
          reservedQuintal: customer?.reservedQuintal,
          reservationRate: customer?.reservationRate,
          reservationFee: customer?.reservationFee,
          // Add reservation fields (extracted from populated data)
          reservationNumber: agreement.reservationId.reservationNumber,
          date: agreement.reservationId.date,
          expectedArrivalDate: agreement.reservationId.expectedArrivalDate,
          unitId: agreement.reservationId.unitId,
          // Flatten charge fields for easier frontend access
          totalStorageCharge: agreement.charges?.totalStorageCharge || 0,
          advanceStorageChargesPaid: agreement.charges?.advanceStorageChargesPaid || 0,
          dueStorageCharge: agreement.charges?.dueStorageCharge || 0,
          handlingChargeTotal: agreement.charges?.handlingChargeTotal || 0,
          handlingChargePaid: agreement.charges?.handlingChargePaid || 0,
          handlingChargeDue: agreement.charges?.handlingChargeDue || 0,
          bagChargeTotal: agreement.charges?.bagChargeTotal || 0,
          bagChargePaid: agreement.charges?.bagChargePaid || 0,
          bagChargeDue: agreement.charges?.bagChargeDue || 0,
          totalPayable: agreement.charges?.totalPayable || 0,
          totalPaid: agreement.charges?.totalPaid || 0,
          totalDue: agreement.charges?.totalDue || 0,
          // Calculate total amount from agreement charges
          totalAmount: (agreement.charges?.totalPayable || 0)
        };
      })
    );

    // Calculate summary
    const allAgreements = await Agreement.find(query).populate('reservationId');
    let totalBags = 0;
    let totalQuintals = 0;
    let totalPaldariCost = 0;
    let totalPaldariPaid = 0;
    let totalPaldariDues = 0;
    let totalAmount = 0;

    // For overview, calculate per-unit summaries
    let unitSummaries = {};
    
    if (includeUnitSummary) {
      allAgreements.forEach(agreement => {
        const unitId = agreement.reservationId?.unitId?.toString();
        if (!unitSummaries[unitId]) {
          unitSummaries[unitId] = {
            totalAgreements: 0,
            totalBags: 0,
            totalQuintals: 0,
            totalPaldariCost: 0,
            totalPaldariPaid: 0,
            totalPaldariDues: 0,
            totalAmount: 0
          };
        }
        
        unitSummaries[unitId].totalAgreements += 1;
        unitSummaries[unitId].totalBags += agreement.numberOfBags || 0;
        unitSummaries[unitId].totalQuintals += agreement.weightInQuintal || 0;
        unitSummaries[unitId].totalPaldariCost += agreement.charges.handlingChargeTotal || 0;
        unitSummaries[unitId].totalPaldariPaid += agreement.charges.handlingChargePaid || 0;
        unitSummaries[unitId].totalPaldariDues += agreement.charges.handlingChargeDue || 0;
        
        // Calculate net amount due for this agreement
        const agreementPayable = (agreement.charges.totalStorageCharge || 0) + 
                                (agreement.charges.handlingChargeTotal || 0) + 
                                (agreement.charges.bagChargeTotal || 0);
        const agreementPaid = (agreement.charges.advanceStorageChargesPaid || 0) + 
                             (agreement.charges.handlingChargePaid || 0) + 
                             (agreement.charges.bagChargePaid || 0);
        unitSummaries[unitId].totalAmount = (unitSummaries[unitId].totalAmount || 0) + 
                                           (agreementPayable - agreementPaid); // Net amount due
      });
    } else {
      // Regular summary for history page
      allAgreements.forEach(agreement => {
        totalBags += agreement.numberOfBags || 0;
        totalQuintals += agreement.weightInQuintal || 0;
        totalPaldariCost += agreement.charges.handlingChargeTotal || 0;
        totalPaldariPaid += agreement.charges.handlingChargePaid || 0;
        totalPaldariDues += agreement.charges.handlingChargeDue || 0;
        
        // Calculate net amount due (total charges - total paid)
        const agreementPayable = (agreement.charges.totalStorageCharge || 0) + 
                                (agreement.charges.handlingChargeTotal || 0) + 
                                (agreement.charges.bagChargeTotal || 0);
        const agreementPaid = (agreement.charges.advanceStorageChargesPaid || 0) + 
                             (agreement.charges.handlingChargePaid || 0) + 
                             (agreement.charges.bagChargePaid || 0);
        totalAmount += (agreementPayable - agreementPaid); // Net amount due
      });
    }

    const summary = includeUnitSummary ? unitSummaries : {
      totalAgreements: totalCount,
      totalBags,
      totalQuintals,
      totalPaldariCost,
      totalPaldariPaid,
      totalPaldariDues,
      totalAmount
    };

    return {
      data: enrichedAgreements,
      summary,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: totalCount,
        hasMore: skip + agreements.length < totalCount
      }
    };
  } catch (error) {
    console.error('❌ Error searching agreements:', error.message);
    throw error;
  }
}

/**
 * Get agreement by ID
 */
async function getAgreementById(agreementId) {
  try {
    const agreement = await Agreement.findById(agreementId)
      .populate('reservationId');

    if (!agreement) {
      throw new Error('Agreement not found');
    }

    const customer = await Customer.findById(agreement.reservationId.customerId);
    const agreementObj = agreement.toObject();
    
    // Remove the populated reservationId to avoid object rendering issues
    delete agreementObj.reservationId;

    const result = {
      ...agreementObj,
      // Add customer fields with their actual model field names
      customerName: customer?.customerName,
      fatherName: customer?.fatherName,
      mobile: customer?.mobile,
      altMobile: customer?.altMobile,
      email: customer?.email,
      addressLine1: customer?.addressLine1,
      addressLine2: customer?.addressLine2,
      city: customer?.city,
      district: customer?.district,
      state: customer?.state,
      pinCode: customer?.pinCode,
      // Add customer quantity/rate fields
      reservedQuintal: customer?.reservedQuintal,
      reservationRate: customer?.reservationRate,
      reservationFee: customer?.reservationFee,
      // Add reservation fields (extracted from populated data)
      reservationNumber: agreement.reservationId.reservationNumber,
      date: agreement.reservationId.date,
      expectedArrivalDate: agreement.reservationId.expectedArrivalDate,
      // Keep charges object intact for PrintAgreementLetter component
      charges: agreement.charges,
      // Also flatten charge fields for easier frontend access (backward compatibility)
      totalStorageCharge: agreement.charges?.totalStorageCharge || 0,
      advanceStorageChargesPaid: agreement.charges?.advanceStorageChargesPaid || 0,
      dueStorageCharge: agreement.charges?.dueStorageCharge || 0,
      handlingChargeTotal: agreement.charges?.handlingChargeTotal || 0,
      handlingChargePaid: agreement.charges?.handlingChargePaid || 0,
      handlingChargeDue: agreement.charges?.handlingChargeDue || 0,
      bagChargeTotal: agreement.charges?.bagChargeTotal || 0,
      bagChargePaid: agreement.charges?.bagChargePaid || 0,
      bagChargeDue: agreement.charges?.bagChargeDue || 0,
      totalPayable: agreement.charges?.totalPayable || 0,
      totalPaid: agreement.charges?.totalPaid || 0,
      totalDue: agreement.charges?.totalDue || 0,
      // Calculate total amount from agreement charges
      totalAmount: (agreement.charges?.totalPayable || 0)
    };

    // Debug logging
    console.log('📋 getAgreementById - Agreement ID:', agreementId);
    console.log('📋 Charges object:', agreement.charges);
    console.log('📋 advanceStorageChargesPaid:', agreement.charges?.advanceStorageChargesPaid);
    console.log('📋 Result charges:', result.charges);

    return result;
  } catch (error) {
    console.error('❌ Error fetching agreement:', error.message);
    throw error;
  }
}

/**
 * Update agreement with recalculated charges
 */
async function updateAgreement(agreementId, updateData, userName) {
  try {
    const agreement = await Agreement.findById(agreementId);
    if (!agreement) {
      throw new Error('Agreement not found');
    }

    // If numberOfBags is being updated, recalculate lot number
    if (updateData.numberOfBags && updateData.numberOfBags !== agreement.numberOfBags) {
      const agreementNumber = agreement.agreementId; // Use existing agreement number
      updateData.lotNumber = generateLotNumber(agreementNumber, updateData.numberOfBags);
      
      console.log('🔢 Lot number recalculated for agreement:', agreementId);
      console.log(`   - Old: ${agreement.lotNumber}`);
      console.log(`   - New: ${updateData.lotNumber}`);
    }

    // If charges are being updated, recalculate them
    if (updateData.charges) {
      // Get current agreement data
      const currentCharges = { ...agreement.charges.toObject(), ...updateData.charges };
      
      // Recalculate charges using Product service
      const recalculatedCharges = productService.recalculateCharges(currentCharges);
      updateData.charges = recalculatedCharges;
      
      console.log('🧮 Charges recalculated for agreement:', agreementId);
      console.log(`   - Total Payable: ₹${recalculatedCharges.totalPayable}`);
      console.log(`   - Total Paid: ₹${recalculatedCharges.totalPaid}`);
      console.log(`   - Total Due: ₹${recalculatedCharges.totalDue}`);
    }

    const updatedAgreement = await Agreement.findByIdAndUpdate(
      agreementId,
      {
        ...updateData,
        updatedBy: userName,
        updatedDate: new Date()
      },
      { returnDocument: 'after' }
    );

    console.log('✅ Agreement updated:', agreementId);
    return updatedAgreement;
  } catch (error) {
    console.error('❌ Error updating agreement:', error.message);
    throw error;
  }
}

/**
 * Add storage allocation with audit logging (AUDIT COMPLIANT)
 * Implements business rule: createdBy/createdOn are immutable, set only on creation
 */
async function addStorageAllocation(agreementId, storageData, userName, isRelocation = false) {
  try {
    console.log('🔧 addStorageAllocation called with:');
    console.log('  - agreementId:', agreementId);
    console.log('  - userName:', userName);
    console.log('  - isRelocation:', isRelocation);
    
    // AUDIT RULE: createdBy and createdOn are set only once on creation
    const allocationData = {
      agreementId: new mongoose.Types.ObjectId(agreementId),
      level1: storageData.level1,
      level2: storageData.level2,
      level3: storageData.level3,
      numberOfBags: storageData.numberOfBags,
      createdBy: userName,        // IMMUTABLE - set only on creation
      createdOn: new Date(),      // IMMUTABLE - set only on creation
      updatedBy: userName,
      updatedDate: new Date(),
      isRelocated: false,         // New allocations are never relocated initially
      relocationStatus: 'active'  // New allocations are always active
    };

    // Note: relocatedBy and relocatedOn are NOT set during creation
    // They will only be set when relocation is completed via completeRelocation()

    console.log('💾 Saving allocation data (AUDIT COMPLIANT):', {
      ...allocationData,
      agreementId: allocationData.agreementId.toString() // Convert ObjectId for logging
    });

    const storage = new StorageAllocation(allocationData);
    await storage.save();

    console.log('✅ Storage allocation saved:', storage._id, isRelocation ? '(during relocation)' : '');
    console.log('📋 Audit trail established:');
    console.log('  - createdBy:', storage.createdBy, '(IMMUTABLE)');
    console.log('  - createdOn:', storage.createdOn, '(IMMUTABLE)');
    console.log('  - isRelocated:', storage.isRelocated, '(will be set to true only once during relocation)');
    
    return storage;
  } catch (error) {
    console.error('❌ Error adding storage allocation:', error.message);
    throw error;
  }
}

/**
 * Complete relocation process - marks allocations as relocated (AUDIT COMPLIANT)
 * This function implements the business rule for relocation audit trail
 */
async function completeRelocation(agreementId, userName) {
  try {
    console.log('✅ Completing relocation for agreement:', agreementId);
    
    // Find allocations that are out for relocation and not yet relocated
    const allocationsToRelocate = await StorageAllocation.find({
      agreementId: new mongoose.Types.ObjectId(agreementId),
      relocationStatus: 'out_for_relocation',
      isRelocated: false // Only relocate allocations that haven't been relocated before
    });
    
    if (allocationsToRelocate.length === 0) {
      throw new Error('No allocations found that are eligible for relocation completion');
    }
    
    // Check for any allocations that are already relocated
    const alreadyRelocated = await StorageAllocation.find({
      agreementId: new mongoose.Types.ObjectId(agreementId),
      isRelocated: true
    });
    
    if (alreadyRelocated.length > 0) {
      throw new Error('Some allocations have already been relocated. Relocation can only be performed once per allocation.');
    }
    
    // Update each allocation following the audit rules
    const updatePromises = allocationsToRelocate.map(async (allocation) => {
      // AUDIT RULE: Set relocation fields using updatedBy/updatedDate
      allocation.updatedBy = userName;
      allocation.updatedDate = new Date();
      allocation.isRelocated = true;
      allocation.relocationStatus = 'relocated';
      
      return allocation.save();
    });
    
    const updatedAllocations = await Promise.all(updatePromises);
    
    console.log('✅ Relocation completed successfully');
    console.log(`   - Allocations marked as relocated: ${updatedAllocations.length}`);
    console.log('   - Audit trail: createdBy/createdOn preserved, updatedBy/updatedDate set for relocation');
    
    return {
      relocatedCount: updatedAllocations.length,
      relocatedAllocations: updatedAllocations
    };
  } catch (error) {
    console.error('❌ Error completing relocation:', error.message);
    throw error;
  }
}

/**
 * Check if relocation is allowed for an agreement (AUDIT COMPLIANT)
 * Implements business rule: relocation can only happen once per allocation
 */
async function checkRelocationEligibility(agreementId) {
  try {
    console.log('🔍 Checking relocation eligibility for agreement:', agreementId);
    
    // Get all allocations for this agreement
    const allAllocations = await StorageAllocation.find({
      agreementId: new mongoose.Types.ObjectId(agreementId)
    });
    
    // Check if any allocations have already been relocated
    const relocatedAllocations = allAllocations.filter(alloc => alloc.isRelocated === true);
    const activeAllocations = allAllocations.filter(alloc => 
      alloc.relocationStatus === 'active' || !alloc.relocationStatus
    );
    
    console.log(`📊 Relocation eligibility check:`);
    console.log(`   - Total allocations: ${allAllocations.length}`);
    console.log(`   - Already relocated: ${relocatedAllocations.length}`);
    console.log(`   - Active allocations: ${activeAllocations.length}`);
    
    if (relocatedAllocations.length > 0) {
      return {
        eligible: false,
        reason: 'AUDIT_VIOLATION',
        message: 'Relocation already completed for some allocations. Each allocation can only be relocated once.',
        relocatedCount: relocatedAllocations.length,
        activeCount: activeAllocations.length
      };
    }
    
    if (activeAllocations.length === 0) {
      return {
        eligible: false,
        reason: 'NO_ACTIVE_ALLOCATIONS',
        message: 'No active allocations found to relocate.',
        relocatedCount: relocatedAllocations.length,
        activeCount: activeAllocations.length
      };
    }
    
    return {
      eligible: true,
      message: 'Relocation is allowed.',
      relocatedCount: relocatedAllocations.length,
      activeCount: activeAllocations.length,
      activeAllocations: activeAllocations
    };
  } catch (error) {
    console.error('❌ Error checking relocation eligibility:', error.message);
    throw error;
  }
}

/**
 * Start relocation process - marks allocations as out for relocation (AUDIT COMPLIANT)
 */
async function startRelocation(agreementId, userName) {
  try {
    console.log('🔄 Starting relocation for agreement:', agreementId);
    
    // AUDIT RULE: Check if relocation is allowed
    const eligibilityCheck = await checkRelocationEligibility(agreementId);
    
    if (!eligibilityCheck.eligible) {
      console.log('❌ Relocation not allowed:', eligibilityCheck.reason);
      throw new Error(eligibilityCheck.message);
    }
    
    const activeAllocations = eligibilityCheck.activeAllocations;
    console.log('📦 Found eligible active allocations:', activeAllocations.length);
    
    // Mark all allocations as out for relocation (preserving audit trail)
    const updatePromises = activeAllocations.map(allocation => {
      // AUDIT RULE: Only update relocationStatus, preserve created fields
      allocation.relocationStatus = 'out_for_relocation';
      allocation.updatedBy = userName;
      allocation.updatedDate = new Date();
      // DO NOT modify: createdBy, createdOn, relocatedBy, relocatedOn, isRelocated
      return allocation.save();
    });
    
    await Promise.all(updatePromises);
    
    // Log the relocation start
    const transfers = await logRelocationStart(agreementId, activeAllocations, userName);
    
    const totalBags = activeAllocations.reduce((sum, alloc) => sum + alloc.numberOfBags, 0);
    
    console.log('✅ Relocation started successfully (AUDIT COMPLIANT)');
    console.log(`   - Allocations marked as out for relocation: ${activeAllocations.length}`);
    console.log(`   - Total bags: ${totalBags}`);
    console.log(`   - Transfer records created: ${transfers.length}`);
    console.log(`   - Audit trail: createdBy/createdOn preserved`);
    
    return {
      allocationsCount: activeAllocations.length,
      totalBags: totalBags,
      transferRecords: transfers.length,
      preRelocationAllocations: activeAllocations
    };
  } catch (error) {
    console.error('❌ Error starting relocation:', error.message);
    throw error;
  }
}
async function logRelocationStart(agreementId, storageAllocations, userName) {
  try {
    const StorageTransfer = require('./storageTransfer');
    
    console.log('🔄 Logging relocation start for agreement:', agreementId);
    console.log('📦 Storage allocations to log:', storageAllocations.length);
    
    // Create transfer records for each allocation being removed
    const transferPromises = storageAllocations.map(allocation => {
      const transfer = new StorageTransfer({
        agreementId: new mongoose.Types.ObjectId(agreementId),
        transferDate: new Date(),
        transferredBy: userName,
        fromLocation: {
          storageAllocationId: allocation._id,
          level1: allocation.level1,
          level2: allocation.level2,
          level3: allocation.level3
        },
        toLocation: {
          level1: 'RELOC',
          level2: 'OUT',
          level3: 'TEMP'
        },
        numberOfBags: allocation.numberOfBags,
        reason: 'Relocation - Bags taken out for reallocation'
      });
      return transfer.save();
    });

    const transfers = await Promise.all(transferPromises);
    
    console.log('✅ Relocation start logged:', transfers.length, 'transfer records created');
    return transfers;
  } catch (error) {
    console.error('❌ Error logging relocation start:', error.message);
    console.error('❌ Error stack:', error.stack);
    throw error;
  }
}

/**
 * Log relocation allocation - creates transfer record for bags being put back
 */
async function logRelocationAllocation(agreementId, storageAllocation, userName) {
  try {
    const StorageTransfer = require('./storageTransfer');
    
    console.log('📦 Logging relocation allocation for:', storageAllocation._id);
    
    const transfer = new StorageTransfer({
      agreementId: new mongoose.Types.ObjectId(agreementId),
      transferDate: new Date(),
      transferredBy: userName,
      fromLocation: {
        level1: 'RELOC',
        level2: 'OUT',
        level3: 'TEMP'
      },
      toLocation: {
        storageAllocationId: storageAllocation._id,
        level1: storageAllocation.level1,
        level2: storageAllocation.level2,
        level3: storageAllocation.level3
      },
      numberOfBags: storageAllocation.numberOfBags,
      reason: 'Relocation - Bags reallocated to new location'
    });

    await transfer.save();
    
    console.log('✅ Relocation allocation logged:', transfer._id);
    return transfer;
  } catch (error) {
    console.error('❌ Error logging relocation allocation:', error.message);
    console.error('❌ Error stack:', error.stack);
    throw error;or;
  }
}

/**
 * Get storage allocations that are out for relocation
 */
async function getOutForRelocationAllocations(agreementId) {
  try {
    const allocations = await StorageAllocation.find({
      agreementId: new mongoose.Types.ObjectId(agreementId),
      relocationStatus: 'out_for_relocation'
    }).sort({ createdOn: -1 });

    return allocations;
  } catch (error) {
    console.error('❌ Error fetching out for relocation allocations:', error.message);
    throw error;
  }
}

/**
 * Get storage allocations for agreement
 */
async function getStorageAllocations(agreementId, includeOutForRelocation = false) {
  try {
    const query = {
      agreementId: new mongoose.Types.ObjectId(agreementId)
    };
    
    // By default, only return active allocations (excluding out_for_relocation and relocated)
    // When includeOutForRelocation is true, return ALL allocations (including relocated ones)
    if (!includeOutForRelocation) {
      query.$or = [
        { relocationStatus: 'active' },
        { relocationStatus: { $exists: false } } // Handle existing allocations without this field
      ];
    }
    // When includeOutForRelocation is true, we don't add any relocationStatus filter
    // This will return ALL allocations regardless of status
    
    const allocations = await StorageAllocation.find(query).sort({ createdOn: -1 });

    console.log(`📦 getStorageAllocations: Found ${allocations.length} allocations (includeAll: ${includeOutForRelocation})`);
    
    return allocations;
  } catch (error) {
    console.error('❌ Error fetching storage allocations:', error.message);
    throw error;
  }
}

/**
 * Delete storage allocation
 */
async function deleteStorageAllocation(storageId) {
  try {
    const result = await StorageAllocation.findByIdAndDelete(storageId);

    if (!result) {
      throw new Error('Storage allocation not found');
    }

    console.log('✅ Storage allocation deleted:', storageId);
    return result;
  } catch (error) {
    console.error('❌ Error deleting storage allocation:', error.message);
    throw error;
  }
}

// Removed duplicate module.exports - keeping the complete one at the end


/**
 * Transfer Storage - Move bags between locations
 * 
 * @param {string} agreementId - Agreement MongoDB _id
 * @param {string} sourceStorageId - Source storage allocation _id
 * @param {number} numberOfBags - Number of bags to transfer
 * @param {object} toLocation - Destination location {level1, level2, level3}
 * @param {string} reason - Reason for transfer
 * @param {string} userName - User performing transfer
 * @returns {Promise<object>} Transfer result
 */
async function transferStorage(agreementId, sourceStorageId, numberOfBags, toLocation, reason, userName) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    // 1. Validate agreement exists
    const agreement = await Agreement.findById(agreementId).session(session);
    if (!agreement) {
      throw new Error('Agreement not found');
    }

    // 2. Get source storage allocation
    const sourceStorage = await StorageAllocation.findById(sourceStorageId).session(session);
    if (!sourceStorage) {
      throw new Error('Source storage allocation not found');
    }

    if (sourceStorage.agreementId.toString() !== agreementId) {
      throw new Error('Storage allocation does not belong to this agreement');
    }

    // 3. Validate transfer quantity
    if (numberOfBags > sourceStorage.numberOfBags) {
      throw new Error(`Cannot transfer ${numberOfBags} bags. Only ${sourceStorage.numberOfBags} bags available at source location.`);
    }

    // 4. Reduce bags from source location
    sourceStorage.numberOfBags -= numberOfBags;
    sourceStorage.updatedBy = userName;
    sourceStorage.updatedDate = new Date();
    await sourceStorage.save({ session });

    // 5. Find or create destination storage allocation
    let destStorage = await StorageAllocation.findOne({
      agreementId: agreementId,
      level1: toLocation.level1.toUpperCase(),
      level2: toLocation.level2.toUpperCase(),
      level3: toLocation.level3.toUpperCase()
    }).session(session);

    if (destStorage) {
      // Add to existing location
      destStorage.numberOfBags += numberOfBags;
      destStorage.updatedBy = userName;
      destStorage.updatedDate = new Date();
      await destStorage.save({ session });
    } else {
      // Create new storage allocation
      destStorage = new StorageAllocation({
        agreementId: agreementId,
        level1: toLocation.level1.toUpperCase(),
        level2: toLocation.level2.toUpperCase(),
        level3: toLocation.level3.toUpperCase(),
        numberOfBags: numberOfBags,
        createdBy: userName,
        createdOn: new Date(),
        updatedBy: userName,
        updatedDate: new Date()
      });
      await destStorage.save({ session });
    }

    // 6. Create transfer record
    const transfer = new StorageTransfer({
      agreementId: agreementId,
      transferDate: new Date(),
      transferredBy: userName,
      fromLocation: {
        storageAllocationId: sourceStorage._id,
        level1: sourceStorage.level1,
        level2: sourceStorage.level2,
        level3: sourceStorage.level3
      },
      toLocation: {
        storageAllocationId: destStorage._id,
        level1: destStorage.level1,
        level2: destStorage.level2,
        level3: destStorage.level3
      },
      numberOfBags: numberOfBags,
      reason: reason,
      status: 'completed'
    });
    await transfer.save({ session });

    // 7. Delete source storage if empty
    if (sourceStorage.numberOfBags === 0) {
      await StorageAllocation.findByIdAndDelete(sourceStorageId).session(session);
    }

    // 8. Verify bag conservation
    const allAllocations = await StorageAllocation.find({ agreementId }).session(session);
    const totalAllocated = allAllocations.reduce((sum, alloc) => sum + alloc.numberOfBags, 0);
    
    if (totalAllocated !== agreement.numberOfBags) {
      throw new Error(`Bag conservation violated! Expected ${agreement.numberOfBags}, got ${totalAllocated}`);
    }

    await session.commitTransaction();

    return {
      transfer: transfer,
      sourceStorage: sourceStorage.numberOfBags > 0 ? sourceStorage : null,
      destStorage: destStorage
    };

  } catch (error) {
    await session.abortTransaction();
    console.error('❌ Transfer storage error:', error);
    throw error;
  } finally {
    session.endSession();
  }
}

/**
 * Get transfer history for an agreement
 * 
 * @param {string} agreementId - Agreement MongoDB _id
 * @returns {Promise<Array>} Transfer records
 */
async function getTransferHistory(agreementId) {
  try {
    const StorageTransfer = require('./storageTransfer');
    
    const transfers = await StorageTransfer.find({ agreementId })
      .sort({ transferDate: -1 })
      .lean();

    return transfers;
  } catch (error) {
    console.error('❌ Get transfer history error:', error);
    throw error;
  }
}

module.exports = {
  createAgreement,
  getExistingAgreements,
  searchAgreements,
  getAgreementById,
  updateAgreement,
  addStorageAllocation,
  getStorageAllocations,
  getOutForRelocationAllocations,
  deleteStorageAllocation,
  transferStorage,
  getTransferHistory,
  startRelocation,
  completeRelocation,
  checkRelocationEligibility,
  logRelocationStart,
  logRelocationAllocation
};


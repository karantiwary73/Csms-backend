const Payment = require('./payment');
const Agreement = require('./agreement');
const Rebate = require('./rebate');
const idGenerationService = require('./idGenerationService');

class PaymentService {
  /**
   * Calculate current due amount for an agreement
   * Current Due = Agreement Total Charge - SUM(rebates) - SUM(payments)
   */
  static async calculateCurrentDue(agreementId) {
    try {
      // Get agreement with proper nested population
      const agreement = await Agreement.findById(agreementId)
        .populate({
          path: 'reservationId',
          populate: {
            path: 'customerId',
            model: 'Customer'
          }
        });
      
      if (!agreement) {
        throw new Error('Agreement not found');
      }

      console.log('🔍 Calculate Current Due Debug:');
      console.log(`   - Agreement ID: ${agreement._id}`);
      console.log(`   - Reservation ID: ${agreement.reservationId?._id}`);
      console.log(`   - Customer ID: ${agreement.reservationId?.customerId?._id}`);
      console.log(`   - Customer Name: ${agreement.reservationId?.customerId?.customerName}`);
      console.log(`   - Customer Mobile: ${agreement.reservationId?.customerId?.mobile}`);

      // Calculate total charges from agreement (use due amounts, not totals)
      const totalCharge = (agreement.charges?.dueStorageCharge || 0) + 
                         (agreement.charges?.handlingChargeDue || 0) + 
                         ((agreement.charges?.bagChargeTotal || 0) - (agreement.charges?.bagChargePaid || 0));

      // Get total rebates
      const rebates = await Rebate.find({ 
        agreementId: agreementId,
        status: 'active'
      });
      const totalRebates = rebates.reduce((sum, rebate) => sum + rebate.rebateAmount, 0);

      // Get total payments (exclude voided)
      const payments = await Payment.find({ agreementId: agreementId, status: { $ne: 'voided' } });
      const totalPayments = payments.reduce((sum, payment) => sum + payment.amountPaid, 0);

      // Calculate current due
      const currentDue = totalCharge - totalRebates - totalPayments;

      return {
        agreement,
        totalCharge,
        totalRebates,
        totalPayments,
        currentDue: Math.max(0, currentDue) // Ensure non-negative
      };
    } catch (error) {
      throw new Error(`Error calculating current due: ${error.message}`);
    }
  }

  /**
   * Get agreement with payment summary (with unit access check)
   */
  static async getAgreementWithPaymentSummary(agreementNumber, userUnitId = null) {
    try {
      // Build query to find agreement by number within user's unit
      let agreementQuery = { agreementId: agreementNumber };
      if (userUnitId) {
        agreementQuery.unitId = userUnitId;
      }

      const agreement = await Agreement.findOne(agreementQuery)
        .populate({
          path: 'reservationId',
          populate: {
            path: 'customerId',
            model: 'Customer'
          }
        });

      if (!agreement) {
        throw new Error('Agreement not found in your assigned unit');
      }

      console.log('🔍 Payment Service Debug:');
      console.log(`   - Agreement ID: ${agreement.agreementId}`);
      console.log(`   - Agreement Unit ID: ${agreement.unitId}`);
      console.log(`   - Reservation ID: ${agreement.reservationId?._id}`);
      console.log(`   - Customer ID: ${agreement.reservationId?.customerId?._id}`);
      console.log(`   - Customer Name: ${agreement.reservationId?.customerId?.customerName}`);

      const paymentSummary = await this.calculateCurrentDue(agreement._id);
      
      // Get all agreements for the same reservation (filtered by unit)
      let relatedAgreementsQuery = { reservationId: agreement.reservationId._id };
      if (userUnitId) {
        relatedAgreementsQuery.unitId = userUnitId;
      }
      
      const relatedAgreements = await Agreement.find(relatedAgreementsQuery)
        .select('agreementId lotNumber weightInQuintal charges');

      // Get payment history for this agreement (include all, voided shown as well)
      const paymentHistory = await Payment.find({ agreementId: agreement._id })
        .sort({ paymentDate: -1 });

      return {
        agreement, // Use the original agreement with proper population
        totalCharge: paymentSummary.totalCharge,
        totalRebates: paymentSummary.totalRebates,
        totalPayments: paymentSummary.totalPayments,
        currentDue: paymentSummary.currentDue,
        relatedAgreements,
        paymentHistory,
        hasActivePayments: paymentHistory.some(p => p.status !== 'voided')
      };
    } catch (error) {
      throw new Error(`Error fetching agreement: ${error.message}`);
    }
  }

  /**
   * Process a new payment
   */
  static async processPayment(paymentData, userId, userName) {
    try {
      const { agreementId, paymentMode, amountPaid, notes } = paymentData;

      // Get current due calculation
      const summary = await this.calculateCurrentDue(agreementId);
      
      if (summary.currentDue <= 0) {
        throw new Error('No outstanding dues for this agreement');
      }

      if (amountPaid > summary.currentDue) {
        throw new Error('Payment amount cannot exceed current due');
      }

      if (amountPaid <= 0) {
        throw new Error('Payment amount must be greater than zero');
      }

      // Generate payment ID and receipt number
      const paymentId = await idGenerationService.generateSequentialId('payment');
      const receiptNumber = await idGenerationService.generateSequentialId('receipt');

      // Calculate remaining due
      const remainingDue = summary.currentDue - amountPaid;

      // Create customer snapshot
      const customer = summary.agreement.reservationId?.customerId;
      console.log('🔍 Payment Processing Debug:');
      console.log(`   - Customer object:`, customer);
      console.log(`   - Customer name: ${customer?.customerName}`);
      console.log(`   - Customer mobile: ${customer?.mobile}`);
      
      if (!customer) {
        throw new Error('Customer data not found for this agreement');
      }

      if (!customer.customerName || !customer.mobile) {
        console.log('⚠️  Warning: Customer data incomplete');
        console.log(`   - Customer Name: ${customer.customerName}`);
        console.log(`   - Customer Mobile: ${customer.mobile}`);
      }
      
      const customerSnapshot = {
        name: customer.customerName || '',
        fatherName: customer.fatherName || '',
        mobile: customer.mobile || '',
        address: {
          line1: customer.addressLine1 || '',
          line2: customer.addressLine2 || '',
          city: customer.city || '',
          district: customer.district || ''
        }
      };

      // Create agreement snapshot
      const agreementSnapshot = {
        agreementNumber: summary.agreement.agreementId,
        reservationNumber: summary.agreement.reservationId.reservationNumber,
        lotNumber: summary.agreement.lotNumber,
        weight: summary.agreement.weightInQuintal,
        numberOfBags: summary.agreement.numberOfBags,
        totalCharge: summary.totalCharge
      };

      // Create payment record
      const payment = new Payment({
        paymentId,
        agreementId,
        paymentDate: new Date(),
        paymentMode,
        payableAmount: summary.currentDue,
        amountPaid,
        remainingDue,
        receiptNumber,
        notes,
        customerSnapshot,
        agreementSnapshot,
        createdBy: userId,
        createdByName: userName
      });

      await payment.save();

      const receiptData = {
        receiptNumber,
        paymentDate: payment.paymentDate,
        agreementNumber: agreementSnapshot.agreementNumber,
        reservationNumber: agreementSnapshot.reservationNumber,
        customerName: customerSnapshot.name,
        fatherName: customerSnapshot.fatherName,
        mobile: customerSnapshot.mobile,
        village: customerSnapshot.address.city,
        post: customerSnapshot.address.city,
        district: customerSnapshot.address.district,
        lotNumber: agreementSnapshot.lotNumber,
        product: summary.agreement.product || 'Potato Mark 40',
        weight: agreementSnapshot.weight,
        bags: summary.agreement.numberOfBags,
        totalCharge: summary.totalCharge,
        totalRebates: summary.totalRebates,
        amountPaid,
        remainingDue,
        paymentMode,
        processedBy: userName
      };

      console.log('🔍 Receipt Data Debug:');
      console.log(`   - Customer Name: ${receiptData.customerName}`);
      console.log(`   - Mobile: ${receiptData.mobile}`);
      console.log(`   - Processed By: ${receiptData.processedBy}`);

      return {
        payment,
        receiptData
      };
    } catch (error) {
      throw new Error(`Error processing payment: ${error.message}`);
    }
  }

  /**
   * Search payments with filters and unit restriction
   */
  static async searchPayments(filters = {}, userUnitId = null) {
    try {
      const { fromDate, toDate, name, mobile, agreementNumber, page = 1, limit = 50 } = filters;
      
      // First, get agreements that belong to the user's unit
      let agreementIds = [];
      if (userUnitId) {
        const Agreement = require('./agreement');
        const userAgreements = await Agreement.find({ unitId: userUnitId }).select('_id');
        agreementIds = userAgreements.map(agreement => agreement._id);
        
        // If no agreements found for this unit, return empty result
        if (agreementIds.length === 0) {
          return {
            payments: [],
            pagination: {
              page,
              limit,
              total: 0,
              pages: 0,
              hasMore: false
            },
            summary: {
              totalPayments: 0,
              totalAmount: 0,
              modeDistribution: {}
            }
          };
        }
      }
      
      const query = {};
      
      // Filter by user's unit agreements
      if (userUnitId && agreementIds.length > 0) {
        query.agreementId = { $in: agreementIds };
      }
      
      // Date range filter
      if (fromDate || toDate) {
        query.paymentDate = {};
        if (fromDate) query.paymentDate.$gte = new Date(fromDate);
        if (toDate) query.paymentDate.$lte = new Date(toDate);
      }

      // Name filter
      if (name) {
        query['customerSnapshot.name'] = { $regex: name, $options: 'i' };
      }

      // Mobile filter
      if (mobile) {
        query['customerSnapshot.mobile'] = { $regex: mobile, $options: 'i' };
      }

      // Agreement number filter
      if (agreementNumber) {
        query['agreementSnapshot.agreementNumber'] = agreementNumber;
      }

      const skip = (page - 1) * limit;

      const payments = await Payment.find(query)
        .sort({ paymentDate: -1 })
        .skip(skip)
        .limit(limit);

      console.log('🔍 Payment Search Debug:');
      console.log(`   - Received filters:`, filters);
      console.log(`   - User Unit ID: ${userUnitId}`);
      console.log(`   - Agreement IDs for unit: ${agreementIds.length} agreements`);
      console.log(`   - Built query:`, JSON.stringify(query, null, 2));
      console.log(`   - Found ${payments.length} payments`);
      if (payments.length > 0) {
        console.log(`   - First payment customerSnapshot:`, payments[0].customerSnapshot);
        console.log(`   - First payment agreementSnapshot:`, payments[0].agreementSnapshot);
      }

      const total = await Payment.countDocuments(query);

      // Calculate summary (exclude voided payments)
      const summaryQuery = { ...query, status: { $ne: 'voided' } };
      const summaryPipeline = [
        { $match: summaryQuery },
        {
          $group: {
            _id: null,
            totalPayments: { $sum: 1 },
            totalAmount: { $sum: '$amountPaid' },
            paymentModes: {
              $push: '$paymentMode'
            }
          }
        }
      ];

      const summaryResult = await Payment.aggregate(summaryPipeline);
      const summary = summaryResult[0] || { 
        totalPayments: 0, 
        totalAmount: 0, 
        paymentModes: [] 
      };

      // Calculate payment mode distribution
      const modeDistribution = {};
      summary.paymentModes.forEach(mode => {
        modeDistribution[mode] = (modeDistribution[mode] || 0) + 1;
      });

      return {
        payments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
          hasMore: skip + payments.length < total
        },
        summary: {
          totalPayments: summary.totalPayments,
          totalAmount: summary.totalAmount,
          modeDistribution
        }
      };
    } catch (error) {
      throw new Error(`Error searching payments: ${error.message}`);
    }
  }

  /**
   * Get payment receipt data
   */
  static async getPaymentReceipt(paymentId) {
    try {
      const payment = await Payment.findOne({ paymentId });
      
      if (!payment) {
        throw new Error('Payment not found');
      }

      // Get the agreement to fetch current rebate information
      const agreement = await Agreement.findById(payment.agreementId)
        .populate({
          path: 'reservationId',
          populate: {
            path: 'customerId',
            model: 'Customer'
          }
        });

      if (!agreement) {
        throw new Error('Agreement not found');
      }

      // Get current rebate information
      const rebates = await Rebate.find({ 
        agreementId: payment.agreementId,
        status: 'active'
      });
      const totalRebates = rebates.reduce((sum, rebate) => sum + rebate.rebateAmount, 0);

      // Use stored snapshot data with fallback to current agreement data
      const customerSnapshot = payment.customerSnapshot || {};
      const agreementSnapshot = payment.agreementSnapshot || {};
      const currentCustomer = agreement.reservationId?.customerId || {};

      return {
        receiptNumber: payment.receiptNumber,
        paymentDate: payment.paymentDate,
        agreementNumber: agreementSnapshot.agreementNumber || agreement.agreementId,
        reservationNumber: agreementSnapshot.reservationNumber || agreement.reservationId?.reservationNumber,
        customerName: customerSnapshot.name || currentCustomer.customerName,
        fatherName: customerSnapshot.fatherName || currentCustomer.fatherName,
        mobile: customerSnapshot.mobile || currentCustomer.mobile,
        village: customerSnapshot.address?.city || currentCustomer.city,
        post: customerSnapshot.address?.city || currentCustomer.city,
        district: customerSnapshot.address?.district || currentCustomer.district,
        lotNumber: agreementSnapshot.lotNumber || agreement.lotNumber,
        product: agreement.product || 'Potato Mark 40',
        weight: agreementSnapshot.weight || agreement.weightInQuintal,
        bags: agreement.numberOfBags,
        totalCharge: agreementSnapshot.totalCharge || agreement.charges?.totalStorageCharge || 0,
        totalRebates: totalRebates,
        amountPaid: payment.amountPaid,
        remainingDue: payment.remainingDue,
        paymentMode: payment.paymentMode,
        processedBy: payment.createdByName || 'System User',
        notes: payment.notes
      };
    } catch (error) {
      throw new Error(`Error fetching receipt: ${error.message}`);
    }
  }

  /**
   * Void a payment (ADMIN only) - keeps record but marks as voided
   */
  static async voidPayment(paymentId, reason, adminName) {
    try {
      const payment = await Payment.findOne({ paymentId });

      if (!payment) {
        throw new Error('Payment not found');
      }

      if (payment.status === 'voided') {
        throw new Error('Payment is already voided');
      }

      payment.status = 'voided';
      payment.voidedBy = adminName;
      payment.voidedAt = new Date();
      payment.voidReason = reason;

      await payment.save();

      return payment;
    } catch (error) {
      throw new Error(`Error voiding payment: ${error.message}`);
    }
  }

  /**
   * Check if an agreement has active (non-voided) payments
   */
  static async hasActivePayments(agreementId) {
    try {
      const count = await Payment.countDocuments({ 
        agreementId: agreementId, 
        status: { $ne: 'voided' } 
      });
      return count > 0;
    } catch (error) {
      throw new Error(`Error checking payments: ${error.message}`);
    }
  }
}

module.exports = PaymentService;
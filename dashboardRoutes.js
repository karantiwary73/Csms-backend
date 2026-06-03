const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const authenticateToken = require('./authenticateToken');
const Reservation = require('./reservation');
const Agreement = require('./agreement');
const Payment = require('./payment');
const Expenditure = require('./expenditure');
const Rebate = require('./rebate');
const MoneyTransfer = require('./moneyTransfer');
const Withdrawal = require('./withdrawal');

/**
 * GET /api/dashboard/report
 * 
 * Aggregated reporting data for all dashboard sections.
 * Query params: startDate, endDate, unitId ('all' for both units combined)
 * All authenticated users can access. Non-ADMIN users are locked to their assigned unit.
 */
router.get('/report', authenticateToken, async (req, res) => {
  try {
    const { startDate, endDate, unitId } = req.query;

    // Parse dates — if not provided, use full range (all-time)
    const start = startDate ? new Date(startDate) : new Date('2000-01-01');
    const end = endDate ? new Date(endDate) : new Date();
    // Set end to end of day
    end.setHours(23, 59, 59, 999);

    // Non-ADMIN users are forced to their assigned unit
    let effectiveUnitId;
    if (req.user.role === 'ADMIN') {
      effectiveUnitId = (unitId && unitId !== 'all') ? unitId : null;
    } else {
      effectiveUnitId = req.user.unitId;
    }
    const unitObjectId = effectiveUnitId ? new mongoose.Types.ObjectId(effectiveUnitId) : null;

    // ---- RESERVATIONS ----
    const reservationMatch = {};
    if (unitObjectId) reservationMatch.unitId = unitObjectId;

    const reservationDateMatch = { ...reservationMatch, date: { $gte: start, $lte: end } };

    const [reservationsInRange, totalReservations] = await Promise.all([
      Reservation.countDocuments(reservationDateMatch),
      Reservation.countDocuments(reservationMatch)
    ]);

    // Reservation trend (by date in range)
    const reservationTrend = await Reservation.aggregate([
      { $match: reservationDateMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // ---- AGREEMENTS ----
    const agreementMatch = {};
    if (unitObjectId) agreementMatch.unitId = unitObjectId;

    const agreementDateMatch = { ...agreementMatch, agreementDate: { $gte: start, $lte: end } };

    const [agreementsInRange, totalAgreements] = await Promise.all([
      Agreement.countDocuments(agreementDateMatch),
      Agreement.countDocuments(agreementMatch)
    ]);

    // Agreement aggregates (quintals, bags, charges)
    const agreementAgg = await Agreement.aggregate([
      { $match: agreementDateMatch },
      {
        $group: {
          _id: null,
          totalQuintals: { $sum: '$weightInQuintal' },
          totalBags: { $sum: '$numberOfBags' },
          totalStorageCharge: { $sum: '$charges.totalStorageCharge' },
          totalAdvancePaid: { $sum: '$charges.advanceStorageChargesPaid' },
          totalHandlingCharge: { $sum: '$charges.handlingChargeTotal' },
          totalHandlingPaid: { $sum: '$charges.handlingChargePaid' },
          totalBagCharge: { $sum: '$charges.bagChargeTotal' },
          totalBagPaid: { $sum: '$charges.bagChargePaid' },
          totalPayable: { $sum: '$charges.totalPayable' },
          totalPaid: { $sum: '$charges.totalPaid' },
          totalDue: { $sum: '$charges.totalDue' }
        }
      }
    ]);
    const agr = agreementAgg[0] || {};

    // All-time agreement totals
    const agreementAllTimeAgg = await Agreement.aggregate([
      { $match: agreementMatch },
      {
        $group: {
          _id: null,
          totalQuintals: { $sum: '$weightInQuintal' },
          totalBags: { $sum: '$numberOfBags' },
          totalPayable: { $sum: '$charges.totalPayable' },
          totalPaid: { $sum: '$charges.totalPaid' },
          totalDue: { $sum: '$charges.totalDue' }
        }
      }
    ]);
    const agrAll = agreementAllTimeAgg[0] || {};

    // Reservation aggregates for quintals/bags (reservations don't have these - get from agreements via reservationId)
    // Reservation counts are already done above

    // ---- PAYMENTS ----
    // Get agreement IDs for unit filtering
    let paymentMatch = { status: { $ne: 'voided' } };
    if (unitObjectId) {
      const unitAgreementIds = await Agreement.find({ unitId: unitObjectId }).select('_id').lean();
      const ids = unitAgreementIds.map(a => a._id);
      paymentMatch.agreementId = { $in: ids };
    }

    const paymentDateMatch = { ...paymentMatch, paymentDate: { $gte: start, $lte: end } };

    const paymentAgg = await Payment.aggregate([
      { $match: paymentDateMatch },
      {
        $group: {
          _id: null,
          totalReceived: { $sum: '$amountPaid' },
          count: { $sum: 1 }
        }
      }
    ]);
    const pay = paymentAgg[0] || {};

    // Payment by mode (pie chart)
    const paymentByMode = await Payment.aggregate([
      { $match: paymentDateMatch },
      {
        $group: {
          _id: '$paymentMode',
          amount: { $sum: '$amountPaid' },
          count: { $sum: 1 }
        }
      },
      { $sort: { amount: -1 } }
    ]);

    // ---- EXPENDITURES ----
    const expMatch = {};
    if (unitObjectId) expMatch.unitId = unitObjectId;
    const expDateMatch = { ...expMatch, expenseDate: { $gte: start, $lte: end } };

    const expAgg = await Expenditure.aggregate([
      { $match: expDateMatch },
      {
        $group: {
          _id: null,
          totalExpenses: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      }
    ]);
    const exp = expAgg[0] || {};

    // Paldari summary (handling charges from agreements)
    const paldariAgg = await Agreement.aggregate([
      { $match: agreementDateMatch },
      {
        $group: {
          _id: null,
          totalPaldariAmount: { $sum: '$charges.handlingChargeTotal' },
          totalPaldariPaid: { $sum: '$charges.handlingChargePaid' },
          totalPaldariDue: { $sum: '$charges.handlingChargeDue' }
        }
      }
    ]);
    const paldari = paldariAgg[0] || {};

    // ---- REBATES ----
    let rebateMatch = { status: 'active' };
    if (unitObjectId) {
      // Rebates reference agreementId, so we filter via agreement unitId
      const unitAgrIds = await Agreement.find({ unitId: unitObjectId }).select('_id').lean();
      rebateMatch.agreementId = { $in: unitAgrIds.map(a => a._id) };
    }
    const rebateDateMatch = { ...rebateMatch, issuedOn: { $gte: start, $lte: end } };

    const rebateAgg = await Rebate.aggregate([
      { $match: rebateDateMatch },
      {
        $group: {
          _id: null,
          totalRebate: { $sum: '$rebateAmount' },
          count: { $sum: 1 }
        }
      }
    ]);
    const reb = rebateAgg[0] || {};

    // ---- MONEY TRANSFERS ----
    const transferMatch = {};
    if (unitObjectId) transferMatch.unitId = unitObjectId;
    const transferDateMatch = { ...transferMatch, date: { $gte: start, $lte: end } };

    const transferAgg = await MoneyTransfer.aggregate([
      { $match: transferDateMatch },
      {
        $group: {
          _id: '$type',
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      }
    ]);
    const transferInward = transferAgg.find(t => t._id === 'INWARD') || {};
    const transferOutward = transferAgg.find(t => t._id === 'OUTWARD') || {};

    // ---- WITHDRAWALS ----
    // Withdrawals use organizationId; for unit filtering get agreements in unit
    let withdrawalMatch = {};
    if (unitObjectId) {
      const unitAgrForWithdrawal = await Agreement.find({ unitId: unitObjectId }).select('_id').lean();
      withdrawalMatch.agreementId = { $in: unitAgrForWithdrawal.map(a => a._id) };
    }
    const withdrawalDateMatch = { ...withdrawalMatch, dispatchDate: { $gte: start, $lte: end } };

    const [withdrawalsInRange, totalWithdrawals] = await Promise.all([
      Withdrawal.countDocuments(withdrawalDateMatch),
      Withdrawal.countDocuments(withdrawalMatch)
    ]);

    const withdrawalAgg = await Withdrawal.aggregate([
      { $match: withdrawalDateMatch },
      {
        $group: {
          _id: null,
          totalBagsWithdrawn: { $sum: '$bagsWithdrawn' }
        }
      }
    ]);
    const wdr = withdrawalAgg[0] || {};

    // All-time withdrawal bags
    const withdrawalAllTimeAgg = await Withdrawal.aggregate([
      { $match: withdrawalMatch },
      {
        $group: {
          _id: null,
          totalBagsWithdrawn: { $sum: '$bagsWithdrawn' }
        }
      }
    ]);
    const wdrAll = withdrawalAllTimeAgg[0] || {};

    // ---- FINANCIAL CALCULATIONS ----
    // Total money in = advance paid (from agreements) + payments received
    const totalMoneyIn = (agr.totalAdvancePaid || 0) + (agr.totalHandlingPaid || 0) + (agr.totalBagPaid || 0) + (pay.totalReceived || 0);
    const totalMoneyOut = exp.totalExpenses || 0;
    const profitOrLoss = totalMoneyIn - totalMoneyOut;

    // ---- INVENTORY ----
    const allTimeBags = agrAll.totalBags || 0;
    const allTimeWithdrawnBags = wdrAll.totalBagsWithdrawn || 0;
    const remainingBags = allTimeBags - allTimeWithdrawnBags;

    // ---- DUES (all-time) ----
    // All-time payments 
    const allTimePaymentAgg = await Payment.aggregate([
      { $match: { ...paymentMatch } },
      { $group: { _id: null, total: { $sum: '$amountPaid' } } }
    ]);
    const allTimePayments = allTimePaymentAgg[0]?.total || 0;
    const allTimeRebateAgg = await Rebate.aggregate([
      { $match: rebateMatch },
      { $group: { _id: null, total: { $sum: '$rebateAmount' } } }
    ]);
    const allTimeRebates = allTimeRebateAgg[0]?.total || 0;

    const totalAgreementAmount = agrAll.totalPayable || 0;
    const totalAmountCollected = (agrAll.totalPaid || 0) + allTimePayments;
    const totalAmountDue = totalAgreementAmount - totalAmountCollected - allTimeRebates;

    // ---- AGREEMENT TREND (for bar chart) ----
    const agreementTrend = await Agreement.aggregate([
      { $match: agreementDateMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$agreementDate' } },
          count: { $sum: 1 },
          bags: { $sum: '$numberOfBags' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Withdrawal trend
    const withdrawalTrend = await Withdrawal.aggregate([
      { $match: withdrawalDateMatch },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$dispatchDate' } },
          count: { $sum: 1 },
          bags: { $sum: '$bagsWithdrawn' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // ---- RESPONSE ----
    res.json({
      success: true,
      data: {
        // KPI
        kpi: {
          totalReservations: reservationsInRange,
          totalAgreements: agreementsInRange,
          agreementQuintals: agr.totalQuintals || 0,
          agreementBags: agr.totalBags || 0,
          totalWithdrawalBags: wdr.totalBagsWithdrawn || 0,
          remainingBags,
          totalPaymentsReceived: pay.totalReceived || 0,
          totalExpenses: exp.totalExpenses || 0,
          totalRebate: reb.totalRebate || 0
        },

        // Inventory
        inventory: {
          totalReservedBags: allTimeBags,
          totalAgreedBags: allTimeBags,
          totalWithdrawnBags: allTimeWithdrawnBags,
          remainingBags: Math.max(0, remainingBags)
        },

        // Financial
        financial: {
          totalPaymentsReceived: pay.totalReceived || 0,
          totalExpenses: exp.totalExpenses || 0,
          transferToStore: transferInward.totalAmount || 0,
          transferToOwner: transferOutward.totalAmount || 0,
          amountCollected: totalMoneyIn,
          profitOrLoss,
          totalRebate: reb.totalRebate || 0
        },

        // Paldari
        paldari: {
          totalPaldariAmount: paldari.totalPaldariAmount || 0,
          totalPaldariPaid: paldari.totalPaldariPaid || 0,
          totalPaldariDue: paldari.totalPaldariDue || 0
        },

        // Operational summary
        operational: {
          reservationsInRange,
          totalReservations,
          agreementsInRange,
          totalAgreements,
          withdrawalsInRange,
          totalWithdrawals
        },

        // Dues
        dues: {
          totalAgreementAmount: Math.max(0, totalAgreementAmount),
          totalAmountCollected: Math.max(0, totalAmountCollected),
          totalAmountDue: Math.max(0, totalAmountDue)
        },

        // Charts
        charts: {
          reservationTrend: reservationTrend.map(r => ({ date: r._id, count: r.count })),
          agreementTrend: agreementTrend.map(a => ({ date: a._id, count: a.count, bags: a.bags })),
          withdrawalTrend: withdrawalTrend.map(w => ({ date: w._id, count: w.count, bags: w.bags })),
          paymentByMode: paymentByMode.map(p => ({ mode: p._id, amount: p.amount, count: p.count })),
          financialOverview: {
            totalPayments: totalMoneyIn,
            totalExpenses: exp.totalExpenses || 0,
            profitOrLoss
          },
          agreementVsRebate: {
            totalAgreementAmount: Math.max(0, totalAgreementAmount),
            totalRebate: reb.totalRebate || 0,
            netAmount: Math.max(0, totalAgreementAmount - (reb.totalRebate || 0))
          },
          inventoryStatus: {
            agreed: allTimeBags,
            withdrawn: allTimeWithdrawnBags,
            remaining: Math.max(0, remainingBags)
          }
        }
      }
    });

  } catch (error) {
    console.error('❌ Dashboard report error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate dashboard report',
      details: error.message
    });
  }
});

module.exports = router;

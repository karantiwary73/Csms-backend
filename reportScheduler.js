/**
 * reportScheduler.js
 * Generates daily CSMS reports and emails them to configured recipients.
 * Runs at 9:00 AM and 9:00 PM daily (IST).
 */

const cron = require('node-cron');
const mongoose = require('mongoose');
const EmailService = require('./emailService');
const { buildDailyReportEmail } = require('./reportEmailTemplate');
const Organization = require('./organization');
const Agreement = require('./agreement');
const Payment = require('./payment');
const Expenditure = require('./expenditure');
const Rebate = require('./rebate');
const MoneyTransfer = require('./moneyTransfer');
const Withdrawal = require('./withdrawal');
const Reservation = require('./reservation');

/**
 * Build an aggregated report data object for a given date range and unit.
 * Mirrors the same logic used in dashboardRoutes.js.
 * @param {string|null} unitId - ObjectId string, or null for all units
 * @param {Date} start
 * @param {Date} end
 */
async function generateReportData(unitId, start, end) {
  const unitObjectId = unitId ? new mongoose.Types.ObjectId(unitId) : null;

  // --- RESERVATIONS ---
  const reservationMatch = {};
  if (unitObjectId) reservationMatch.unitId = unitObjectId;
  const reservationDateMatch = { ...reservationMatch, date: { $gte: start, $lte: end } };

  const [reservationsInRange, totalReservations] = await Promise.all([
    Reservation.countDocuments(reservationDateMatch),
    Reservation.countDocuments(reservationMatch),
  ]);

  // Get reservations with expected arrival today
  const todayStart = new Date(start);
  const todayEnd = new Date(end);
  const reservationsArrivingToday = await Reservation.countDocuments({
    ...reservationMatch,
    expectedArrivalDate: { $gte: todayStart, $lte: todayEnd }
  });

  // --- AGREEMENTS ---
  const agreementMatch = {};
  if (unitObjectId) agreementMatch.unitId = unitObjectId;
  const agreementDateMatch = { ...agreementMatch, agreementDate: { $gte: start, $lte: end } };

  const [agreementsInRange, totalAgreements] = await Promise.all([
    Agreement.countDocuments(agreementDateMatch),
    Agreement.countDocuments(agreementMatch),
  ]);

  const agreementAgg = await Agreement.aggregate([
    { $match: agreementDateMatch },
    {
      $group: {
        _id: null,
        totalQuintals: { $sum: '$weightInQuintal' },
        totalBags: { $sum: '$numberOfBags' },
        totalAdvancePaid: { $sum: '$charges.advanceStorageChargesPaid' },
        totalHandlingPaid: { $sum: '$charges.handlingChargePaid' },
        totalBagPaid: { $sum: '$charges.bagChargePaid' },
        totalHandlingCharge: { $sum: '$charges.handlingChargeTotal' },
        totalHandlingDue: { $sum: '$charges.handlingChargeDue' },
        totalBagCharge: { $sum: '$charges.bagChargeTotal' },
        totalBagChargeDue: { $sum: '$charges.bagChargeDue' },
        totalStorageCharge: { $sum: '$charges.totalStorageCharge' },
        dueStorageCharge: { $sum: '$charges.dueStorageCharge' },
        totalPayable: { $sum: '$charges.totalPayable' },
        totalPaid: { $sum: '$charges.totalPaid' },
      },
    },
  ]);
  const agr = agreementAgg[0] || {};

  const agreementAllTimeAgg = await Agreement.aggregate([
    { $match: agreementMatch },
    {
      $group: {
        _id: null,
        totalBags: { $sum: '$numberOfBags' },
        totalPayable: { $sum: '$charges.totalPayable' },
        totalPaid: { $sum: '$charges.totalPaid' },
        totalBagCharge: { $sum: '$charges.bagChargeTotal' },
        totalBagChargePaid: { $sum: '$charges.bagChargePaid' },
        totalBagChargeDue: { $sum: '$charges.bagChargeDue' },
        totalHandlingCharge: { $sum: '$charges.handlingChargeTotal' },
        totalHandlingPaid: { $sum: '$charges.handlingChargePaid' },
        totalHandlingDue: { $sum: '$charges.handlingChargeDue' },
        totalAdvancePaid: { $sum: '$charges.advanceStorageChargesPaid' },
        totalStorageCharge: { $sum: '$charges.totalStorageCharge' },
        dueStorageCharge: { $sum: '$charges.dueStorageCharge' },
      },
    },
  ]);
  const agrAll = agreementAllTimeAgg[0] || {};

  // --- PAYMENTS ---
  let paymentMatch = { status: { $ne: 'voided' } };
  if (unitObjectId) {
    const unitAgrIds = await Agreement.find({ unitId: unitObjectId }).select('_id').lean();
    paymentMatch.agreementId = { $in: unitAgrIds.map((a) => a._id) };
  }
  const paymentDateMatch = { ...paymentMatch, paymentDate: { $gte: start, $lte: end } };

  const paymentAgg = await Payment.aggregate([
    { $match: paymentDateMatch },
    { $group: { _id: null, totalReceived: { $sum: '$amountPaid' }, count: { $sum: 1 } } },
  ]);
  const pay = paymentAgg[0] || {};

  const allTimePaymentAgg = await Payment.aggregate([
    { $match: paymentMatch },
    { $group: { _id: null, total: { $sum: '$amountPaid' } } },
  ]);
  const allTimePayments = allTimePaymentAgg[0]?.total || 0;

  // --- EXPENDITURES ---
  const expMatch = {};
  if (unitObjectId) expMatch.unitId = unitObjectId;
  const expDateMatch = { ...expMatch, expenseDate: { $gte: start, $lte: end } };

  const expAgg = await Expenditure.aggregate([
    { $match: expDateMatch },
    { $group: { _id: null, totalExpenses: { $sum: '$amount' } } },
  ]);
  const exp = expAgg[0] || {};

  // --- PALDARI (handling charges from agreements) ---
  const paldariAgg = await Agreement.aggregate([
    { $match: agreementDateMatch },
    {
      $group: {
        _id: null,
        totalPaldariAmount: { $sum: '$charges.handlingChargeTotal' },
        totalPaldariPaid: { $sum: '$charges.handlingChargePaid' },
        totalPaldariDue: { $sum: '$charges.handlingChargeDue' },
      },
    },
  ]);
  const paldari = paldariAgg[0] || {};

  // --- REBATES ---
  let rebateMatch = { status: 'active' };
  if (unitObjectId) {
    const unitAgrIds = await Agreement.find({ unitId: unitObjectId }).select('_id').lean();
    rebateMatch.agreementId = { $in: unitAgrIds.map((a) => a._id) };
  }
  const rebateDateMatch = { ...rebateMatch, issuedOn: { $gte: start, $lte: end } };

  const rebateAgg = await Rebate.aggregate([
    { $match: rebateDateMatch },
    { $group: { _id: null, totalRebate: { $sum: '$rebateAmount' }, count: { $sum: 1 } } },
  ]);
  const reb = rebateAgg[0] || {};

  const allTimeRebateAgg = await Rebate.aggregate([
    { $match: rebateMatch },
    { $group: { _id: null, total: { $sum: '$rebateAmount' }, count: { $sum: 1 } } },
  ]);
  const rebAll = allTimeRebateAgg[0] || {};
  const allTimeRebates = rebAll.total || 0;

  // --- TRANSFERS ---
  const transferMatch = {};
  if (unitObjectId) transferMatch.unitId = unitObjectId;
  const transferDateMatch = { ...transferMatch, date: { $gte: start, $lte: end } };

  const transferAgg = await MoneyTransfer.aggregate([
    { $match: transferDateMatch },
    { $group: { _id: '$type', totalAmount: { $sum: '$amount' } } },
  ]);
  const transferInward = transferAgg.find((t) => t._id === 'INWARD') || {};
  const transferOutward = transferAgg.find((t) => t._id === 'OUTWARD') || {};

  // --- WITHDRAWALS ---
  let withdrawalMatch = {};
  if (unitObjectId) {
    const unitAgrForWithdrawal = await Agreement.find({ unitId: unitObjectId }).select('_id').lean();
    withdrawalMatch.agreementId = { $in: unitAgrForWithdrawal.map((a) => a._id) };
  }
  const withdrawalDateMatch = { ...withdrawalMatch, dispatchDate: { $gte: start, $lte: end } };

  const [withdrawalsInRange, totalWithdrawals] = await Promise.all([
    Withdrawal.countDocuments(withdrawalDateMatch),
    Withdrawal.countDocuments(withdrawalMatch),
  ]);

  const withdrawalAgg = await Withdrawal.aggregate([
    { $match: withdrawalDateMatch },
    { $group: { _id: null, totalBagsWithdrawn: { $sum: '$bagsWithdrawn' } } },
  ]);
  const wdr = withdrawalAgg[0] || {};

  const withdrawalAllTimeAgg = await Withdrawal.aggregate([
    { $match: withdrawalMatch },
    { $group: { _id: null, totalBagsWithdrawn: { $sum: '$bagsWithdrawn' } } },
  ]);
  const wdrAll = withdrawalAllTimeAgg[0] || {};

  // --- CALCULATIONS ---
  const totalMoneyIn =
    (agr.totalAdvancePaid || 0) +
    (agr.totalHandlingPaid || 0) +
    (agr.totalBagPaid || 0) +
    (pay.totalReceived || 0);
  const totalMoneyOut = exp.totalExpenses || 0;
  const profitOrLoss = totalMoneyIn - totalMoneyOut;

  const allTimeBags = agrAll.totalBags || 0;
  const allTimeWithdrawnBags = wdrAll.totalBagsWithdrawn || 0;
  const remainingBags = Math.max(0, allTimeBags - allTimeWithdrawnBags);

  const totalAgreementAmount = agrAll.totalPayable || 0;
  const totalAmountCollected = (agrAll.totalPaid || 0) + allTimePayments;
  const totalAmountDue = Math.max(0, totalAgreementAmount - totalAmountCollected - allTimeRebates);

  return {
    reservation: {
      countInRange: reservationsInRange,
      countAllTime: totalReservations,
      bagsReserved: 0, // Not tracked in current model
      expectedArrivalToday: reservationsArrivingToday,
      amountPaidViaReservations: agr.totalAdvancePaid || 0, // This is the same as agreement advance
    },
    agreement: {
      countInRange: agreementsInRange,
      countAllTime: totalAgreements,
      charges: {
        paid: agr.totalAdvancePaid || 0,
        due: agr.dueStorageCharge || 0,
        total: agr.totalStorageCharge || 0,
      },
      bagCharges: {
        paid: agr.totalBagPaid || 0,
        due: agr.totalBagChargeDue || 0,
        total: agr.totalBagCharge || 0,
      },
      paldari: {
        paid: agr.totalHandlingPaid || 0,
        due: agr.totalHandlingDue || 0,
        total: agr.totalHandlingCharge || 0,
      },
      totals: {
        paid: (agr.totalAdvancePaid || 0) + (agr.totalBagPaid || 0) + (agr.totalHandlingPaid || 0),
        due: (agr.dueStorageCharge || 0) + (agr.totalBagChargeDue || 0) + (agr.totalHandlingDue || 0),
        total: (agr.totalStorageCharge || 0) + (agr.totalBagCharge || 0) + (agr.totalHandlingCharge || 0),
      },
    },
    rebate: {
      count: reb.count || 0,
      amount: reb.totalRebate || 0,
    },
    withdrawal: {
      countInRange: withdrawalsInRange,
      countAllTime: totalWithdrawals,
      bagsWithdrawn: wdr.totalBagsWithdrawn || 0,
      bagsWithdrawnAllTime: wdrAll.totalBagsWithdrawn || 0,
    },
    financial: {
      agreementAdvance: agr.totalAdvancePaid || 0,
      paldari: agr.totalHandlingPaid || 0,
      bagCharges: agr.totalBagPaid || 0,
      paymentReceiptsCount: pay.count || 0,
      paymentReceipts: pay.totalReceived || 0,
      expense: exp.totalExpenses || 0,
      totalPayments: totalMoneyIn,
    },
    transfer: {
      sentToOwner: transferOutward.totalAmount || 0,
      sentToStore: transferInward.totalAmount || 0,
    },
    dues: {
      totalAgreementAmount: Math.max(0, totalAgreementAmount),
      totalAmountCollected: Math.max(0, totalAmountCollected),
      totalAmountDue,
    },
    inventory: {
      totalAgreedBags: allTimeBags,
      totalWithdrawnBags: allTimeWithdrawnBags,
      remainingBags,
    },
    // Legacy fields for backward compatibility
    kpi: {
      totalReservations: reservationsInRange,
      totalAgreements: agreementsInRange,
      agreementQuintals: agr.totalQuintals || 0,
      agreementBags: agr.totalBags || 0,
      totalWithdrawalBags: wdr.totalBagsWithdrawn || 0,
      remainingBags,
      totalPaymentsReceived: pay.totalReceived || 0,
      totalExpenses: exp.totalExpenses || 0,
    },
    operational: {
      reservationsInRange,
      totalReservations,
      agreementsInRange,
      totalAgreements,
      withdrawalsInRange,
      totalWithdrawals,
    },
  };
}

/**
 * Get the actual unit IDs from the database dynamically.
 * @returns {Promise<{UNIT1: string|null, UNIT2: string|null}>}
 */
async function getUnitIds() {
  try {
    // Get distinct unit IDs from users (or could use agreements)
    const User = require('./user');
    const unitIds = await User.distinct('unitId');
    
    // Sort to ensure consistent ordering
    const sortedUnits = unitIds.filter(id => id).sort((a, b) => a.toString().localeCompare(b.toString()));
    
    return {
      UNIT1: sortedUnits[0]?.toString() || null,
      UNIT2: sortedUnits[1]?.toString() || null,
    };
  } catch (error) {
    console.error('Error fetching unit IDs:', error.message);
    return { UNIT1: null, UNIT2: null };
  }
}

/**
 * Send the daily report email with Unit 1 / Unit 2 columns.
 * @param {string} periodLabel - Human-readable period string
 */
async function sendReportEmails(unitId, periodLabel) {
  try {
    const org = await Organization.findOne().lean();
    if (!org) throw new Error('No organization found');

    const recipients = org.reportEmails || [];
    if (recipients.length === 0) {
      console.log('⚠️  No report email recipients configured — skipping send');
      return { success: false, error: 'No report email recipients configured' };
    }

    // Today's range
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(23, 59, 59, 999);

    // Get actual unit IDs from database
    const unitIds = await getUnitIds();
    
    if (!unitIds.UNIT1 && !unitIds.UNIT2) {
      console.log('⚠️  No units found in database — skipping report');
      return { success: false, error: 'No units found in database' };
    }

    // Generate data for both units in parallel
    const [unit1Data, unit2Data] = await Promise.all([
      generateReportData(unitIds.UNIT1, start, end),
      generateReportData(unitIds.UNIT2, start, end),
    ]);

    const html = buildDailyReportEmail(
      unit1Data, 
      unit2Data, 
      periodLabel, 
      org.systemSettings?.general?.systemName || 'CSMS',
      org.name || 'Cold Storage Management System'
    );

    const emailSvc = new EmailService();
    const result = await emailSvc.sendGenericEmail(
      recipients,
      `📊 ${org.systemSettings?.general?.systemName || org.name || 'CSMS'} Daily Report — ${periodLabel}`,
      html
    );

    if (result.success) {
      console.log(`✅ Daily report sent to ${recipients.length} recipient(s) — ${periodLabel}`);
    } else {
      console.error('❌ Failed to send daily report:', result.error);
    }

    return result;
  } catch (error) {
    console.error('❌ sendReportEmails error:', error.message);
    return { success: false, error: error.message };
  }
}

/**
 * Manually trigger the report for a specific unit (or all units).
 * Used by the "Send Now" button in the UI.
 * @param {string|null} unitId
 */
async function sendReportNow(unitId) {
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  const timeStr = now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const periodLabel = `Manual Send — ${dateStr} ${timeStr}`;

  const result = await sendReportEmails(unitId || null, periodLabel);
  return result.success
    ? { success: true, message: 'Report sent successfully', ...result }
    : { success: false, error: result.error || 'Failed to send report' };
}

/**
 * Start the daily cron jobs (9:00 AM and 9:00 PM, Asia/Kolkata).
 */
function scheduleDailyReports() {
  const timezone = 'Asia/Kolkata';

  // 9:00 AM
  cron.schedule(
    '0 9 * * *',
    async () => {
      const dateStr = new Date().toLocaleDateString('en-IN', { timeZone: timezone });
      console.log(`⏰ [CRON] Sending morning report — ${dateStr}`);
      await sendReportEmails(null, `Morning Report — ${dateStr}`);
    },
    { timezone }
  );

  // 9:00 PM
  cron.schedule(
    '0 21 * * *',
    async () => {
      const dateStr = new Date().toLocaleDateString('en-IN', { timeZone: timezone });
      console.log(`⏰ [CRON] Sending evening report — ${dateStr}`);
      await sendReportEmails(null, `Evening Report — ${dateStr}`);
    },
    { timezone }
  );

  console.log('📅 Daily report scheduler started (9:00 AM & 9:00 PM IST)');
}

module.exports = { scheduleDailyReports, sendReportNow };

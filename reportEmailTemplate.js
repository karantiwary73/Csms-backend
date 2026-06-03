/**
 * Daily Report Email Template
 * Generates an HTML email with CSMS daily summary data per unit.
 */

const formatCurrency = (val) => {
  const n = Number(val) || 0;
  return '₹' + n.toLocaleString('en-IN');
};

const formatNumber = (val) => {
  const n = Number(val) || 0;
  return n.toLocaleString('en-IN');
};

/**
 * Build the HTML email for daily report with Unit 1 / Unit 2 columns.
 * @param {Object} unit1 - report data for Unit 1
 * @param {Object} unit2 - report data for Unit 2
 * @param {string} periodLabel - e.g. "Morning Report — 12/03/2026"
 * @param {string} systemName  - system name from settings
 * @param {string} orgName     - organization name
 */
function buildDailyReportEmail(unit1, unit2, periodLabel, systemName, orgName) {
  const u1 = unit1 || {};
  const u2 = unit2 || {};

  const headerBg = '#1e1e2f';
  const accentGreen = '#10b981';
  const accentRed = '#ef4444';
  const accentBlue = '#4f46e5';

  // Helper to build a 4-column table row (Label, Unit1, Unit2, Total)
  const row = (label, v1, v2, cls) => {
    const c = cls ? ` class="${cls}"` : '';
    const total = (Number(v1) || 0) + (Number(v2) || 0);
    const v1Str = typeof v1 === 'string' ? v1 : formatNumber(v1);
    const v2Str = typeof v2 === 'string' ? v2 : formatNumber(v2);
    const totalStr = typeof v1 === 'string' ? formatNumber(total) : formatNumber(total);
    return `<tr><td>${label}</td><td style="text-align:right;font-weight:600"${c}>${v1Str}</td><td style="text-align:right;font-weight:600"${c}>${v2Str}</td><td style="text-align:right;font-weight:700"${c}>${totalStr}</td></tr>`;
  };

  const rowCurrency = (label, v1, v2, cls) => {
    const c = cls ? ` class="${cls}"` : '';
    const total = (Number(v1) || 0) + (Number(v2) || 0);
    return `<tr><td>${label}</td><td style="text-align:right;font-weight:600"${c}>${formatCurrency(v1)}</td><td style="text-align:right;font-weight:600"${c}>${formatCurrency(v2)}</td><td style="text-align:right;font-weight:700"${c}>${formatCurrency(total)}</td></tr>`;
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>${systemName || 'CSMS'} Daily Report</title>
<style>
  body { margin:0; padding:0; background:#f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; }
  .wrapper { max-width:780px; margin:24px auto; background:#fff; border-radius:12px; overflow:hidden; box-shadow:0 4px 20px rgba(0,0,0,0.08); }
  .header { background:${headerBg}; padding:32px 36px; color:#fff; }
  .header h1 { margin:0 0 4px 0; font-size:22px; font-weight:700; }
  .header p { margin:0; font-size:13px; color:#a0aec0; }
  .header .badge { display:inline-block; margin-top:12px; background:rgba(255,255,255,0.12); border-radius:20px; padding:4px 14px; font-size:12px; color:#e2e8f0; }
  .body { padding:28px 36px; }
  .section-title { font-size:13px; font-weight:700; text-transform:uppercase; letter-spacing:0.8px; color:#6b7280; margin:24px 0 14px 0; border-bottom:1px solid #e5e7eb; padding-bottom:8px; }
  .section-title:first-child { margin-top:0; }
  .t { width:100%; border-collapse:collapse; margin-bottom:24px; }
  .t th { text-align:left; font-size:11px; text-transform:uppercase; color:#9ca3af; padding:8px 10px; border-bottom:2px solid #e5e7eb; }
  .t th:not(:first-child) { text-align:right; }
  .t td { padding:10px 10px; font-size:13px; border-bottom:1px solid #f3f4f6; color:#374151; }
  .g { color:${accentGreen}; }
  .r { color:${accentRed}; }
  .b { color:${accentBlue}; }
  .total-row td { font-weight:700; font-size:14px; border-top:2px solid #e5e7eb; background:#f9fafb; }
  .disclaimer { font-size:11px; color:#6b7280; margin:8px 0 16px 0; line-height:1.5; }
  .footer { background:#f8fafc; padding:18px 36px; text-align:center; font-size:11px; color:#9ca3af; border-top:1px solid #e5e7eb; }
</style>
</head>
<body>
<div class="wrapper">

  <!-- Header -->
  <div class="header">
    <h1>📊 ${systemName || 'CSMS'} Daily Report</h1>
    <p>${orgName || 'Cold Storage Management System'}</p>
    <span class="badge">📅 ${periodLabel}</span>
  </div>

  <div class="body">

    <!-- Operational Summary -->
    <p class="section-title">Operational Summary</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${row('Reservations (In Period)', u1.reservation?.countInRange || 0, u2.reservation?.countInRange || 0)}
        ${row('Agreements (In Period)', u1.agreement?.countInRange || 0, u2.agreement?.countInRange || 0)}
        ${row('Withdrawals (In Period)', u1.withdrawal?.countInRange || 0, u2.withdrawal?.countInRange || 0)}
        ${row('Reservations (All Time)', u1.reservation?.countAllTime || 0, u2.reservation?.countAllTime || 0)}
        ${row('Agreements (All Time)', u1.agreement?.countAllTime || 0, u2.agreement?.countAllTime || 0)}
        ${row('Withdrawals (All Time)', u1.withdrawal?.countAllTime || 0, u2.withdrawal?.countAllTime || 0)}
      </tbody>
    </table>

    <!-- Reservation Summary -->
    <p class="section-title">Reservation Summary</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${row('Number of Reservations', u1.reservation?.countInRange || 0, u2.reservation?.countInRange || 0)}
        ${row('Total Bags Reserved', u1.reservation?.bagsReserved || 0, u2.reservation?.bagsReserved || 0)}
        ${row('Expected Arrival Today', u1.reservation?.expectedArrivalToday || 0, u2.reservation?.expectedArrivalToday || 0)}
        ${rowCurrency('Amount Paid via Reservations *', u1.reservation?.amountPaidViaReservations || 0, u2.reservation?.amountPaidViaReservations || 0)}
      </tbody>
    </table>
    <p class="disclaimer">* The reservation amount and agreement advance payment may cause errors in calculation. The agreement advance payment is the same as the amount collected at time of reservation, and the same is converted into agreement advance/Storage Advance Payments.</p>

    <!-- Agreement Summary -->
    <p class="section-title">Agreement Summary</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${row('Number of Agreements', u1.agreement?.countInRange || 0, u2.agreement?.countInRange || 0)}
        ${rowCurrency('Storage Advance Payments', u1.agreement?.charges?.paid || 0, u2.agreement?.charges?.paid || 0, 'g')}
        ${rowCurrency('Storage Charges Dues', u1.agreement?.charges?.due || 0, u2.agreement?.charges?.due || 0, 'r')}
        ${rowCurrency('Storage Charges - Total', u1.agreement?.charges?.total || 0, u2.agreement?.charges?.total || 0)}
        ${rowCurrency('Bag Charges - Paid', u1.agreement?.bagCharges?.paid || 0, u2.agreement?.bagCharges?.paid || 0, 'g')}
        ${rowCurrency('Bag Charges - Dues', u1.agreement?.bagCharges?.due || 0, u2.agreement?.bagCharges?.due || 0, 'r')}
        ${rowCurrency('Bag Charges - Total', u1.agreement?.bagCharges?.total || 0, u2.agreement?.bagCharges?.total || 0)}
        ${rowCurrency('Paldari - Paid', u1.agreement?.paldari?.paid || 0, u2.agreement?.paldari?.paid || 0, 'g')}
        ${rowCurrency('Paldari - Dues', u1.agreement?.paldari?.due || 0, u2.agreement?.paldari?.due || 0, 'r')}
        ${rowCurrency('Paldari - Total', u1.agreement?.paldari?.total || 0, u2.agreement?.paldari?.total || 0)}
      </tbody>
      <tbody>
        <tr class="total-row">
          <td>Grand Total - Paid</td>
          <td style="text-align:right;color:${accentGreen}">${formatCurrency(u1.agreement?.totals?.paid || 0)}</td>
          <td style="text-align:right;color:${accentGreen}">${formatCurrency(u2.agreement?.totals?.paid || 0)}</td>
          <td style="text-align:right;color:${accentGreen}">${formatCurrency((u1.agreement?.totals?.paid || 0) + (u2.agreement?.totals?.paid || 0))}</td>
        </tr>
        <tr class="total-row">
          <td>Grand Total - Dues</td>
          <td style="text-align:right;color:${accentRed}">${formatCurrency(u1.agreement?.totals?.due || 0)}</td>
          <td style="text-align:right;color:${accentRed}">${formatCurrency(u2.agreement?.totals?.due || 0)}</td>
          <td style="text-align:right;color:${accentRed}">${formatCurrency((u1.agreement?.totals?.due || 0) + (u2.agreement?.totals?.due || 0))}</td>
        </tr>
        <tr class="total-row">
          <td>Grand Total - Total</td>
          <td style="text-align:right">${formatCurrency(u1.agreement?.totals?.total || 0)}</td>
          <td style="text-align:right">${formatCurrency(u2.agreement?.totals?.total || 0)}</td>
          <td style="text-align:right">${formatCurrency((u1.agreement?.totals?.total || 0) + (u2.agreement?.totals?.total || 0))}</td>
        </tr>
      </tbody>
    </table>

    <!-- Rebate Summary -->
    <p class="section-title">Rebate Summary</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${row('Number of Rebates', u1.rebate?.count || 0, u2.rebate?.count || 0)}
        ${rowCurrency('Rebated Amount', u1.rebate?.amount || 0, u2.rebate?.amount || 0, 'r')}
      </tbody>
    </table>

    <!-- Withdrawal Summary -->
    <p class="section-title">Withdrawal Summary</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${row('Number of Withdrawals', u1.withdrawal?.countInRange || 0, u2.withdrawal?.countInRange || 0)}
        ${row('Total Bags Withdrawn', u1.withdrawal?.bagsWithdrawn || 0, u2.withdrawal?.bagsWithdrawn || 0)}
      </tbody>
    </table>

    <!-- Financial Summary -->
    <p class="section-title">Financial Summary</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${rowCurrency('Agreement Advance #', u1.financial?.agreementAdvance || 0, u2.financial?.agreementAdvance || 0, 'g')}
        ${rowCurrency('Paldari', u1.financial?.paldari || 0, u2.financial?.paldari || 0, 'g')}
        ${rowCurrency('Bag Charges', u1.financial?.bagCharges || 0, u2.financial?.bagCharges || 0, 'g')}
        ${row('Number of Payment Receipts', u1.financial?.paymentReceiptsCount || 0, u2.financial?.paymentReceiptsCount || 0)}
        ${rowCurrency('Payment Receipts (Exit Pass)', u1.financial?.paymentReceipts || 0, u2.financial?.paymentReceipts || 0, 'g')}
        ${rowCurrency('Expense', u1.financial?.expense || 0, u2.financial?.expense || 0, 'r')}
      </tbody>
      <tbody>
        <tr class="total-row">
          <td>Total Payments</td>
          <td style="text-align:right;color:${accentGreen}">${formatCurrency(u1.financial?.totalPayments || 0)}</td>
          <td style="text-align:right;color:${accentGreen}">${formatCurrency(u2.financial?.totalPayments || 0)}</td>
          <td style="text-align:right;color:${accentGreen}">${formatCurrency((u1.financial?.totalPayments || 0) + (u2.financial?.totalPayments || 0))}</td>
        </tr>
      </tbody>
    </table>
    <p class="disclaimer"># Agreement Advance is the same as the amount collected at time of reservation.</p>

    <!-- Transfer Summary -->
    <p class="section-title">Transfer Summary</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${rowCurrency('Sent to Owner', u1.transfer?.sentToOwner || 0, u2.transfer?.sentToOwner || 0)}
        ${rowCurrency('Sent to Store', u1.transfer?.sentToStore || 0, u2.transfer?.sentToStore || 0)}
      </tbody>
    </table>

    <!-- Dues Report -->
    <p class="section-title">Dues Report</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${rowCurrency('Total Agreement Amount', u1.dues?.totalAgreementAmount || 0, u2.dues?.totalAgreementAmount || 0)}
        ${rowCurrency('Total Amount Collected', u1.dues?.totalAmountCollected || 0, u2.dues?.totalAmountCollected || 0, 'g')}
        ${rowCurrency('Total Amount Due', u1.dues?.totalAmountDue || 0, u2.dues?.totalAmountDue || 0, 'r')}
      </tbody>
    </table>

    <!-- Inventory Overview -->
    <p class="section-title">Inventory Overview</p>
    <table class="t">
      <thead><tr><th>Category</th><th style="text-align:right">Unit 1</th><th style="text-align:right">Unit 2</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>
        ${row('Total Agreed Bags', u1.inventory?.totalAgreedBags || 0, u2.inventory?.totalAgreedBags || 0)}
        ${row('Total Withdrawn Bags', u1.inventory?.totalWithdrawnBags || 0, u2.inventory?.totalWithdrawnBags || 0)}
        ${row('Remaining Bags', u1.inventory?.remainingBags || 0, u2.inventory?.remainingBags || 0, 'b')}
      </tbody>
    </table>

  </div>

  <!-- Footer -->
  <div class="footer">
    <p>This is an automated daily report from <strong>${orgName || 'CSMS'}</strong>.</p>
    <p>Generated on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
  </div>

</div>
</body>
</html>`;
}

module.exports = { buildDailyReportEmail };

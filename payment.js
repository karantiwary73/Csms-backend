const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  paymentId: {
    type: String,
    required: true,
    unique: true
  },
  agreementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agreement',
    required: true
  },
  paymentDate: {
    type: Date,
    required: true,
    default: Date.now
  },
  paymentMode: {
    type: String,
    required: true,
    enum: ['Cash', 'UPI', 'Credit', 'Debit Card', 'Bank Transfer', 'Cheque', 'Other']
  },
  payableAmount: {
    type: Number,
    required: true,
    min: 0
  },
  amountPaid: {
    type: Number,
    required: true,
    min: 0
  },
  remainingDue: {
    type: Number,
    required: true,
    min: 0
  },
  receiptNumber: {
    type: String,
    required: true,
    unique: true
  },
  notes: {
    type: String,
    maxlength: 500
  },
  // Snapshot data for historical accuracy
  customerSnapshot: {
    name: String,
    fatherName: String,
    mobile: String,
    address: {
      line1: String,
      line2: String,
      city: String,
      district: String
    }
  },
  agreementSnapshot: {
    agreementNumber: String,
    reservationNumber: String,
    lotNumber: String,
    weight: Number,
    numberOfBags: Number,
    totalCharge: Number
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  createdByName: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['active', 'voided'],
    default: 'active'
  },
  voidedBy: {
    type: String
  },
  voidedAt: {
    type: Date
  },
  voidReason: {
    type: String,
    maxlength: 500
  }
}, {
  timestamps: true
});

// Index for efficient queries
paymentSchema.index({ agreementId: 1 });
paymentSchema.index({ paymentDate: -1 });
paymentSchema.index({ 'customerSnapshot.name': 1 });
paymentSchema.index({ 'customerSnapshot.mobile': 1 });
paymentSchema.index({ status: 1 });

module.exports = mongoose.model('Payment', paymentSchema);
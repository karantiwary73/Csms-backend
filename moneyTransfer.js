const mongoose = require('mongoose');

const moneyTransferSchema = new mongoose.Schema({
  transferId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  date: {
    type: Date,
    required: true,
    index: true
  },
  type: {
    type: String,
    required: true,
    enum: ['INWARD', 'OUTWARD'],
    index: true
  },
  mode: {
    type: String,
    required: true,
    maxlength: 20
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  onRequestOf: {
    type: String,
    required: true,
    maxlength: 32
  },
  referenceNumber: {
    type: String,
    default: '',
    maxlength: 32
  },
  createdBy: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  unitId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true,
    index: true
  },
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true
  }
});

// Indexes for efficient queries
moneyTransferSchema.index({ date: -1 });
moneyTransferSchema.index({ unitId: 1, date: -1 });
moneyTransferSchema.index({ type: 1, unitId: 1 });

const MoneyTransfer = mongoose.model('MoneyTransfer', moneyTransferSchema);

module.exports = MoneyTransfer;

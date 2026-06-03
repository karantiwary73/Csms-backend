const mongoose = require('mongoose');

const expenditureSchema = new mongoose.Schema({
  expenseId: {
    type: String,
    required: true,
    maxlength: 30,
    index: true,
    unique: true
  },
  unitId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true,
    index: true
  },
  expenseType: {
    type: String,
    required: true,
    maxlength: 30,
    index: true
  },
  expenseDate: {
    type: Date,
    required: true,
    default: Date.now,
    index: true
  },
  expenseDescription: {
    type: String,
    required: true,
    maxlength: 100
  },
  paymentMode: {
    type: String,
    required: true,
    maxlength: 100
  },
  paymentApproval: {
    type: String,
    required: true,
    ref: 'User'
  },
  paidTo: {
    type: String,
    required: true,
    maxlength: 100
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for efficient queries - ONLY by unitId, not organizationId
expenditureSchema.index({ expenseDate: -1 });
expenditureSchema.index({ unitId: 1, expenseDate: -1 });
expenditureSchema.index({ expenseType: 1, unitId: 1 });

const Expenditure = mongoose.model('Expenditure', expenditureSchema);

module.exports = Expenditure;

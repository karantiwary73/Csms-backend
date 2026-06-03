const mongoose = require('mongoose');

const withdrawalSchema = new mongoose.Schema({
  withdrawalId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  agreementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agreement',
    required: true,
    index: true
  },
  lotNumber: {
    type: String,
    required: true,
    index: true
  },
  bagsBeforeWithdrawal: {
    type: Number,
    required: true,
    min: 0
  },
  bagsWithdrawn: {
    type: Number,
    required: true,
    min: 1
  },
  bagsRemaining: {
    type: Number,
    required: true,
    min: 0
  },
  dispatchDate: {
    type: Date,
    required: true
  },
  notes: {
    type: String,
    default: ''
  },
  createdBy: {
    type: String,
    required: true
  },
  createdOn: {
    type: Date,
    default: Date.now
  },
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: true
  }
});

// Indexes for efficient queries
withdrawalSchema.index({ createdOn: -1 });
withdrawalSchema.index({ dispatchDate: -1 });
withdrawalSchema.index({ organizationId: 1, createdOn: -1 });

const Withdrawal = mongoose.model('Withdrawal', withdrawalSchema);

module.exports = Withdrawal;

/**
 * Storage Transfer Model
 * 
 * Tracks movement of bags between storage locations
 * - Maintains complete audit trail
 * - Immutable records for compliance
 */

const mongoose = require('mongoose');

const storageTransferSchema = new mongoose.Schema({
  agreementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agreement',
    required: true,
    index: true
  },
  
  transferDate: {
    type: Date,
    default: Date.now,
    required: true,
    index: true
  },
  
  transferredBy: {
    type: String,
    required: true,
    maxlength: 100,
    description: 'User who performed the transfer'
  },
  
  fromLocation: {
    storageAllocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StorageAllocation'
    },
    level1: { type: String, required: true, maxlength: 6 },
    level2: { type: String, required: true, maxlength: 6 },
    level3: { type: String, required: true, maxlength: 6 }
  },
  
  toLocation: {
    storageAllocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StorageAllocation'
    },
    level1: { type: String, maxlength: 6 },
    level2: { type: String, maxlength: 6 },
    level3: { type: String, maxlength: 6 }
  },
  
  numberOfBags: {
    type: Number,
    required: true,
    min: 1
  },
  
  reason: {
    type: String,
    maxlength: 255,
    description: 'Reason for transfer (e.g., Reorganization, Maintenance)'
  }
}, {
  timestamps: true,
  collection: 'storageTransfers'
});

// Indexes for efficient queries
storageTransferSchema.index({ agreementId: 1, transferDate: -1 });
storageTransferSchema.index({ 'fromLocation.storageAllocationId': 1 });
storageTransferSchema.index({ 'toLocation.storageAllocationId': 1 });

// Prevent modification of transfer records (immutable audit trail)
storageTransferSchema.pre('save', function() {
  if (!this.isNew) {
    throw new Error('Transfer records cannot be modified');
  }
});

const StorageTransfer = mongoose.model('StorageTransfer', storageTransferSchema);

module.exports = StorageTransfer;

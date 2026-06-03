/**
 * Rebate Model
 * 
 * Stores financial rebate adjustments applied to agreements
 * - Separate from agreement data for audit trail
 * - Only affects net payable amount
 * - Preserves original agreement charges
 */

const mongoose = require('mongoose');

const rebateSchema = new mongoose.Schema(
  {
    // Reference to Agreement
    agreementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agreement',
      required: true,
      index: true
    },
    
    // Agreement reference for quick lookup
    agreementNumber: {
      type: String,
      required: true,
      index: true,
      description: 'Agreement number for easy reference'
    },
    
    // Financial Details
    originalPayableAmount: {
      type: Number,
      required: true,
      min: 0,
      description: 'Original payable amount before rebate'
    },
    
    rebateAmount: {
      type: Number,
      required: true,
      min: 0,
      description: 'Rebate amount applied'
    },
    
    rebatePerQuintalRate: {
      type: Number,
      min: 0,
      description: 'Rebate rate per quintal (optional)'
    },
    
    rebatedStorageCharge: {
      type: Number,
      required: true,
      min: 0,
      description: 'Storage charge after rebate'
    },
    
    netPayableAfterRebate: {
      type: Number,
      required: true,
      min: 0,
      description: 'Final payable amount after rebate'
    },
    
    // Rebate Details
    rebateReason: {
      type: String,
      maxlength: 500,
      description: 'Reason for issuing rebate'
    },
    
    rebateType: {
      type: String,
      enum: ['amount', 'rate'],
      required: true,
      description: 'Whether rebate was applied by amount or rate'
    },
    
    // Audit fields
    issuedBy: {
      type: String,
      required: true,
      description: 'User who issued the rebate'
    },
    
    issuedOn: {
      type: Date,
      default: Date.now,
      index: true,
      description: 'When rebate was issued'
    },
    
    // Status tracking
    status: {
      type: String,
      enum: ['active', 'cancelled'],
      default: 'active',
      description: 'Rebate status'
    },
    
    // Cancellation details (if needed)
    cancelledBy: {
      type: String,
      description: 'User who cancelled the rebate'
    },
    
    cancelledOn: {
      type: Date,
      description: 'When rebate was cancelled'
    },
    
    cancellationReason: {
      type: String,
      maxlength: 500,
      description: 'Reason for cancelling rebate'
    }
  },
  {
    collection: 'rebates',
    timestamps: true
  }
);

// Indexes for efficient queries
rebateSchema.index({ agreementId: 1, issuedOn: -1 });
rebateSchema.index({ agreementNumber: 1, issuedOn: -1 });
rebateSchema.index({ issuedOn: -1 });
rebateSchema.index({ status: 1, issuedOn: -1 });

// Virtual for formatted rebate amount
rebateSchema.virtual('formattedRebateAmount').get(function() {
  return `₹${this.rebateAmount.toLocaleString('en-IN')}`;
});

// Virtual for formatted net payable
rebateSchema.virtual('formattedNetPayable').get(function() {
  return `₹${this.netPayableAfterRebate.toLocaleString('en-IN')}`;
});

// Pre-save middleware for validation
rebateSchema.pre('save', function() {
  // Ensure rebate amount doesn't exceed original payable
  if (this.rebateAmount > this.originalPayableAmount) {
    throw new Error('Rebate amount cannot exceed original payable amount');
  }
  
  // Ensure net payable is not negative
  if (this.netPayableAfterRebate < 0) {
    throw new Error('Net payable amount cannot be negative');
  }
});

module.exports = mongoose.model('Rebate', rebateSchema);
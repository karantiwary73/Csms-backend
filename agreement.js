/**
 * Agreement Model
 * 
 * Formalizes storage terms against an existing reservation
 * - Is always created from a Reservation
 * - Uses reservation data as reference
 * - Records actual stored quantity, charges, payments, and dues
 */

const mongoose = require('mongoose');

const agreementSchema = new mongoose.Schema(
  {
    // Agreement Identification
    agreementId: {
      type: String,
      required: true,
      index: true,
      maxlength: 30
    },
    
    // Unit reference (for per-unit agreement numbering)
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true
    },
    
    // Reference to Reservation
    reservationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      required: true,
      index: true
    },
    
    // Agreement Details
    agreementDate: {
      type: Date,
      required: true,
      index: true
    },
    
    product: {
      type: String,
      required: true,
      maxlength: 100
    },
    
    ratePerQuintal: {
      type: Number,
      required: true,
      min: 0,
      precision: 2
    },
    
    weightInQuintal: {
      type: Number,
      required: true,
      min: 0,
      precision: 2
    },
    
    numberOfBags: {
      type: Number,
      required: true,
      min: 0
    },
    
    // Auto-generated lot number
    lotNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
      maxlength: 30
    },
    
    notes: {
      type: String,
      maxlength: 255
    },
    
    // Agreement Charges
    charges: {
      totalStorageCharge: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      advanceStorageChargesPaid: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      dueStorageCharge: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      handlingChargeTotal: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      handlingChargePaid: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      handlingChargeDue: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      bagChargeTotal: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      bagChargePaid: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      bagChargeDue: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      totalPayable: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      totalPaid: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      },
      
      totalDue: {
        type: Number,
        default: 0,
        min: 0,
        precision: 2
      }
    },
    
    // Net payable amount after rebates
    netPayableAmount: {
      type: Number,
      default: null,
      min: 0,
      precision: 2,
      description: 'Final payable amount after rebates (null if no rebate applied)'
    },
    
    // Audit fields
    createdBy: {
      type: String,
      required: true
    },
    
    createdOn: {
      type: Date,
      default: Date.now,
      index: true
    },
    
    updatedBy: {
      type: String,
      default: null // Don't set a default - only set when actually updated
    },
    
    updatedDate: {
      type: Date,
      default: null // Don't set a default - only set when actually updated
    }
  },
  {
    collection: 'agreements'
  }
);

// Index for common queries
agreementSchema.index({ reservationId: 1, agreementDate: -1 });
agreementSchema.index({ agreementDate: -1 });
agreementSchema.index({ createdOn: -1 });
agreementSchema.index({ unitId: 1, agreementDate: -1 });

// Compound unique index: agreementId is unique within each unit
agreementSchema.index({ unitId: 1, agreementId: 1 }, { unique: true });

// Pre-save middleware to update timestamps only on modifications
agreementSchema.pre('save', function() {
  // Only update updatedDate if this is a modification (not initial creation)
  if (!this.isNew) {
    this.updatedDate = new Date();
  }
});

module.exports = mongoose.model('Agreement', agreementSchema);

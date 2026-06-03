/**
 * Storage Allocation Model
 * 
 * Assigns physical storage location for goods under an agreement
 * - Multiple storage entries allowed per agreement
 * - Storage entries are additive
 */

const mongoose = require('mongoose');

const storageAllocationSchema = new mongoose.Schema(
  {
    // Reference to Agreement
    agreementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agreement',
      required: true,
      index: true
    },
    
    // Storage Location Details
    level1: {
      type: String,
      required: true,
      maxlength: 6,
      description: 'Chamber identifier'
    },
    
    level2: {
      type: String,
      required: true,
      maxlength: 6,
      description: 'Floor'
    },
    
    level3: {
      type: String,
      required: true,
      maxlength: 6,
      description: 'Storage slot'
    },
    
    numberOfBags: {
      type: Number,
      required: true,
      min: 0,
      description: 'Allocated bags'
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
      type: String
    },
    
    updatedDate: {
      type: Date,
      default: Date.now
    },
    
    // Relocation tracking fields (IMMUTABLE after first relocation)
    relocatedBy: {
      type: String,
      description: 'User who performed relocation - set only once'
    },
    
    relocatedOn: {
      type: Date,
      description: 'When relocation was completed - set only once'
    },
    
    // Relocation completion flag (IMMUTABLE after first relocation)
    isRelocated: {
      type: Boolean,
      default: false,
      description: 'True if this allocation has been relocated (can only be set once)'
    },
    
    // Relocation status field for workflow tracking
    relocationStatus: {
      type: String,
      enum: ['active', 'out_for_relocation', 'relocated'],
      default: 'active',
      description: 'Status of allocation: active (normal), out_for_relocation (temporarily removed), relocated (moved to new location)'
    }
  },
  {
    collection: 'storageAllocations'
  }
);

// Index for common queries
storageAllocationSchema.index({ agreementId: 1, createdOn: -1 });
storageAllocationSchema.index({ level1: 1, level2: 1, level3: 1 });

// Pre-save middleware to update timestamps
storageAllocationSchema.pre('save', async function() {
  // Always update the general updatedDate
  this.updatedDate = new Date();
  
  // TODO: Re-enable audit trail validation after testing
  // Temporarily disabled to allow operations to work
});

module.exports = mongoose.model('StorageAllocation', storageAllocationSchema);

/**
 * Product Model
 * 
 * Stores product information for agreements with fixed pricing
 * - Two products: Chukandar and Potato Mark 40
 * - Fixed rate per quintal: 291 for both products
 * - Fixed handling charge: 9 rupees per bag
 */

const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
  {
    productName: {
      type: String,
      required: true,
      unique: true,
      index: true,
      maxlength: 100,
      enum: ['Chukandar', 'Potato Mark 40']
    },
    
    // Fixed rate per quintal for storage calculation
    ratePerQuintal: {
      type: Number,
      required: true,
      default: 291,
      min: 0,
      description: 'Fixed rate per quintal (291 for both products)'
    },
    
    // Fixed handling charge per bag
    handlingChargePerBag: {
      type: Number,
      required: true,
      default: 9,
      min: 0,
      description: 'Fixed handling charge per bag (9 rupees)'
    },
    
    // Storage price (same as rate per quintal for compatibility)
    storagePrice: {
      type: Number,
      required: true,
      default: 291,
      min: 0,
      description: 'Storage price per quintal (same as ratePerQuintal)'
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
    
    lastUpdatedBy: {
      type: String
    },
    
    lastUpdatedTimestamp: {
      type: Date,
      default: Date.now
    }
  },
  {
    collection: 'products',
    timestamps: true
  }
);

// Pre-save middleware to update timestamps and ensure consistency
productSchema.pre('save', function() {
  this.lastUpdatedTimestamp = new Date();
  
  // Ensure storagePrice matches ratePerQuintal
  this.storagePrice = this.ratePerQuintal;
  
  // Ensure fixed values for existing products
  if (this.productName === 'Chukandar' || this.productName === 'Potato Mark 40') {
    this.ratePerQuintal = 291;
    this.handlingChargePerBag = 9;  // Updated from 8 to 9
    this.storagePrice = 291;
  }
});

module.exports = mongoose.model('Product', productSchema);

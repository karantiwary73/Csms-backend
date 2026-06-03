/**
 * Product Service
 * 
 * Business logic for product management and charge calculations
 * - Fixed pricing: 291 per quintal, 9 per bag handling
 * - Auto-calculation of storage and handling charges
 * - Manual entry for bag charges
 */

const Product = require('./product');

/**
 * Get all available products
 */
async function getAllProducts() {
  try {
    const products = await Product.find().sort({ productName: 1 });
    return products;
  } catch (error) {
    console.error('❌ Error fetching products:', error.message);
    throw error;
  }
}

/**
 * Get product by name
 */
async function getProductByName(productName) {
  try {
    const product = await Product.findOne({ productName });
    return product;
  } catch (error) {
    console.error('❌ Error fetching product:', error.message);
    throw error;
  }
}

/**
 * Create new product
 */
async function createProduct(productData, userName) {
  try {
    const product = new Product({
      productName: productData.productName,
      ratePerQuintal: productData.ratePerQuintal || 291,
      handlingChargePerBag: productData.handlingChargePerBag || 9,
      storagePrice: productData.storagePrice || productData.ratePerQuintal || 291,
      createdBy: userName,
      createdOn: new Date(),
      lastUpdatedBy: userName,
      lastUpdatedTimestamp: new Date()
    });

    await product.save();
    console.log('✅ Product created:', product.productName);
    return product;
  } catch (error) {
    console.error('❌ Error creating product:', error.message);
    throw error;
  }
}

/**
 * Update product
 */
async function updateProduct(productId, updateData, userName) {
  try {
    const product = await Product.findByIdAndUpdate(
      productId,
      {
        ...updateData,
        lastUpdatedBy: userName,
        lastUpdatedTimestamp: new Date()
      },
      { returnDocument: 'after' }
    );

    if (!product) {
      throw new Error('Product not found');
    }

    console.log('✅ Product updated:', product.productName);
    return product;
  } catch (error) {
    console.error('❌ Error updating product:', error.message);
    throw error;
  }
}

/**
 * Delete product
 */
async function deleteProduct(productId) {
  try {
    const product = await Product.findByIdAndDelete(productId);

    if (!product) {
      throw new Error('Product not found');
    }

    console.log('✅ Product deleted:', product.productName);
    return product;
  } catch (error) {
    console.error('❌ Error deleting product:', error.message);
    throw error;
  }
}

/**
 * Initialize default products if they don't exist
 */
async function initializeDefaultProducts() {
  try {
    const existingProducts = await Product.countDocuments();
    
    if (existingProducts === 0) {
      console.log('📦 Initializing default products...');
      
      const defaultProducts = [
        {
          productName: 'Chukandar',
          ratePerQuintal: 291,
          handlingChargePerBag: 9,
          storagePrice: 291,
          createdBy: 'System',
          createdOn: new Date(),
          lastUpdatedBy: 'System',
          lastUpdatedTimestamp: new Date()
        },
        {
          productName: 'Potato Mark 40',
          ratePerQuintal: 291,
          handlingChargePerBag: 9,
          storagePrice: 291,
          createdBy: 'System',
          createdOn: new Date(),
          lastUpdatedBy: 'System',
          lastUpdatedTimestamp: new Date()
        }
      ];

      await Product.insertMany(defaultProducts);
      console.log('✅ Default products initialized');
    }
  } catch (error) {
    console.error('❌ Error initializing products:', error.message);
    throw error;
  }
}

/**
 * Calculate agreement charges based on product, weight, and bags
 * 
 * @param {string} productName - Name of the product
 * @param {number} weightInQuintal - Weight in quintals
 * @param {number} numberOfBags - Number of bags
 * @param {number} bagChargeTotal - Manual bag charges (optional)
 * @param {number} advanceStorageChargesPaid - Advance payment (optional)
 * @param {number} handlingChargePaid - Handling charge paid (optional)
 * @param {number} bagChargePaid - Bag charge paid (optional)
 * @returns {object} Calculated charges object
 */
async function calculateAgreementCharges(
  productName, 
  weightInQuintal, 
  numberOfBags, 
  bagChargeTotal = 0,
  advanceStorageChargesPaid = 0,
  handlingChargePaid = 0,
  bagChargePaid = 0
) {
  try {
    // Get product details
    const product = await getProductByName(productName);
    if (!product) {
      throw new Error(`Product not found: ${productName}`);
    }

    // Fixed rates
    const RATE_PER_QUINTAL = product.ratePerQuintal; // 291
    const HANDLING_CHARGE_PER_BAG = product.handlingChargePerBag; // 9

    console.log('🔍 DEBUG: HANDLING_CHARGE_PER_BAG from database:', HANDLING_CHARGE_PER_BAG);
    console.log('🔍 DEBUG: Product object:', JSON.stringify(product, null, 2));

    // Auto-calculated charges
    const totalStorageCharge = Math.round(weightInQuintal * RATE_PER_QUINTAL * 100) / 100;
    const handlingChargeTotal = Math.round(numberOfBags * HANDLING_CHARGE_PER_BAG * 100) / 100;
    
    console.log('🔍 DEBUG: Calculated handlingChargeTotal:', handlingChargeTotal, '(', numberOfBags, '×', HANDLING_CHARGE_PER_BAG, ')');

    // Initialize charges object
    const charges = {
      // Storage charges (auto-calculated based on weight)
      totalStorageCharge: totalStorageCharge,
      advanceStorageChargesPaid: Math.round(advanceStorageChargesPaid * 100) / 100,
      dueStorageCharge: 0, // Will be calculated

      // Handling charges (auto-calculated based on bags)
      handlingChargeTotal: handlingChargeTotal,
      handlingChargePaid: Math.round(handlingChargePaid * 100) / 100,
      handlingChargeDue: 0, // Will be calculated

      // Bag charges (manual entry)
      bagChargeTotal: Math.round(bagChargeTotal * 100) / 100,
      bagChargePaid: Math.round(bagChargePaid * 100) / 100,
      bagChargeDue: 0, // Will be calculated

      // Totals (will be calculated)
      totalPayable: 0,
      totalPaid: 0,
      totalDue: 0
    };

    // Calculate due amounts
    charges.dueStorageCharge = Math.round((charges.totalStorageCharge - charges.advanceStorageChargesPaid) * 100) / 100;
    charges.handlingChargeDue = Math.round((charges.handlingChargeTotal - charges.handlingChargePaid) * 100) / 100;
    charges.bagChargeDue = Math.round((charges.bagChargeTotal - charges.bagChargePaid) * 100) / 100;

    // Calculate totals
    charges.totalPayable = Math.round((charges.totalStorageCharge + charges.handlingChargeTotal + charges.bagChargeTotal) * 100) / 100;
    charges.totalPaid = Math.round((charges.advanceStorageChargesPaid + charges.handlingChargePaid + charges.bagChargePaid) * 100) / 100;
    charges.totalDue = Math.round((charges.totalPayable - charges.totalPaid) * 100) / 100;

    console.log('🧮 Charges calculated:');
    console.log(`   - Product: ${productName} (₹${RATE_PER_QUINTAL}/quintal, ₹${HANDLING_CHARGE_PER_BAG}/bag)`);
    console.log(`   - Weight: ${weightInQuintal} quintals → Storage: ₹${charges.totalStorageCharge}`);
    console.log(`   - Bags: ${numberOfBags} → Handling: ₹${charges.handlingChargeTotal}`);
    console.log(`   - Manual Bag Charges: ₹${charges.bagChargeTotal}`);
    console.log(`   - Total Payable: ₹${charges.totalPayable}`);
    console.log(`   - Total Paid: ₹${charges.totalPaid}`);
    console.log(`   - Total Due: ₹${charges.totalDue}`);

    return charges;
  } catch (error) {
    console.error('❌ Error calculating charges:', error.message);
    throw error;
  }
}

/**
 * Recalculate charges when payment amounts change
 */
function recalculateCharges(charges) {
  try {
    // Recalculate due amounts
    charges.dueStorageCharge = Math.round((charges.totalStorageCharge - charges.advanceStorageChargesPaid) * 100) / 100;
    charges.handlingChargeDue = Math.round((charges.handlingChargeTotal - charges.handlingChargePaid) * 100) / 100;
    charges.bagChargeDue = Math.round((charges.bagChargeTotal - charges.bagChargePaid) * 100) / 100;

    // Recalculate totals
    charges.totalPayable = Math.round((charges.totalStorageCharge + charges.handlingChargeTotal + charges.bagChargeTotal) * 100) / 100;
    charges.totalPaid = Math.round((charges.advanceStorageChargesPaid + charges.handlingChargePaid + charges.bagChargePaid) * 100) / 100;
    charges.totalDue = Math.round((charges.totalPayable - charges.totalPaid) * 100) / 100;

    return charges;
  } catch (error) {
    console.error('❌ Error recalculating charges:', error.message);
    throw error;
  }
}

module.exports = {
  getAllProducts,
  getProductByName,
  createProduct,
  updateProduct,
  deleteProduct,
  initializeDefaultProducts,
  calculateAgreementCharges,
  recalculateCharges
};
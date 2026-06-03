/**
 * Product Routes
 * 
 * Provides endpoints for product management and charge calculations:
 * - GET /api/products - Get all available products
 * - GET /api/products/:productName - Get product details
 * - POST /api/products - Create new product
 * - PUT /api/products/:productId - Update product
 * - DELETE /api/products/:productId - Delete product
 * - POST /api/products/calculate-charges - Calculate agreement charges
 */

const express = require('express');
const router = express.Router();
const authenticateToken = require('./authenticateToken');
const { requireRole } = require('./requireRole');
const productService = require('./productService');

/**
 * GET /api/products
 * 
 * Get all available products with pricing information
 * 
 * Response:
 * - 200: List of products with rates and charges
 * - 401: Authentication required
 * - 500: Server error
 */
router.get(
  '/',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      console.log('📦 Products list request received');

      const products = await productService.getAllProducts();

      console.log(`✅ Found ${products.length} products`);
      res.status(200).json({
        success: true,
        data: products
      });
    } catch (error) {
      console.error('❌ Products list error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve products',
        code: 'PRODUCTS_FETCH_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * POST /api/products/calculate-charges
 * 
 * Calculate agreement charges based on product, weight, and bags
 * 
 * Request body:
 * - productName: string (required, 'Chukandar' or 'Potato Mark 40')
 * - weightInQuintal: number (required, positive)
 * - numberOfBags: number (required, positive integer)
 * - bagChargeTotal: number (optional, manual bag charges, default 0)
 * - advanceStorageChargesPaid: number (optional, advance payment, default 0)
 * - handlingChargePaid: number (optional, handling charge paid, default 0)
 * - bagChargePaid: number (optional, bag charge paid, default 0)
 * 
 * Response:
 * - 200: Calculated charges with breakdown
 * - 400: Validation error
 * - 401: Authentication required
 * - 404: Product not found
 * - 500: Server error
 */
router.post(
  '/calculate-charges',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { 
        productName, 
        weightInQuintal, 
        numberOfBags, 
        bagChargeTotal = 0,
        advanceStorageChargesPaid = 0,
        handlingChargePaid = 0,
        bagChargePaid = 0
      } = req.body;

      console.log('🧮 Charge calculation request:');
      console.log('  - Product:', productName);
      console.log('  - Weight:', weightInQuintal, 'quintals');
      console.log('  - Bags:', numberOfBags);
      console.log('  - Manual Bag Charges:', bagChargeTotal);

      // Validate required fields
      if (!productName || weightInQuintal === undefined || numberOfBags === undefined) {
        return res.status(400).json({
          success: false,
          error: 'Missing required fields: productName, weightInQuintal, numberOfBags',
          code: 'VALIDATION_ERROR'
        });
      }

      // Validate numeric values (allow 0 bags but require positive weight)
      if (weightInQuintal <= 0) {
        return res.status(400).json({
          success: false,
          error: 'Weight must be a positive number',
          code: 'VALIDATION_ERROR'
        });
      }

      if (numberOfBags < 0) {
        return res.status(400).json({
          success: false,
          error: 'Number of bags cannot be negative',
          code: 'VALIDATION_ERROR'
        });
      }

      const charges = await productService.calculateAgreementCharges(
        productName,
        parseFloat(weightInQuintal),
        parseInt(numberOfBags),
        parseFloat(bagChargeTotal),
        parseFloat(advanceStorageChargesPaid),
        parseFloat(handlingChargePaid),
        parseFloat(bagChargePaid)
      );

      // Get product details for response
      const product = await productService.getProductByName(productName);

      console.log('✅ Charges calculated successfully');
      res.status(200).json({
        success: true,
        data: {
          productName,
          ratePerQuintal: product.ratePerQuintal,
          handlingChargePerBag: product.handlingChargePerBag,
          weightInQuintal: parseFloat(weightInQuintal),
          numberOfBags: parseInt(numberOfBags),
          charges
        }
      });
    } catch (error) {
      console.error('❌ Charge calculation error:', error);
      
      if (error.message.includes('Product not found')) {
        return res.status(404).json({
          success: false,
          error: 'Product not found',
          code: 'PRODUCT_NOT_FOUND'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to calculate charges',
        code: 'CALCULATION_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/products/:productName
 * 
 * Get product details by name
 * 
 * Response:
 * - 200: Product details with pricing
 * - 401: Authentication required
 * - 404: Product not found
 * - 500: Server error
 */
router.get(
  '/:productName',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { productName } = req.params;

      console.log('📦 Product details request for:', productName);

      const product = await productService.getProductByName(productName);

      if (!product) {
        return res.status(404).json({
          success: false,
          error: 'Product not found',
          code: 'PRODUCT_NOT_FOUND'
        });
      }

      console.log('✅ Product details retrieved');
      res.status(200).json({
        success: true,
        data: product
      });
    } catch (error) {
      console.error('❌ Product details error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve product details',
        code: 'PRODUCT_DETAILS_FAILED',
        details: error.message
      });
    }
  }
);

module.exports = router;
/**
 * Reservation Routes
 * 
 * Provides endpoints for reservation management operations:
 * - POST /api/reservations - Create new reservation
 * - GET /api/reservations/search - Search reservations with filters
 * - GET /api/reservations/history - View reservation history
 * - GET /api/reservations/overview - Admin-only overview dashboard
 * - GET /api/reservations/agr-vs-res - Compare reservations with agreements
 * - GET /api/reservations/:id - Get single reservation
 * 
 * Requirements: 1.1-1.11, 2.1-2.12, 3.1-3.7, 4.1-4.5, 5.1-5.6, 6.1-6.5, 7.1-7.9
 */

const express = require('express');
const router = express.Router();
const Customer = require('./customer');
const Reservation = require('./reservation');
const authenticateToken = require('./authenticateToken');
const { requireRole } = require('./requireRole');
const { validateReservationInput } = require('./validateReservation');
const idGenerationService = require('./idGenerationService');

/**
 * Helper function to format reservation data with all model fields
 */
const formatReservationData = (reservation) => ({
  // Reservation model fields
  reservationNumber: reservation.reservationNumber,
  reservationId: reservation.reservationId,
  date: reservation.date,
  expectedArrivalDate: reservation.expectedArrivalDate,
  unitId: reservation.unitId,
  createdBy: reservation.createdBy,
  createdOn: reservation.createdOn,
  
  // Customer model fields (populated from customerId)
  customerName: reservation.customerId?.customerName,
  fatherName: reservation.customerId?.fatherName,
  mobile: reservation.customerId?.mobile,
  altMobile: reservation.customerId?.altMobile,
  email: reservation.customerId?.email,
  addressLine1: reservation.customerId?.addressLine1,
  addressLine2: reservation.customerId?.addressLine2,
  city: reservation.customerId?.city,
  district: reservation.customerId?.district,
  state: reservation.customerId?.state,
  pinCode: reservation.customerId?.pinCode,
  reservationRate: reservation.customerId?.reservationRate,
  reservedQuintal: reservation.customerId?.reservedQuintal,
  numberOfBags: reservation.customerId?.numberOfBags,
  reservationFee: reservation.customerId?.reservationFee
});

/**
 * POST /api/reservations
 * 
 * Create a new reservation with linked customer record
 * 
 * Request body:
 * - date: string (required, ISO date format)
 * - expectedArrivalDate: string (required, ISO date format, not in past)
 * - mobile: string (required, 10 digits)
 * - altMobile: string (optional, 10 digits or empty)
 * - email: string (required, valid email format)
 * - customerName: string (required, max 100 chars)
 * - fatherName: string (required, max 100 chars)
 * - reservationRate: number (required, positive)
 * - reservedQuintal: number (required, positive)
 * - numberOfBags: number (required, positive integer)
 * - reservationFee: number (required, non-negative)
 * - addressLine1: string (required, max 150 chars)
 * - addressLine2: string (required, max 150 chars)
 * - city: string (required, max 100 chars)
 * - district: string (required, max 100 chars)
 * - state: string (required, max 50 chars)
 * - pinCode: string (required, 6 digits)
 * 
 * Response:
 * - 201: Reservation created successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin, Manager, Operator roles allowed
 * - Returns 403 Forbidden for other roles
 * 
 * Validates: Requirements 1.1-1.11, 6.1, 6.2, 6.3
 */
router.post(
  '/',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  validateReservationInput,
  async (req, res) => {
    try {
      const {
        reservationNumber,
        date,
        expectedArrivalDate,
        mobile,
        altMobile,
        email,
        customerName,
        fatherName,
        reservationRate,
        reservedQuintal,
        numberOfBags,
        reservationFee,
        addressLine1,
        addressLine2,
        city,
        district,
        state,
        pinCode
      } = req.body;

      const currentUser = req.user;

      console.log('📝 Reservation creation request received:');
      console.log('  - Current user:', currentUser.email, 'Role:', currentUser.role, 'UnitId:', currentUser.unitId);
      console.log('  - Customer name:', customerName);

      // Check if user has a unit assigned
      if (!currentUser.unitId) {
        console.log('❌ User has no unit assigned');
        return res.status(403).json({
          success: false,
          error: 'User must be assigned to a unit to create reservations',
          code: 'NO_UNIT_ASSIGNED'
        });
      }

      // Check for duplicate reservation number within the same unit
      console.log('🔍 Checking for duplicate reservation number...');
      const existingReservation = await Reservation.findOne({
        reservationNumber: reservationNumber,
        unitId: currentUser.unitId
      });

      if (existingReservation) {
        console.log('❌ Duplicate reservation number found:', reservationNumber);
        return res.status(400).json({
          success: false,
          error: `Reservation number ${reservationNumber} already exists in this unit`,
          code: 'DUPLICATE_RESERVATION_NUMBER'
        });
      }
      console.log('✅ No duplicate found, proceeding with creation');

      // Create Customer record with all vendor/farmer details
      const customerData = {
        mobile,
        altMobile: altMobile || null,
        email,
        customerName,
        fatherName,
        reservationRate,
        reservedQuintal,
        numberOfBags,
        reservationFee,
        addressLine1,
        addressLine2,
        city,
        district,
        state,
        pinCode
      };

      console.log('📦 Creating customer record...');
      const customer = new Customer(customerData);
      await customer.save();
      console.log('✅ Customer created:', customer._id);

      // Generate unique reservationId with configurable prefix
      console.log('🔑 Generating reservation ID...');
      const reservationId = await idGenerationService.generateReservationId(
        currentUser.organizationId || currentUser.id // Use organization ID from user, fallback to user ID
      );
      console.log('✅ Reservation ID generated:', reservationId);

      // Create Reservation record linked to Customer
      const reservationData = {
        reservationNumber,
        reservationId,
        date: new Date(date + 'T00:00:00Z'), // Parse as UTC midnight
        customerId: customer._id,
        unitId: currentUser.unitId, // Assign to current user's unit
        createdBy: currentUser.name, // Store creator's name
        createdOn: new Date(), // Store creation timestamp
        expectedArrivalDate: new Date(expectedArrivalDate + 'T00:00:00Z') // Parse as UTC midnight
      };

      console.log('📋 Creating reservation record...');
      console.log('  - Reservation Number:', reservationNumber);
      const reservation = new Reservation(reservationData);
      await reservation.save();
      console.log('✅ Reservation created:', reservation._id);
      console.log('  - Saved Reservation Number:', reservation.reservationNumber);

      // Return success response with generated ID
      console.log('✅ Reservation creation successful');
      res.status(201).json({
        success: true,
        message: 'Reservation created successfully',
        data: {
          reservationNumber: reservation.reservationNumber,
          reservationId: reservation.reservationId,
          customerId: customer._id,
          date: reservation.date,
          expectedArrivalDate: reservation.expectedArrivalDate
        }
      });
    } catch (error) {
      // Handle validation errors from Mongoose
      if (error.name === 'ValidationError') {
        console.log('❌ Validation error:', error.message);
        const details = Object.keys(error.errors).map(field => ({
          field,
          message: error.errors[field].message
        }));
        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          code: 'VALIDATION_ERROR',
          details
        });
      }

      // Handle duplicate key error (reservationId or reservationNumber already exists)
      if (error.code === 11000) {
        console.log('❌ Duplicate key error:', error.message);
        
        // Check which field caused the duplicate
        const duplicateField = error.message.includes('reservationNumber') 
          ? 'Reservation Number' 
          : 'Reservation ID';
        
        return res.status(400).json({
          success: false,
          error: `${duplicateField} already exists in this unit`,
          code: 'DUPLICATE_KEY_ERROR'
        });
      }

      // Handle other errors
      console.error('❌ Reservation creation error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to create reservation',
        code: 'RESERVATION_CREATION_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/reservations/search
 * 
 * Search reservations with multiple filters and pagination
 * 
 * Query parameters:
 * - reservationId: string (optional, exact match)
 * - customerName: string (optional, case-insensitive partial match)
 * - mobile: string (optional, exact match)
 * - district: string (optional, exact match)
 * - dateFrom: string (optional, ISO date format)
 * - dateTo: string (optional, ISO date format)
 * - page: number (optional, default 1)
 * - limit: number (optional, default 100)
 * 
 * Response:
 * - 200: Search results with summary statistics
 * - 400: Invalid filter parameters
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin, Manager, Operator roles allowed
 * - Returns 403 Forbidden for other roles
 * 
 * Validates: Requirements 2.1-2.12, 8.1-8.5, 9.1-9.8
 */
router.get(
  '/search',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const {
        reservationNumber,
        reservationNumberFrom,
        reservationNumberTo,
        customerName,
        mobile,
        village,
        district,
        dateFrom,
        dateTo,
        page = 1,
        limit = 100
      } = req.query;

      console.log('🔍 Search request received:');
      console.log('  - Filters:', { reservationNumber, reservationNumberFrom, reservationNumberTo, customerName, mobile, village, district, dateFrom, dateTo });
      console.log('  - Pagination:', { page, limit });
      console.log('  - Current user unitId:', req.user.unitId);

      // Build filter query for reservations
      const reservationFilter = {
        unitId: req.user.unitId // Filter by current user's unit
      };

      // Reservation Number filter (exact match or range)
      if (reservationNumber) {
        reservationFilter.reservationNumber = reservationNumber;
      } else if (reservationNumberFrom || reservationNumberTo) {
        // Range search for reservation numbers
        // Build an array of all possible reservation numbers in the range
        const fromNum = reservationNumberFrom ? parseInt(reservationNumberFrom, 10) : 1;
        const toNum = reservationNumberTo ? parseInt(reservationNumberTo, 10) : 9999999;
        
        if (!isNaN(fromNum) && !isNaN(toNum) && toNum >= fromNum) {
          // Generate array of numbers in range (limit to reasonable size)
          const rangeSize = toNum - fromNum + 1;
          
          if (rangeSize <= 10000) {
            // For small ranges, use $in with all possible values
            const possibleNumbers = [];
            for (let i = fromNum; i <= toNum; i++) {
              possibleNumbers.push(String(i)); // Just the number
              possibleNumbers.push(`RES${i}`); // With RES prefix
              possibleNumbers.push(`res${i}`); // Lowercase variant
            }
            
            reservationFilter.reservationNumber = { $in: possibleNumbers };
            console.log(`📊 Reservation number range: ${fromNum} to ${toNum} (${possibleNumbers.length} possible values)`);
          } else {
            console.log('⚠️  Range too large, skipping filter');
          }
        }
      }

      // Date range filter
      if (dateFrom || dateTo) {
        reservationFilter.date = {};
        if (dateFrom) {
          // Parse as local date (not UTC)
          const fromDate = new Date(dateFrom);
          reservationFilter.date.$gte = fromDate;
          console.log('📅 Date from:', dateFrom, '→', fromDate, '(ISO:', fromDate.toISOString(), ')');
        }
        if (dateTo) {
          // Parse as local date and add 1 day to include the entire dateTo day
          const toDate = new Date(dateTo);
          toDate.setDate(toDate.getDate() + 1);
          reservationFilter.date.$lte = toDate;
          console.log('📅 Date to:', dateTo, '→', toDate, '(ISO:', toDate.toISOString(), ')');
        }
      }

      console.log('📋 Reservation filter before customer filter:', JSON.stringify(reservationFilter, null, 2));

      // Build filter query for customers (if any customer filters are provided)
      let customerIds = null;
      if (customerName || mobile || village || district) {
        const customerFilter = {};
        
        if (customerName) {
          customerFilter.customerName = { $regex: customerName, $options: 'i' };
        }
        if (mobile) {
          customerFilter.mobile = { $regex: mobile, $options: 'i' };
        }
        if (village) {
          customerFilter.addressLine1 = { $regex: village, $options: 'i' };
        }
        if (district) {
          customerFilter.district = { $regex: district, $options: 'i' };
        }

        console.log('🔎 Customer filter:', customerFilter);
        const matchingCustomers = await Customer.find(customerFilter).select('_id');
        customerIds = matchingCustomers.map(c => c._id);
        console.log(`✅ Found ${customerIds.length} matching customers`);
        
        if (customerIds.length === 0) {
          // No customers match the filter, return empty results
          console.log('⚠️  No customers match the filter');
          return res.status(200).json({
            success: true,
            data: [],
            summary: {
              totalReservations: 0,
              totalReservationFee: 0,
              totalReservedQuintal: 0,
              totalNumberOfBags: 0
            },
            pagination: {
              page: parseInt(page),
              limit: parseInt(limit),
              total: 0,
              hasMore: false
            }
          });
        }

        reservationFilter.customerId = { $in: customerIds };
      }

      console.log('📋 Final reservation filter:', JSON.stringify(reservationFilter, null, 2));

      // Query reservations with customer details
      let query = Reservation.find(reservationFilter).populate('customerId');

      // Get total count for summary (after all filters applied)
      const totalCount = await query.clone().countDocuments();

      // Apply pagination
      const skip = (page - 1) * limit;
      const reservations = await query
        .skip(skip)
        .limit(parseInt(limit))
        .sort({ date: -1 });

      console.log(`✅ Found ${reservations.length} reservations (total: ${totalCount})`);
      
      // Log the actual dates in the results for debugging
      reservations.forEach((res, idx) => {
        console.log(`  [${idx}] Date: ${res.date} (ISO: ${res.date.toISOString()})`);
      });

      // Calculate summary statistics from ALL matching reservations (not just current page)
      let totalReservationFee = 0;
      let totalReservedQuintal = 0;
      let totalNumberOfBags = 0;

      // Get all matching reservations to calculate correct totals
      const allMatchingReservations = await Reservation.find(reservationFilter)
        .populate('customerId')
        .select('customerId');

      allMatchingReservations.forEach(reservation => {
        if (reservation.customerId) {
          totalReservationFee += reservation.customerId.reservationFee || 0;
          totalReservedQuintal += reservation.customerId.reservedQuintal || 0;
          totalNumberOfBags += reservation.customerId.numberOfBags || 0;
        }
      });

      console.log('📊 Summary stats (ALL matching data):', { totalReservationFee, totalReservedQuintal, totalNumberOfBags });

      // Format response data with all model fields
      const data = reservations.map(formatReservationData);

      res.status(200).json({
        success: true,
        data,
        summary: {
          totalReservations: totalCount,
          totalReservationFee,
          totalReservedQuintal,
          totalNumberOfBags
        },
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalCount,
          hasMore: skip + reservations.length < totalCount
        }
      });
    } catch (error) {
      console.error('❌ Search error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to search reservations',
        code: 'SEARCH_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/reservations/history
 * 
 * View reservation history with same filters and pagination as search
 * 
 * Query parameters:
 * - reservationId: string (optional, exact match)
 * - customerName: string (optional, case-insensitive partial match)
 * - mobile: string (optional, exact match)
 * - district: string (optional, exact match)
 * - dateFrom: string (optional, ISO date format)
 * - dateTo: string (optional, ISO date format)
 * - page: number (optional, default 1)
 * - limit: number (optional, default 100)
 * 
 * Response:
 * - 200: History results with summary statistics
 * - 400: Invalid filter parameters
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin, Manager, Operator roles allowed
 * - Returns 403 Forbidden for other roles
 * 
 * Validates: Requirements 3.1-3.7
 */
router.get(
  '/history',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const {
        reservationNumber,
        reservationNumberFrom,
        reservationNumberTo,
        customerName,
        mobile,
        village,
        district,
        dateFrom,
        dateTo,
        page = 1,
        limit = 100
      } = req.query;

      console.log('📜 History request received:');
      console.log('  - Filters:', { reservationNumber, reservationNumberFrom, reservationNumberTo, customerName, mobile, village, district, dateFrom, dateTo });
      console.log('  - Pagination:', { page, limit });
      console.log('  - Current user unitId:', req.user.unitId);

      // Build filter query for reservations (same as search)
      const reservationFilter = {
        unitId: req.user.unitId // Filter by current user's unit
      };

      // Reservation Number filter (exact match or range)
      if (reservationNumber) {
        reservationFilter.reservationNumber = reservationNumber;
      } else if (reservationNumberFrom || reservationNumberTo) {
        // Range search for reservation numbers
        // Build an array of all possible reservation numbers in the range
        const fromNum = reservationNumberFrom ? parseInt(reservationNumberFrom, 10) : 1;
        const toNum = reservationNumberTo ? parseInt(reservationNumberTo, 10) : 9999999;
        
        if (!isNaN(fromNum) && !isNaN(toNum) && toNum >= fromNum) {
          // Generate array of numbers in range (limit to reasonable size)
          const rangeSize = toNum - fromNum + 1;
          
          if (rangeSize <= 10000) {
            // For small ranges, use $in with all possible values
            const possibleNumbers = [];
            for (let i = fromNum; i <= toNum; i++) {
              possibleNumbers.push(String(i)); // Just the number
              possibleNumbers.push(`RES${i}`); // With RES prefix
              possibleNumbers.push(`res${i}`); // Lowercase variant
            }
            
            reservationFilter.reservationNumber = { $in: possibleNumbers };
            console.log(`📊 Reservation number range: ${fromNum} to ${toNum} (${possibleNumbers.length} possible values)`);
          } else {
            console.log('⚠️  Range too large, skipping filter');
          }
        }
      }

      if (dateFrom || dateTo) {
        reservationFilter.date = {};
        if (dateFrom) {
          // Parse as local date (not UTC)
          const fromDate = new Date(dateFrom);
          reservationFilter.date.$gte = fromDate;
          console.log('📅 Date from:', dateFrom, '→', fromDate, '(ISO:', fromDate.toISOString(), ')');
        }
        if (dateTo) {
          // Parse as local date and add 1 day to include the entire dateTo day
          const toDate = new Date(dateTo);
          toDate.setDate(toDate.getDate() + 1);
          reservationFilter.date.$lte = toDate;
          console.log('📅 Date to:', dateTo, '→', toDate, '(ISO:', toDate.toISOString(), ')');
        }
      }

      console.log('📋 Reservation filter before customer filter:', JSON.stringify(reservationFilter, null, 2));

      // Build filter query for customers (if any customer filters are provided)
      let customerIds = null;
      if (customerName || mobile || village || district) {
        const customerFilter = {};
        
        if (customerName) {
          customerFilter.customerName = { $regex: customerName, $options: 'i' };
        }
        if (mobile) {
          customerFilter.mobile = { $regex: mobile, $options: 'i' };
        }
        if (village) {
          customerFilter.addressLine1 = { $regex: village, $options: 'i' };
        }
        if (district) {
          customerFilter.district = { $regex: district, $options: 'i' };
        }

        console.log('🔎 Customer filter:', customerFilter);
        const matchingCustomers = await Customer.find(customerFilter).select('_id');
        customerIds = matchingCustomers.map(c => c._id);
        console.log(`✅ Found ${customerIds.length} matching customers`);
        
        if (customerIds.length === 0) {
          // No customers match the filter, return empty results
          console.log('⚠️  No customers match the filter');
          return res.status(200).json({
            success: true,
            data: [],
            summary: {
              totalReservations: 0,
              totalReservationFee: 0,
              totalReservedQuintal: 0,
              totalNumberOfBags: 0
            },
            pagination: {
              page: parseInt(page),
              limit: parseInt(limit),
              total: 0,
              hasMore: false
            }
          });
        }

        reservationFilter.customerId = { $in: customerIds };
      }

      console.log('📋 Final reservation filter:', JSON.stringify(reservationFilter, null, 2));

      // Query reservations with customer details
      let query = Reservation.find(reservationFilter).populate('customerId');

      // Get total count for summary (after all filters applied)
      const totalCount = await query.clone().countDocuments();

      // Apply pagination
      const skip = (page - 1) * limit;
      const reservations = await query
        .skip(skip)
        .limit(parseInt(limit))
        .sort({ date: -1 });

      console.log(`✅ Found ${reservations.length} history records (total: ${totalCount})`);
      
      // Log the actual dates in the results for debugging
      reservations.forEach((res, idx) => {
        console.log(`  [${idx}] Date: ${res.date} (ISO: ${res.date.toISOString()})`);
      });

      // Calculate summary statistics from ALL matching reservations (not just current page)
      let totalReservationFee = 0;
      let totalReservedQuintal = 0;
      let totalNumberOfBags = 0;

      // Get all matching reservations to calculate correct totals
      const allMatchingReservations = await Reservation.find(reservationFilter)
        .populate('customerId')
        .select('customerId');

      allMatchingReservations.forEach(reservation => {
        if (reservation.customerId) {
          totalReservationFee += reservation.customerId.reservationFee || 0;
          totalReservedQuintal += reservation.customerId.reservedQuintal || 0;
          totalNumberOfBags += reservation.customerId.numberOfBags || 0;
        }
      });

      console.log('📊 Summary stats (ALL matching data):', { totalReservationFee, totalReservedQuintal, totalNumberOfBags });

      // Format response data with all model fields
      const data = reservations.map(formatReservationData);

      res.status(200).json({
        success: true,
        data,
        summary: {
          totalReservations: totalCount,
          totalReservationFee,
          totalReservedQuintal,
          totalNumberOfBags
        },
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalCount,
          hasMore: skip + reservations.length < totalCount
        }
      });
    } catch (error) {
      console.error('❌ History error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve history',
        code: 'HISTORY_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/reservations/overview
 * 
 * Admin-only read-only overview dashboard of all reservations
 * 
 * Query parameters:
 * - page: number (optional, default 1)
 * - limit: number (optional, default 100)
 * 
 * Response:
 * - 200: Overview data with summary statistics (read-only)
 * - 401: Authentication required
 * - 403: Admin access required
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin role only
 * - Returns 403 Forbidden for non-Admin users
 * 
 * Validates: Requirements 4.1-4.5
 */
router.get(
  '/overview',
  authenticateToken,
  requireRole(['ADMIN']),
  async (req, res) => {
    try {
      const { page = 1, limit = 100 } = req.query;

      console.log('📊 Overview request received:');
      console.log('  - Pagination:', { page, limit });
      console.log('  - Current user unitId:', req.user.unitId);

      // Overview always shows ALL reservations from all units (monitoring dashboard)
      // Admin can see the full picture regardless of their assigned unit
      const overviewFilter = {};

      // Get total count
      const totalCount = await Reservation.countDocuments(overviewFilter);

      // Apply pagination
      const skip = (page - 1) * limit;
      const reservations = await Reservation.find(overviewFilter)
        .populate('customerId')
        .skip(skip)
        .limit(parseInt(limit))
        .sort({ date: -1 });

      console.log(`✅ Found ${reservations.length} reservations (total: ${totalCount})`);

      // Calculate summary statistics PER UNIT for ALL reservations
      // Get all reservations grouped by unitId to calculate per-unit totals
      const allReservations = await Reservation.find(overviewFilter)
        .populate('customerId')
        .select('customerId unitId');

      // Calculate per-unit summaries
      const unitSummaries = {};
      allReservations.forEach(reservation => {
        const unitId = reservation.unitId?.toString();
        if (!unitSummaries[unitId]) {
          unitSummaries[unitId] = {
            totalReservations: 0,
            totalReservationFee: 0,
            totalReservedQuintal: 0,
            totalNumberOfBags: 0
          };
        }
        
        if (reservation.customerId) {
          unitSummaries[unitId].totalReservations += 1;
          unitSummaries[unitId].totalReservationFee += reservation.customerId.reservationFee || 0;
          unitSummaries[unitId].totalReservedQuintal += reservation.customerId.reservedQuintal || 0;
          unitSummaries[unitId].totalNumberOfBags += reservation.customerId.numberOfBags || 0;
        }
      });

      console.log('📊 Per-unit summary stats (ALL data):', unitSummaries);

      // Format response data with all model fields (read-only, no edit/delete actions)
      const data = reservations.map(formatReservationData);

      res.status(200).json({
        success: true,
        data,
        summary: unitSummaries,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalCount,
          hasMore: skip + reservations.length < totalCount
        }
      });
    } catch (error) {
      console.error('❌ Overview error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve overview',
        code: 'OVERVIEW_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/reservations/agr-vs-res
 * 
 * Compare reservation details with agreement details
 * 
 * Query parameters:
 * - page: number (optional, default 1)
 * - limit: number (optional, default 100)
 * 
 * Response:
 * - 200: Comparison data with variance status
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin, Manager, Operator roles allowed
 * - Returns 403 Forbidden for other roles
 * 
 * Validates: Requirements 5.1-5.6, 11.1-11.5
 */
router.get(
  '/agr-vs-res',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 100,
        reservationNumber,
        reservationNumberFrom,
        reservationNumberTo,
        customerName,
        mobile,
        village,
        district,
        dateFrom,
        dateTo
      } = req.query;

      console.log('🔄 Comparison request received:');
      console.log('  - Pagination:', { page, limit });
      console.log('  - Filters:', { reservationNumber, reservationNumberFrom, reservationNumberTo, customerName, mobile, village, district, dateFrom, dateTo });
      console.log('  - Current user unitId:', req.user.unitId);

      // Build filter - filter by current user's unit
      const reservationFilter = {
        unitId: req.user.unitId
      };

      // Add date filters
      if (dateFrom || dateTo) {
        reservationFilter.date = {};
        if (dateFrom) {
          reservationFilter.date.$gte = new Date(dateFrom);
        }
        if (dateTo) {
          const toDate = new Date(dateTo);
          toDate.setDate(toDate.getDate() + 1);
          reservationFilter.date.$lte = toDate;
        }
      }

      // Add reservation number filter (exact match or range)
      if (reservationNumber) {
        reservationFilter.reservationNumber = { $regex: reservationNumber, $options: 'i' };
      } else if (reservationNumberFrom || reservationNumberTo) {
        // Range search for reservation numbers
        // Build an array of all possible reservation numbers in the range
        const fromNum = reservationNumberFrom ? parseInt(reservationNumberFrom, 10) : 1;
        const toNum = reservationNumberTo ? parseInt(reservationNumberTo, 10) : 9999999;
        
        if (!isNaN(fromNum) && !isNaN(toNum) && toNum >= fromNum) {
          // Generate array of numbers in range (limit to reasonable size)
          const rangeSize = toNum - fromNum + 1;
          
          if (rangeSize <= 10000) {
            // For small ranges, use $in with all possible values
            const possibleNumbers = [];
            for (let i = fromNum; i <= toNum; i++) {
              possibleNumbers.push(String(i)); // Just the number
              possibleNumbers.push(`RES${i}`); // With RES prefix
              possibleNumbers.push(`res${i}`); // Lowercase variant
            }
            
            reservationFilter.reservationNumber = { $in: possibleNumbers };
            console.log(`📊 Reservation number range: ${fromNum} to ${toNum} (${possibleNumbers.length} possible values)`);
          } else {
            console.log('⚠️  Range too large, skipping filter');
          }
        }
      }

      // Handle customer-based filters
      let customerIds = null;
      if (customerName || mobile || village || district) {
        const customerQuery = {};
        if (customerName) {
          customerQuery.customerName = { $regex: customerName, $options: 'i' };
        }
        if (mobile) {
          customerQuery.mobile = { $regex: mobile, $options: 'i' };
        }
        if (village) {
          customerQuery.addressLine1 = { $regex: village, $options: 'i' };
        }
        if (district) {
          customerQuery.district = { $regex: district, $options: 'i' };
        }

        const customers = await Customer.find(customerQuery).select('_id');
        customerIds = customers.map(c => c._id);
        
        if (customerIds.length === 0) {
          return res.status(200).json({
            success: true,
            data: [],
            pagination: {
              page: parseInt(page),
              limit: parseInt(limit),
              total: 0,
              hasMore: false
            }
          });
        }
        
        reservationFilter.customerId = { $in: customerIds };
      }

      // Get total count of reservations
      const totalCount = await Reservation.countDocuments(reservationFilter);

      // Apply pagination
      const skip = (page - 1) * limit;
      const reservations = await Reservation.find(reservationFilter)
        .populate('customerId')
        .skip(skip)
        .limit(parseInt(limit))
        .sort({ date: -1 });

      // Debug: Log first reservation data structure
      if (reservations.length > 0) {
        const firstRes = reservations[0];
        console.log('🔍 First reservation debug:');
        console.log('  - Reservation Number:', firstRes.reservationNumber);
        console.log('  - Expected Arrival Date:', firstRes.expectedArrivalDate);
        console.log('  - Customer populated:', !!firstRes.customerId);
        if (firstRes.customerId) {
          console.log('  - Customer Name:', firstRes.customerId.customerName);
          console.log('  - Father Name:', firstRes.customerId.fatherName);
          console.log('  - Mobile:', firstRes.customerId.mobile);
          console.log('  - Address Line 1:', firstRes.customerId.addressLine1);
          console.log('  - District:', firstRes.customerId.district);
          console.log('  - Reserved Quintal:', firstRes.customerId.reservedQuintal);
          console.log('  - Reservation Fee:', firstRes.customerId.reservationFee);
        }
      }

      // Get agreements for these reservations
      const reservationIds = reservations.map(r => r._id);
      const Agreement = require('./agreement');
      const agreements = await Agreement.find({ 
        reservationId: { $in: reservationIds } 
      });

      console.log(`🔍 Found ${agreements.length} agreements for ${reservations.length} reservations`);

      // Create a map of reservation ID to agreements
      const agreementMap = {};
      agreements.forEach(agreement => {
        const resId = agreement.reservationId.toString();
        if (!agreementMap[resId]) {
          agreementMap[resId] = [];
        }
        agreementMap[resId].push(agreement);
      });

      // Format comparison data
      const data = reservations.map(reservation => {
        const customer = reservation.customerId;
        const reservationAgreements = agreementMap[reservation._id.toString()] || [];
        
        // Calculate total arrived quantity from all agreements for this reservation
        const totalArrivedQuintal = reservationAgreements.reduce((sum, agr) => sum + (agr.weightInQuintal || 0), 0);
        const totalArrivedBags = reservationAgreements.reduce((sum, agr) => sum + (agr.numberOfBags || 0), 0);

        // Debug logging for first few records
        if (reservations.indexOf(reservation) < 3) {
          console.log(`📋 Reservation ${reservation.reservationNumber}:`);
          console.log(`   - Reserved: ${customer?.reservedQuintal || 0} quintals`);
          console.log(`   - Agreements: ${reservationAgreements.length}`);
          console.log(`   - Arrived: ${totalArrivedQuintal} quintals`);
        }

        return {
          reservationNumber: reservation.reservationNumber,
          customerName: customer?.customerName || 'N/A',
          fatherName: customer?.fatherName || '',
          mobile: customer?.mobile || 'N/A',
          altMobile: customer?.altMobile || '',
          addressLine1: customer?.addressLine1 || 'N/A',
          addressLine2: customer?.addressLine2 || '',
          city: customer?.city || '',
          district: customer?.district || 'N/A',
          state: customer?.state || '',
          reservedQuintal: customer?.reservedQuintal || 0,
          expectedArrivalDate: reservation.expectedArrivalDate,
          arrivedQuintal: totalArrivedQuintal,
          arrivedBags: totalArrivedBags,
          reservationFee: customer?.reservationFee || 0,
          agreementCount: reservationAgreements.length,
          // Add additional fields for better frontend handling
          hasAgreements: reservationAgreements.length > 0,
          arrivalStatus: totalArrivedQuintal === 0 ? 'PENDING' : 
                        totalArrivedQuintal >= (customer?.reservedQuintal || 0) ? 'FULL' : 'PARTIAL'
        };
      });

      // Calculate summary from ALL matching reservations, not just current page
      console.log('📊 Calculating summary from ALL matching reservations...');
      
      // Get ALL matching reservations for summary calculation
      const allMatchingReservations = await Reservation.find(reservationFilter)
        .populate('customerId')
        .select('customerId');

      // Get ALL agreements for ALL matching reservations
      const allReservationIds = allMatchingReservations.map(r => r._id);
      const allAgreements = await Agreement.find({ 
        reservationId: { $in: allReservationIds } 
      });

      console.log(`📈 Found ${allMatchingReservations.length} total matching reservations`);
      console.log(`📈 Found ${allAgreements.length} total agreements for summary`);

      // Calculate totals from ALL data
      const totalReservedQuintal = allMatchingReservations.reduce((sum, res) => 
        sum + (res.customerId?.reservedQuintal || 0), 0);
      
      const totalArrivedQuintal = allAgreements.reduce((sum, agr) => 
        sum + (agr.weightInQuintal || 0), 0);
      
      // Calculate net amount due (totalPayable - totalPaid)
      const totalAgreementFee = allAgreements.reduce((sum, agr) => {
        const totalPayable = (agr.charges?.totalStorageCharge || 0) + 
                            (agr.charges?.handlingChargeTotal || 0) + 
                            (agr.charges?.bagChargeTotal || 0);
        const totalPaid = (agr.charges?.advanceStorageChargesPaid || 0) + 
                         (agr.charges?.handlingChargePaid || 0) + 
                         (agr.charges?.bagChargePaid || 0);
        return sum + (totalPayable - totalPaid); // Net amount due
      }, 0);
      
      const totalArrivedBags = allAgreements.reduce((sum, agr) => 
        sum + (agr.numberOfBags || 0), 0);

      console.log('📊 Summary totals calculated:');
      console.log(`   - Total Reserved Quintal: ${totalReservedQuintal}`);
      console.log(`   - Total Arrived Quintal: ${totalArrivedQuintal}`);
      console.log(`   - Total Agreement Fee: ${totalAgreementFee}`);
      console.log(`   - Total Arrived Bags: ${totalArrivedBags}`);

      const summaryResponse = {
        totalReservations: totalCount,
        totalReservedQuintal: totalReservedQuintal,
        totalArrivedQuintal: totalArrivedQuintal,
        totalAgreementFee: totalAgreementFee,
        totalArrivedBags: totalArrivedBags,
        totalWithAgreements: data.filter(d => d.agreementCount > 0).length,
        totalAgreements: agreements.length
      };

      console.log('📤 Sending summary response:', summaryResponse);

      res.status(200).json({
        success: true,
        data,
        summary: summaryResponse,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalCount,
          hasMore: skip + reservations.length < totalCount
        }
      });
    } catch (error) {
      console.error('❌ Comparison error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to retrieve comparison',
        code: 'COMPARISON_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/reservations/by-number/:reservationNumber
 * 
 * Fetch reservation details by reservation number for lookup/auto-fill
 * 
 * Request params:
 * - reservationNumber: string (required, the reservation number to lookup)
 * 
 * Response:
 * - 200: Reservation found with customer details
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: Reservation not found
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin, Operator, Worker roles allowed
 */
router.get(
  '/by-number/:reservationNumber',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  async (req, res) => {
    try {
      const { reservationNumber } = req.params;

      console.log(`🔍 Looking up reservation: ${reservationNumber}`);
      console.log(`   - User unitId: ${req.user.unitId}`);

      // Find the reservation by number within user's unit
      const reservation = await Reservation.findOne({ 
        reservationNumber,
        unitId: req.user.unitId 
      }).populate('customerId');

      if (!reservation) {
        console.log(`❌ Reservation not found: ${reservationNumber}`);
        return res.status(404).json({
          success: false,
          error: 'Reservation not found',
          code: 'RESERVATION_NOT_FOUND'
        });
      }

      console.log(`✅ Reservation found: ${reservationNumber}`);
      console.log(`   - Customer: ${reservation.customerId?.customerName}`);

      // Return reservation with customer details
      res.status(200).json({
        success: true,
        data: {
          _id: reservation._id, // Include MongoDB ObjectId for linking
          reservationNumber: reservation.reservationNumber,
          reservationId: reservation.reservationId,
          date: reservation.date,
          expectedArrivalDate: reservation.expectedArrivalDate,
          unitId: reservation.unitId,
          // Customer details
          customerName: reservation.customerId?.customerName || '',
          fatherName: reservation.customerId?.fatherName || '',
          mobile: reservation.customerId?.mobile || '',
          altMobile: reservation.customerId?.altMobile || '',
          email: reservation.customerId?.email || '',
          addressLine1: reservation.customerId?.addressLine1 || '',
          addressLine2: reservation.customerId?.addressLine2 || '',
          city: reservation.customerId?.city || '',
          district: reservation.customerId?.district || '',
          state: reservation.customerId?.state || '',
          pinCode: reservation.customerId?.pinCode || '',
          reservationRate: reservation.customerId?.reservationRate || 0,
          reservedQuintal: reservation.customerId?.reservedQuintal || 0,
          numberOfBags: reservation.customerId?.numberOfBags || 0,
          reservationFee: reservation.customerId?.reservationFee || 0
        }
      });
    } catch (error) {
      console.error('❌ Reservation lookup error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to lookup reservation',
        code: 'RESERVATION_LOOKUP_FAILED',
        details: error.message
      });
    }
  }
);

/**
 * PUT /api/reservations/:reservationNumber
 * 
 * Update an existing reservation
 * 
 * Request params:
 * - reservationNumber: string (required, the reservation number to update)
 * 
 * Request body: Same as POST /api/reservations
 * 
 * Response:
 * - 200: Reservation updated successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: Reservation not found
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - Admin, Operator, Worker roles allowed
 */
router.put(
  '/:reservationNumber',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR', 'WORKER']),
  validateReservationInput,
  async (req, res) => {
    try {
      const { reservationNumber } = req.params;
      const {
        date,
        expectedArrivalDate,
        mobile,
        altMobile,
        email,
        customerName,
        fatherName,
        reservationRate,
        reservedQuintal,
        numberOfBags,
        reservationFee,
        addressLine1,
        addressLine2,
        city,
        district,
        state,
        pinCode
      } = req.body;

      console.log(`📝 Updating reservation: ${reservationNumber}`);

      // Find the reservation
      const reservation = await Reservation.findOne({ 
        reservationNumber,
        unitId: req.user.unitId 
      }).populate('customerId');

      if (!reservation) {
        console.log(`❌ Reservation not found: ${reservationNumber}`);
        return res.status(404).json({
          success: false,
          error: 'Reservation not found',
          code: 'RESERVATION_NOT_FOUND'
        });
      }

      // Update customer data
      const customer = await Customer.findById(reservation.customerId);
      if (!customer) {
        console.log(`❌ Customer not found for reservation: ${reservationNumber}`);
        return res.status(404).json({
          success: false,
          error: 'Customer data not found',
          code: 'CUSTOMER_NOT_FOUND'
        });
      }

      // Update customer fields
      customer.customerName = customerName;
      customer.fatherName = fatherName;
      customer.mobile = mobile;
      customer.altMobile = altMobile || '';
      customer.email = email;
      customer.addressLine1 = addressLine1 || '';
      customer.addressLine2 = addressLine2 || '';
      customer.city = city || '';
      customer.district = district || '';
      customer.state = state || '';
      customer.pinCode = pinCode || '';
      customer.reservationRate = reservationRate;
      customer.reservedQuintal = reservedQuintal;
      customer.numberOfBags = numberOfBags;
      customer.reservationFee = reservationFee;

      await customer.save();
      console.log('✅ Customer data updated');

      // Update reservation fields
      reservation.date = date;
      reservation.expectedArrivalDate = expectedArrivalDate;

      await reservation.save();
      console.log('✅ Reservation updated');

      res.status(200).json({
        success: true,
        message: 'Reservation updated successfully',
        data: {
          reservationNumber: reservation.reservationNumber,
          reservationId: reservation.reservationId,
          customerId: customer._id,
          date: reservation.date,
          expectedArrivalDate: reservation.expectedArrivalDate
        }
      });
    } catch (error) {
      // Handle validation errors
      if (error.name === 'ValidationError') {
        console.log('❌ Validation error:', error.message);
        const details = Object.keys(error.errors).map(field => ({
          field,
          message: error.errors[field].message
        }));
        return res.status(400).json({
          success: false,
          error: 'Validation failed',
          code: 'VALIDATION_ERROR',
          details
        });
      }

      console.error('❌ Reservation update error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update reservation',
        code: 'RESERVATION_UPDATE_FAILED',
        details: error.message
      });
    }
  }
);

module.exports = router;
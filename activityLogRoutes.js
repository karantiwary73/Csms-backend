/**
 * Activity Log Routes
 * 
 * Provides endpoints for activity log operations:
 * - GET /api/activity-logs - Get activity logs with filtering (authenticated, role-based)
 * 
 * Requirements: 7.1, 7.2, 7.3
 */

const express = require('express');
const router = express.Router();
const activityLoggerService = require('./activityLogger');
const authenticateToken = require('./authenticateToken');
const { requireRole } = require('./requireRole');

/**
 * GET /api/activity-logs
 * 
 * Get activity logs with filtering and pagination
 * 
 * Query parameters:
 * - page: number (optional, default: 1)
 * - limit: number (optional, default: 50, max: 100)
 * - userId: string (optional, filter by user ID - ADMIN only)
 * - table: string (optional, filter by table name)
 * - activityType: string (optional, filter by activity type: CREATE, UPDATE, DELETE)
 * - startDate: string (optional, ISO date string)
 * - endDate: string (optional, ISO date string)
 * - sortBy: string (optional, default: 'timestamp')
 * - sortOrder: string (optional, 'asc' or 'desc', default: 'desc')
 * 
 * Response:
 * - 200: Activity logs with pagination info
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 400: Invalid query parameters
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - ADMIN: Can see all activity logs and filter by any user
 * - OPERATOR: Can see activity logs for their unit users only
 * - WORKER: Can see their own activity logs only
 * 
 * Validates: Requirements 7.1, 7.2, 7.3
 */
router.get('/',
  authenticateToken,
  async (req, res) => {
    try {
      const {
        page = 1,
        limit = 50,
        userId,
        table,
        activityType,
        startDate,
        endDate,
        sortBy = 'timestamp',
        sortOrder = 'desc'
      } = req.query;

      // Validate pagination parameters
      const pageNum = Math.max(1, parseInt(page) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 50));

      // Validate activity type if provided
      if (activityType && !['CREATE', 'UPDATE', 'DELETE'].includes(activityType)) {
        return res.status(400).json({
          error: 'Invalid activity type',
          code: 'VALIDATION_INVALID_ACTIVITY_TYPE',
          message: 'Activity type must be one of: CREATE, UPDATE, DELETE'
        });
      }

      // Validate sort order if provided
      if (sortOrder && !['asc', 'desc'].includes(sortOrder)) {
        return res.status(400).json({
          error: 'Invalid sort order',
          code: 'VALIDATION_INVALID_SORT_ORDER',
          message: 'Sort order must be either asc or desc'
        });
      }

      // Validate dates if provided
      let parsedStartDate, parsedEndDate;
      if (startDate) {
        parsedStartDate = new Date(startDate);
        if (isNaN(parsedStartDate.getTime())) {
          return res.status(400).json({
            error: 'Invalid start date',
            code: 'VALIDATION_INVALID_START_DATE',
            message: 'Start date must be a valid ISO date string'
          });
        }
      }

      if (endDate) {
        parsedEndDate = new Date(endDate);
        if (isNaN(parsedEndDate.getTime())) {
          return res.status(400).json({
            error: 'Invalid end date',
            code: 'VALIDATION_INVALID_END_DATE',
            message: 'End date must be a valid ISO date string'
          });
        }
      }

      // Build filters based on user role and permissions
      const filters = {};

      // Role-based access control
      if (req.user.role === 'WORKER') {
        // WORKER can only see their own activity logs
        filters.userId = req.user.id;
      } else if (req.user.role === 'OPERATOR') {
        // OPERATOR can see activity logs for users in their unit
        // For now, we'll implement this as seeing their own logs
        // In a full implementation, this would query users in their unit
        // and include those user IDs in the filter
        if (!req.user.unitId) {
          return res.status(403).json({
            error: 'Unit not assigned',
            code: 'AUTH_UNIT_NOT_ASSIGNED',
            message: 'Operator must have a unit assigned to view activity logs'
          });
        }
        
        // If userId is specified and user is OPERATOR, they can only see logs
        // for users in their unit (simplified to their own for now)
        if (userId) {
          if (userId !== req.user.id.toString()) {
            return res.status(403).json({
              error: 'Unit restriction',
              code: 'AUTH_UNIT_RESTRICTION',
              message: 'Operators can only view activity logs for users in their unit'
            });
          }
          filters.userId = userId;
        } else {
          // Default to showing their own logs for OPERATOR
          filters.userId = req.user.id;
        }
      } else if (req.user.role === 'ADMIN') {
        // ADMIN can see all logs and filter by any user
        if (userId) {
          filters.userId = userId;
        }
      }

      // Apply additional filters
      if (table) {
        filters.table = table;
      }

      if (activityType) {
        filters.activityType = activityType;
      }

      if (parsedStartDate) {
        filters.startDate = parsedStartDate;
      }

      if (parsedEndDate) {
        filters.endDate = parsedEndDate;
      }

      // Set up pagination options
      const pagination = {
        page: pageNum,
        limit: limitNum,
        sortBy,
        sortOrder
      };

      // Get activity logs
      const result = await activityLoggerService.getActivityLogs(filters, pagination);

      // Return results
      res.status(200).json({
        success: true,
        logs: result.logs,
        pagination: result.pagination
      });

    } catch (error) {
      console.error('Get activity logs error:', error);
      res.status(500).json({
        error: 'Failed to retrieve activity logs',
        code: 'GET_ACTIVITY_LOGS_FAILED',
        message: 'An error occurred while retrieving activity logs'
      });
    }
  }
);

module.exports = router;
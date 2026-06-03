/**
 * Activity Logger Service
 * Handles logging of all CRUD operations across tables for audit trails
 * 
 * Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7
 */

const ActivityLog = require('./activityLog');
const systemSettingsService = require('./systemSettingsService');

class ActivityLoggerService {
  /**
   * Check if activity logging is enabled
   * @returns {Promise<boolean>} True if logging is enabled
   */
  async isLoggingEnabled() {
    const auditSettings = await systemSettingsService.getSettingCategory('audit');
    return auditSettings.enableActivityLog !== false;
  }

  /**
   * Get log level from settings
   * @returns {Promise<string>} Log level (ERROR, WARN, INFO, DEBUG)
   */
  async getLogLevel() {
    const auditSettings = await systemSettingsService.getSettingCategory('audit');
    return auditSettings.logLevel || 'INFO';
  }

  /**
   * Log a CREATE operation
   * Format: "NEW ITEM ###" where ### is the item identifier
   * 
   * @param {string|ObjectId} userId - User who performed the action
   * @param {string} tableName - Name of the table/collection affected
   * @param {string} itemId - ID of the created item
   * @param {string} [customDescription] - Optional custom description (defaults to "NEW ITEM {itemId}")
   * @returns {Promise<Object>} Created activity log entry
   * 
   * Validates: Requirements 1.7, 7.1, 7.4, 7.5, 7.6, 7.7
   */
  async logCreate(userId, tableName, itemId, customDescription = null) {
    if (!userId || !tableName || !itemId) {
      throw new Error('userId, tableName, and itemId are required for logCreate');
    }

    // Check if logging is enabled
    const loggingEnabled = await this.isLoggingEnabled();
    if (!loggingEnabled) {
      return null;
    }

    const description = customDescription || `NEW ITEM ${itemId}`;

    const activityLog = new ActivityLog({
      user: userId,
      table: tableName,
      activityType: 'CREATE',
      itemId: String(itemId),
      description,
      createdBy: userId,
    });

    await activityLog.save();
    return activityLog;
  }

  /**
   * Log an UPDATE operation
   * Description includes what was edited and the item number
   * 
   * @param {string|ObjectId} userId - User who performed the action
   * @param {string} tableName - Name of the table/collection affected
   * @param {string} itemId - ID of the updated item
   * @param {Object} changes - Object containing the fields that were changed
   * @param {string} [customDescription] - Optional custom description
   * @returns {Promise<Object>} Created activity log entry
   * 
   * Validates: Requirements 4.4, 6.6, 7.2, 7.4, 7.5, 7.6, 7.7
   */
  async logUpdate(userId, tableName, itemId, changes = {}, customDescription = null) {
    if (!userId || !tableName || !itemId) {
      throw new Error('userId, tableName, and itemId are required for logUpdate');
    }

    // Check if logging is enabled
    const loggingEnabled = await this.isLoggingEnabled();
    if (!loggingEnabled) {
      return null;
    }

    // Generate description from changes if not provided
    let description = customDescription;
    if (!description) {
      const changedFields = Object.keys(changes);
      if (changedFields.length > 0) {
        const fieldsStr = changedFields.join(', ');
        description = `Updated ${fieldsStr} for item ${itemId}`;
      } else {
        description = `Updated item ${itemId}`;
      }
    }

    const activityLog = new ActivityLog({
      user: userId,
      table: tableName,
      activityType: 'UPDATE',
      itemId: String(itemId),
      description,
      changes,
      createdBy: userId,
    });

    await activityLog.save();
    return activityLog;
  }

  /**
   * Log a DELETE operation
   * Format: "DELETED ITEM ###" where ### is the item identifier
   * 
   * @param {string|ObjectId} userId - User who performed the action
   * @param {string} tableName - Name of the table/collection affected
   * @param {string} itemId - ID of the deleted item
   * @param {string} [customDescription] - Optional custom description (defaults to "DELETED ITEM {itemId}")
   * @returns {Promise<Object>} Created activity log entry
   * 
   * Validates: Requirements 4.7, 7.3, 7.4, 7.5, 7.6, 7.7
   */
  async logDelete(userId, tableName, itemId, customDescription = null) {
    if (!userId || !tableName || !itemId) {
      throw new Error('userId, tableName, and itemId are required for logDelete');
    }

    // Check if logging is enabled
    const loggingEnabled = await this.isLoggingEnabled();
    if (!loggingEnabled) {
      return null;
    }

    const description = customDescription || `DELETED ITEM ${itemId}`;

    const activityLog = new ActivityLog({
      user: userId,
      table: tableName,
      activityType: 'DELETE',
      itemId: String(itemId),
      description,
      createdBy: userId,
    });

    await activityLog.save();
    return activityLog;
  }

  /**
   * Get activity logs with filtering and pagination
   * 
   * @param {Object} filters - Filter criteria
   * @param {string|ObjectId} [filters.userId] - Filter by user
   * @param {string} [filters.table] - Filter by table name
   * @param {string} [filters.activityType] - Filter by activity type (CREATE, UPDATE, DELETE)
   * @param {Date} [filters.startDate] - Filter by start date
   * @param {Date} [filters.endDate] - Filter by end date
   * @param {Object} pagination - Pagination options
   * @param {number} [pagination.page=1] - Page number (1-indexed)
   * @param {number} [pagination.limit=50] - Number of items per page
   * @param {string} [pagination.sortBy='timestamp'] - Field to sort by
   * @param {string} [pagination.sortOrder='desc'] - Sort order ('asc' or 'desc')
   * @returns {Promise<Object>} Object containing logs array and pagination metadata
   * 
   * Validates: Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6
   */
  async getActivityLogs(filters = {}, pagination = {}) {
    // Build query from filters
    const query = {};

    if (filters.userId) {
      query.user = filters.userId;
    }

    if (filters.table) {
      query.table = filters.table;
    }

    if (filters.activityType) {
      query.activityType = filters.activityType;
    }

    // Date range filtering
    if (filters.startDate || filters.endDate) {
      query.timestamp = {};
      if (filters.startDate) {
        query.timestamp.$gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        query.timestamp.$lte = new Date(filters.endDate);
      }
    }

    // Pagination setup
    const page = Math.max(1, parseInt(pagination.page) || 1);
    const limitValue = parseInt(pagination.limit);
    const limit = Math.min(100, Math.max(1, isNaN(limitValue) ? 50 : limitValue));
    const skip = (page - 1) * limit;

    // Sorting
    const sortBy = pagination.sortBy || 'timestamp';
    const sortOrder = pagination.sortOrder === 'asc' ? 1 : -1;
    const sort = { [sortBy]: sortOrder };

    // Execute query with pagination
    const [logs, total] = await Promise.all([
      ActivityLog.find(query)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate('user', 'username email name')
        .populate('createdBy', 'username email name')
        .lean(),
      ActivityLog.countDocuments(query)
    ]);

    // Calculate pagination metadata
    const totalPages = Math.ceil(total / limit);
    const hasNextPage = page < totalPages;
    const hasPrevPage = page > 1;

    return {
      logs,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage,
        hasPrevPage
      }
    };
  }
}

// Export singleton instance
module.exports = new ActivityLoggerService();

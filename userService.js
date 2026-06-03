/**
 * User Service
 * Handles all user CRUD operations with validation, audit fields, and activity logging
 * 
 * Requirements: 1.1, 1.4, 1.5, 1.6, 1.7, 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7
 */

const User = require('./user');
const activityLogger = require('./activityLogger');
const { hashPassword } = require('./passwordHasher');

class UserService {
  /**
   * Create a new user with validation and audit fields
   * 
   * @param {Object} userData - User data
   * @param {string} userData.username - Username
   * @param {string} userData.email - Email address
   * @param {string} userData.password - Plain text password (will be hashed)
   * @param {string} userData.name - Full name
   * @param {string} userData.role - User role (ADMIN, OPERATOR, WORKER)
   * @param {string} [userData.mobile] - Mobile number (profile data only)
   * @param {string} [userData.status] - User status (active/inactive)
   * @param {string|ObjectId} [userData.unitId] - Unit ID
   * @param {string|ObjectId} createdBy - User ID of the creator
   * @returns {Promise<Object>} Created user object (without password)
   * @throws {Error} If validation fails or email already exists
   * 
   * Validates: Requirements 1.1, 1.4, 1.5, 1.6, 1.7
   */
  async createUser(userData, createdBy) {
    console.log('🔍 UserService.createUser called with:', { ...userData, password: '***' });
    
    // Validate user data
    const validation = this.validateUserData(userData);
    if (!validation.valid) {
      console.log('❌ UserService validation failed:', validation.errors);
      const error = new Error('Validation failed');
      error.code = 'VALIDATION_ERROR';
      error.errors = validation.errors;
      throw error;
    }

    console.log('✅ UserService validation passed');

    // Check if email already exists (case-insensitive)
    const existingUser = await User.findOne({ 
      email: userData.email.toLowerCase() 
    });
    
    if (existingUser) {
      console.log('❌ Email already exists:', userData.email);
      const error = new Error('Email address already registered');
      error.code = 'VALIDATION_EMAIL_EXISTS';
      throw error;
    }

    console.log('✅ Email is unique');

    // Hash the password
    const hashedPassword = await hashPassword(userData.password);
    console.log('✅ Password hashed');

    // Get organizationId - if not provided, use the first available organization
    let organizationId = userData.organizationId;
    if (!organizationId) {
      const Organization = require('./organization');
      const defaultOrg = await Organization.findOne();
      if (defaultOrg) {
        organizationId = defaultOrg._id;
        console.log('✅ Auto-assigned to organization:', defaultOrg.name);
      } else {
        console.log('⚠️ No organization found - user will be created without organizationId');
      }
    }

    // Create user with audit fields
    const user = new User({
      username: userData.username,
      email: userData.email.toLowerCase(),
      password: hashedPassword,
      name: userData.name,
      role: userData.role,
      mobile: userData.mobile || undefined,
      status: userData.status || 'active',
      unitId: userData.unitId || null,
      organizationId: organizationId || null,
      isActive: true,
      createdBy: createdBy,
    });

    console.log('🔍 About to save user:', { ...user.toObject(), password: '***' });

    await user.save();
    console.log('✅ User saved to database');

    // Log the CREATE activity
    try {
      await activityLogger.logCreate(
        createdBy,
        'users',
        user._id.toString(),
        `NEW ITEM ${user._id}`
      );
    } catch (logError) {
      console.warn('⚠️ Activity logging failed (non-critical):', logError.message);
      // Don't throw - activity logging failure shouldn't prevent user creation
    }

    // Return user without password
    return this._sanitizeUser(user);
  }

  /**
   * Get user by ID
   * 
   * @param {string|ObjectId} userId - User ID
   * @returns {Promise<Object|null>} User object (without password) or null if not found
   */
  async getUserById(userId) {
    const user = await User.findById(userId).select('-password').lean();
    return user;
  }

  /**
   * Get user by email (case-insensitive)
   * 
   * @param {string} email - Email address
   * @returns {Promise<Object|null>} User object (without password) or null if not found
   */
  async getUserByEmail(email) {
    const user = await User.findOne({ 
      email: email.toLowerCase() 
    }).select('-password').lean();
    return user;
  }

  /**
   * Update user profile with validation and audit fields
   * 
   * @param {string|ObjectId} userId - User ID to update
   * @param {Object} updateData - Fields to update
   * @param {string} [updateData.username] - New username
   * @param {string} [updateData.email] - New email
   * @param {string} [updateData.name] - New name
   * @param {string} [updateData.mobile] - New mobile number
   * @param {string} [updateData.role] - New role
   * @param {string} [updateData.status] - New status
   * @param {boolean} [updateData.isActive] - Active status
   * @param {string|ObjectId} [updateData.unitId] - New unit ID
   * @param {string|ObjectId} updatedBy - User ID of the updater
   * @returns {Promise<Object>} Updated user object (without password)
   * @throws {Error} If user not found, validation fails, or email already exists
   * 
   * Validates: Requirements 4.1, 4.2, 4.3, 4.4
   */
  async updateUser(userId, updateData, updatedBy) {
    // Find the user
    const user = await User.findById(userId);
    if (!user) {
      const error = new Error('User not found');
      error.code = 'USER_NOT_FOUND';
      throw error;
    }

    // Track changes for activity logging
    const changes = {};

    // Validate and apply updates
    const allowedFields = ['username', 'email', 'name', 'mobile', 'role', 'status', 'isActive', 'unitId'];
    
    for (const field of allowedFields) {
      if (updateData.hasOwnProperty(field) && updateData[field] !== undefined) {
        // Special handling for email
        if (field === 'email') {
          const newEmail = updateData.email.toLowerCase();
          
          // Check if email is changing
          if (newEmail !== user.email) {
            // Validate email uniqueness
            const existingUser = await User.findOne({ email: newEmail });
            if (existingUser && existingUser._id.toString() !== userId.toString()) {
              const error = new Error('Email address already registered');
              error.code = 'VALIDATION_EMAIL_EXISTS';
              throw error;
            }
            
            changes.email = { from: user.email, to: newEmail };
            user.email = newEmail;
          }
        }
        // Special handling for role validation
        else if (field === 'role') {
          if (!['ADMIN', 'OPERATOR', 'WORKER'].includes(updateData.role)) {
            const error = new Error('Role must be one of: ADMIN, OPERATOR, WORKER');
            error.code = 'VALIDATION_INVALID_ROLE';
            throw error;
          }
          
          if (updateData.role !== user.role) {
            changes.role = { from: user.role, to: updateData.role };
            user.role = updateData.role;
          }
        }
        // Handle other fields
        else {
          const oldValue = user[field];
          const newValue = updateData[field];
          
          if (oldValue !== newValue) {
            changes[field] = { from: oldValue, to: newValue };
            user[field] = newValue;
          }
        }
      }
    }

    // Update audit fields
    user.updatedBy = updatedBy;
    // Note: updatedAt is automatically handled by Mongoose timestamps

    await user.save();

    // Log the UPDATE activity if there were changes
    if (Object.keys(changes).length > 0) {
      try {
        await activityLogger.logUpdate(
          updatedBy,
          'users',
          user._id.toString(),
          changes,
          `Updated ${Object.keys(changes).join(', ')} for item ${user._id}`
        );
      } catch (logError) {
        console.warn('⚠️ Activity logging failed (non-critical):', logError.message);
        // Don't throw - activity logging failure shouldn't prevent user update
      }
    }

    // Return user without password
    return this._sanitizeUser(user);
  }

  /**
   * Delete user and log activity
   * 
   * @param {string|ObjectId} userId - User ID to delete
   * @param {string|ObjectId} deletedBy - User ID of the deleter
   * @returns {Promise<Object>} Object with success status
   * @throws {Error} If user not found
   * 
   * Validates: Requirements 4.6, 4.7
   */
  async deleteUser(userId, deletedBy) {
    // Find the user
    const user = await User.findById(userId);
    if (!user) {
      const error = new Error('User not found');
      error.code = 'USER_NOT_FOUND';
      throw error;
    }

    // Log the DELETE activity before deletion
    try {
      await activityLogger.logDelete(
        deletedBy,
        'users',
        user._id.toString(),
        `DELETED ITEM ${user._id}`
      );
    } catch (logError) {
      console.warn('⚠️ Activity logging failed (non-critical):', logError.message);
      // Don't throw - activity logging failure shouldn't prevent user deletion
    }

    // Delete the user
    await User.findByIdAndDelete(userId);

    return { success: true };
  }

  /**
   * Update last login timestamp
   * 
   * @param {string|ObjectId} userId - User ID
   * @returns {Promise<void>}
   * 
   * Validates: Requirement 2.4
   */
  async updateLastLogin(userId) {
    await User.findByIdAndUpdate(
      userId,
      { lastLogin: new Date() },
      { returnDocument: 'after' }
    );
  }

  /**
   * Validate user data
   * 
   * @param {Object} userData - User data to validate
   * @returns {Object} Validation result { valid: boolean, errors: [] }
   */
  validateUserData(userData) {
    const errors = [];

    // Required fields
    if (!userData.username || typeof userData.username !== 'string' || userData.username.trim().length === 0) {
      errors.push({ field: 'username', message: 'Username is required' });
    }

    if (!userData.email || typeof userData.email !== 'string' || userData.email.trim().length === 0) {
      errors.push({ field: 'email', message: 'Email is required' });
    } else {
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(userData.email)) {
        errors.push({ field: 'email', message: 'Invalid email format' });
      }
    }

    if (!userData.password || typeof userData.password !== 'string' || userData.password.length === 0) {
      errors.push({ field: 'password', message: 'Password is required' });
    }

    if (!userData.name || typeof userData.name !== 'string' || userData.name.trim().length === 0) {
      errors.push({ field: 'name', message: 'Name is required' });
    }

    if (!userData.role || typeof userData.role !== 'string') {
      errors.push({ field: 'role', message: 'Role is required' });
    } else {
      // Validate role value
      if (!['ADMIN', 'OPERATOR', 'WORKER'].includes(userData.role)) {
        errors.push({ field: 'role', message: 'Role must be one of: ADMIN, OPERATOR, WORKER' });
      }
    }

    // Optional fields validation
    if (userData.status && !['active', 'inactive'].includes(userData.status)) {
      errors.push({ field: 'status', message: 'Status must be either active or inactive' });
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Get users with pagination and filtering
   * 
   * @param {Object} filter - MongoDB filter object
   * @param {number} skip - Number of documents to skip
   * @param {number} limit - Maximum number of documents to return
   * @returns {Promise<Array>} Array of user objects (without passwords)
   */
  async getUsersWithPagination(filter = {}, skip = 0, limit = 10) {
    const users = await User.find(filter)
      .select('-password')
      .skip(skip)
      .limit(limit)
      .sort({ createdDate: -1 })
      .lean();
    
    return users;
  }

  /**
   * Count users matching filter
   * 
   * @param {Object} filter - MongoDB filter object
   * @returns {Promise<number>} Count of matching users
   */
  async countUsers(filter = {}) {
    return await User.countDocuments(filter);
  }

  /**
   * Remove sensitive fields from user object
   * 
   * @param {Object} user - User object (Mongoose document or plain object)
   * @returns {Object} Sanitized user object
   * @private
   */
  _sanitizeUser(user) {
    const userObj = user.toObject ? user.toObject() : { ...user };
    delete userObj.password;
    return userObj;
  }
}

// Export singleton instance
module.exports = new UserService();

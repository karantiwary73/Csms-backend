/**
 * User Management Routes
 * 
 * Provides endpoints for user management operations:
 * - GET /api/users/:id - Get user by ID (authenticated)
 * - PUT /api/users/:id - Update user profile (authenticated, role-based)
 * - DELETE /api/users/:id - Delete user (authenticated, ADMIN only)
 * - GET /api/users - List users (authenticated, role-based filtering)
 * 
 * Requirements: 4.1, 4.6, 5.1
 */

console.log('🔥 USERROUTES FILE LOADED - This should appear on server start');

const express = require('express');
const router = express.Router();
const userService = require('./userService');
const authenticateToken = require('./authenticateToken');
const { requireRole, enforceUnitRestriction } = require('./requireRole');
const { validateProfileUpdate, validateUserRegistration } = require('./validateRequest');

/**
 * POST /api/users
 * 
 * Create a new user (protected endpoint)
 * 
 * Request body:
 * - username: string (required)
 * - email: string (required, valid email format)
 * - password: string (required, min 8 characters)
 * - name: string (required)
 * - role: string (required, one of: ADMIN, OPERATOR, WORKER)
 * - mobile: string (optional)
 * - status: string (optional, 'active' or 'inactive')
 * - unitId: string (optional, MongoDB ObjectId)
 * 
 * Response:
 * - 201: User created successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions or unit restriction
 * - 409: Email already exists
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - ADMIN: Can create any user in any unit
 * - OPERATOR: Can only create WORKER users in their own unit
 * - WORKER: Cannot create users
 */
router.post('/', authenticateToken, validateUserRegistration, async (req, res) => {
  try {
    const { username, email, password, name, role, mobile, status, unitId } = req.body;
    const currentUser = req.user;

    console.log('🔍 User creation request received:');
    console.log('  - Current user:', currentUser.email, 'Role:', currentUser.role);
    console.log('  - Request body:', { username, email, password: '***', name, role, mobile, status, unitId });

    // Role-based authorization
    if (currentUser.role === 'WORKER') {
      console.log('❌ WORKER tried to create user');
      return res.status(403).json({
        error: 'Workers cannot create users',
        code: 'AUTH_INSUFFICIENT_PERMISSIONS'
      });
    }

    // OPERATOR restrictions
    if (currentUser.role === 'OPERATOR') {
      console.log('🔍 OPERATOR creating user - checking restrictions...');
      
      // OPERATOR can only create WORKER users
      if (role !== 'WORKER') {
        console.log('❌ OPERATOR tried to create non-WORKER user:', role);
        return res.status(403).json({
          error: 'Operators can only create WORKER users',
          code: 'AUTH_ROLE_RESTRICTION'
        });
      }

      // OPERATOR can only create users in their own unit
      if (!currentUser.unitId) {
        console.log('❌ OPERATOR has no unitId assigned');
        return res.status(403).json({
          error: 'Operator must be assigned to a unit to create users',
          code: 'AUTH_UNIT_REQUIRED'
        });
      }

      if (unitId && unitId !== currentUser.unitId.toString()) {
        console.log('❌ OPERATOR tried to create user in different unit:', unitId, 'vs', currentUser.unitId.toString());
        return res.status(403).json({
          error: 'Operators can only create users in their own unit',
          code: 'AUTH_UNIT_RESTRICTION'
        });
      }

      // Force the unitId to be the operator's unit
      req.body.unitId = currentUser.unitId;
      console.log('✅ OPERATOR restrictions passed, unitId set to:', currentUser.unitId);
    }

    // Create user data object
    const userData = {
      username,
      email,
      password,
      name,
      role,
      mobile,
      status: status || 'active',
      unitId: req.body.unitId || null
    };

    console.log('📝 Final userData for creation:', { ...userData, password: '***' });

    // Create the user
    const user = await userService.createUser(userData, currentUser.id);

    console.log('✅ User created successfully:', user.email);

    // Return success response (without password)
    res.status(201).json({
      success: true,
      message: 'User created successfully',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        mobile: user.mobile,
        unitId: user.unitId,
        isActive: user.isActive,
        createdDate: user.createdAt
      }
    });
  } catch (error) {
    // Handle duplicate email error
    if (error.code === 11000 || error.code === 'VALIDATION_EMAIL_EXISTS') {
      console.log('❌ Email already exists:', error.message);
      return res.status(409).json({
        error: 'Email address already registered',
        code: 'VALIDATION_EMAIL_EXISTS'
      });
    }

    // Handle validation errors
    if (error.code && error.code.startsWith('VALIDATION_')) {
      console.log('❌ User creation validation error:', error.message, error.errors);
      return res.status(400).json({
        error: error.message,
        code: error.code,
        details: error.errors
      });
    }

    // Handle other errors
    console.error('❌ User creation error:', error);
    res.status(500).json({
      error: 'Failed to create user',
      code: 'USER_CREATION_FAILED',
      details: error.message
    });
  }
});

/**
 * GET /api/users/:id
 * 
 * Get user by ID
 * 
 * Path parameters:
 * - id: string (required, MongoDB ObjectId)
 * 
 * Response:
 * - 200: User data (without password)
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: User not found
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - All authenticated users can access
 * 
 * Validates: Requirements 4.1
 */
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    // Get user by ID
    const user = await userService.getUserById(id);

    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND',
        message: 'No user found with the specified ID'
      });
    }

    // Return user data (password already excluded by service)
    res.status(200).json({
      success: true,
      user: user
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      error: 'Failed to retrieve user',
      code: 'GET_USER_FAILED',
      message: 'An error occurred while retrieving user data'
    });
  }
});

/**
 * PUT /api/users/:id
 * 
 * Update user profile
 * 
 * Path parameters:
 * - id: string (required, MongoDB ObjectId)
 * 
 * Request body (all optional):
 * - username: string
 * - email: string (valid email format)
 * - name: string
 * - mobile: string
 * - role: string (ADMIN, OPERATOR, WORKER)
 * - status: string (active, inactive)
 * - isActive: boolean
 * - unitId: string (MongoDB ObjectId)
 * 
 * Response:
 * - 200: User updated successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: User not found
 * - 409: Email already exists
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - ADMIN: Can update any user
 * - OPERATOR: Can update users in their unit
 * - WORKER: Cannot update users
 * 
 * Validates: Requirements 4.1, 4.2, 4.3, 4.4, 5.1
 */
router.put('/:id', 
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR']),
  enforceUnitRestriction((req) => {
    // For updates, check if the target user belongs to operator's unit
    // This will be validated in the route handler
    return null; // We'll handle unit restriction in the route logic
  }),
  validateProfileUpdate,
  async (req, res) => {
    try {
      const { id } = req.params;
      const updateData = req.body;
      const updatedBy = req.user.id;

      // For OPERATOR role, enforce unit restrictions
      if (req.user.role === 'OPERATOR') {
        // Get the target user to check their unit
        const targetUser = await userService.getUserById(id);
        
        if (!targetUser) {
          return res.status(404).json({
            error: 'User not found',
            code: 'USER_NOT_FOUND',
            message: 'No user found with the specified ID'
          });
        }

        // Check if operator has a unit assigned
        if (!req.user.unitId) {
          return res.status(403).json({
            error: 'Unit not assigned',
            code: 'AUTH_UNIT_NOT_ASSIGNED',
            message: 'Operator must have a unit assigned to perform this action'
          });
        }

        // Check if target user is in operator's unit
        if (targetUser.unitId && targetUser.unitId.toString() !== req.user.unitId.toString()) {
          return res.status(403).json({
            error: 'Unit restriction',
            code: 'AUTH_UNIT_RESTRICTION',
            message: 'Operators can only manage users within their assigned unit'
          });
        }

        // If updating unitId, ensure it matches operator's unit
        if (updateData.unitId && updateData.unitId.toString() !== req.user.unitId.toString()) {
          return res.status(403).json({
            error: 'Unit restriction',
            code: 'AUTH_UNIT_RESTRICTION',
            message: 'Operators can only assign users to their own unit'
          });
        }
      }

      // Update user
      const updatedUser = await userService.updateUser(id, updateData, updatedBy);

      // Return success response
      res.status(200).json({
        success: true,
        message: 'User updated successfully',
        user: updatedUser
      });
    } catch (error) {
      // Handle user not found
      if (error.code === 'USER_NOT_FOUND') {
        return res.status(404).json({
          error: error.message,
          code: error.code
        });
      }

      // Handle email already exists
      if (error.code === 'VALIDATION_EMAIL_EXISTS') {
        return res.status(409).json({
          error: error.message,
          code: error.code
        });
      }

      // Handle validation errors
      if (error.code === 'VALIDATION_INVALID_ROLE') {
        return res.status(400).json({
          error: error.message,
          code: error.code
        });
      }

      // Handle other errors
      console.error('Update user error:', error);
      res.status(500).json({
        error: 'Failed to update user',
        code: 'UPDATE_USER_FAILED',
        message: 'An error occurred while updating user data'
      });
    }
  }
);

/**
 * DELETE /api/users/:id
 * 
 * Delete user
 * 
 * Path parameters:
 * - id: string (required, MongoDB ObjectId)
 * 
 * Response:
 * - 200: User deleted successfully
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 404: User not found
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - ADMIN: Can delete any user
 * - OPERATOR: Can delete WORKER users in their unit
 * - WORKER: Cannot delete users
 * 
 * Validates: Requirements 4.6, 4.7, 5.1
 */
// SIMPLE DELETE TEST ROUTE
router.delete('/simple-delete/:id', authenticateToken, requireRole(['ADMIN', 'OPERATOR']), (req, res) => {
  console.log('🔥 SIMPLE DELETE ROUTE HIT!');
  res.json({ message: 'Simple delete route works', userId: req.params.id, userRole: req.user.role });
});

// SIMPLE TEST ROUTE
router.get('/test-simple', (req, res) => {
  console.log('🔥 SIMPLE TEST ROUTE HIT!');
  res.json({ message: 'Simple test route works' });
});

/*
// COMPLETELY NEW DELETE ROUTE FOR TESTING
router.delete('/delete-user/:id',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR']),
  async (req, res) => {
    console.log('🔥 NEW DELETE ROUTE HIT!');
    try {
      const { id } = req.params;
      const currentUser = req.user;

      console.log('🗑️ Delete user request received:');
      console.log('  - Current user:', currentUser.email, 'Role:', currentUser.role);
      console.log('  - Target user ID:', id);

      // Get the user to be deleted first
      const userToDelete = await userService.getUserById(id);
      
      if (!userToDelete) {
        console.log('❌ User not found:', id);
        return res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND'
        });
      }

      console.log('🔍 Target user details:', {
        email: userToDelete.email,
        role: userToDelete.role,
        unitId: userToDelete.unitId
      });

      // Role-based authorization
      if (currentUser.role === 'WORKER') {
        console.log('❌ WORKER tried to delete user');
        return res.status(403).json({
          error: 'Workers cannot delete users',
          code: 'AUTH_INSUFFICIENT_PERMISSIONS'
        });
      }

      // OPERATOR restrictions
      if (currentUser.role === 'OPERATOR') {
        console.log('🔍 OPERATOR delete request - checking restrictions...');
        
        // OPERATOR can only delete WORKER users
        if (userToDelete.role !== 'WORKER') {
          console.log('❌ OPERATOR tried to delete non-WORKER user:', userToDelete.role);
          return res.status(403).json({
            error: 'Operators can only delete WORKER users',
            code: 'AUTH_ROLE_RESTRICTION'
          });
        }

        // OPERATOR can only delete users in their own unit
        if (!currentUser.unitId) {
          console.log('❌ OPERATOR has no unitId assigned');
          return res.status(403).json({
            error: 'Operator must be assigned to a unit to delete users',
            code: 'AUTH_UNIT_REQUIRED'
          });
        }

        if (userToDelete.unitId?.toString() !== currentUser.unitId.toString()) {
          console.log('❌ OPERATOR tried to delete user from different unit:', 
                     userToDelete.unitId?.toString(), 'vs', currentUser.unitId.toString());
          return res.status(403).json({
            error: 'Operators can only delete users in their own unit',
            code: 'AUTH_UNIT_RESTRICTION'
          });
        }

        console.log('✅ OPERATOR delete restrictions passed');
      }

      // ADMIN can delete anyone (no additional restrictions)
      if (currentUser.role === 'ADMIN') {
        console.log('✅ ADMIN delete request - no restrictions');
      }

      // Delete user
      const result = await userService.deleteUser(id, currentUser.id);

      console.log('✅ User deleted successfully:', userToDelete.email);

      // Return success response
      res.status(200).json({
        success: true,
        message: 'User deleted successfully'
      });
    } catch (error) {
      // Handle user not found
      if (error.code === 'USER_NOT_FOUND') {
        console.log('❌ User not found during delete:', error.message);
        return res.status(404).json({
          error: error.message,
          code: error.code
        });
      }

      // Handle other errors
      console.error('❌ Delete user error:', error);
      res.status(500).json({
        error: 'Failed to delete user',
        code: 'DELETE_USER_FAILED',
        message: 'An error occurred while deleting user'
      });
    }
  }
);

// TEST ROUTE - Remove after debugging
router.delete('/test-delete/:id',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR']),
  async (req, res) => {
    console.log('🔥 TEST DELETE ROUTE HIT!');
    res.json({ message: 'Test delete route works', user: req.user.role });
  }
);

router.delete('/:id',
  authenticateToken,
  requireRole(['ADMIN', 'OPERATOR']), // Allow both ADMIN and OPERATOR
  async (req, res) => {
    try {
      const { id } = req.params;
      const currentUser = req.user;

      console.log('🗑️ Delete user request received:');
      console.log('  - Current user:', currentUser.email, 'Role:', currentUser.role);
      console.log('  - Target user ID:', id);

      // Get the user to be deleted first
      const userToDelete = await userService.getUserById(id);
      
      if (!userToDelete) {
        console.log('❌ User not found:', id);
        return res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND'
        });
      }

      console.log('🔍 Target user details:', {
        email: userToDelete.email,
        role: userToDelete.role,
        unitId: userToDelete.unitId
      });

      // Role-based authorization
      if (currentUser.role === 'WORKER') {
        console.log('❌ WORKER tried to delete user');
        return res.status(403).json({
          error: 'Workers cannot delete users',
          code: 'AUTH_INSUFFICIENT_PERMISSIONS'
        });
      }

      // OPERATOR restrictions
      if (currentUser.role === 'OPERATOR') {
        console.log('🔍 OPERATOR delete request - checking restrictions...');
        
        // OPERATOR can only delete WORKER users
        if (userToDelete.role !== 'WORKER') {
          console.log('❌ OPERATOR tried to delete non-WORKER user:', userToDelete.role);
          return res.status(403).json({
            error: 'Operators can only delete WORKER users',
            code: 'AUTH_ROLE_RESTRICTION'
          });
        }

        // OPERATOR can only delete users in their own unit
        if (!currentUser.unitId) {
          console.log('❌ OPERATOR has no unitId assigned');
          return res.status(403).json({
            error: 'Operator must be assigned to a unit to delete users',
            code: 'AUTH_UNIT_REQUIRED'
          });
        }

        if (userToDelete.unitId?.toString() !== currentUser.unitId.toString()) {
          console.log('❌ OPERATOR tried to delete user from different unit:', 
                     userToDelete.unitId?.toString(), 'vs', currentUser.unitId.toString());
          return res.status(403).json({
            error: 'Operators can only delete users in their own unit',
            code: 'AUTH_UNIT_RESTRICTION'
          });
        }

        console.log('✅ OPERATOR delete restrictions passed');
      }

      // ADMIN can delete anyone (no additional restrictions)
      if (currentUser.role === 'ADMIN') {
        console.log('✅ ADMIN delete request - no restrictions');
      }

      // Delete user
      const result = await userService.deleteUser(id, currentUser.id);

      console.log('✅ User deleted successfully:', userToDelete.email);

      // Return success response
      res.status(200).json({
        success: true,
        message: 'User deleted successfully'
      });
    } catch (error) {
      // Handle user not found
      if (error.code === 'USER_NOT_FOUND') {
        console.log('❌ User not found during delete:', error.message);
        return res.status(404).json({
          error: error.message,
          code: error.code
        });
      }

      // Handle other errors
      console.error('❌ Delete user error:', error);
      res.status(500).json({
        error: 'Failed to delete user',
        code: 'DELETE_USER_FAILED',
        message: 'An error occurred while deleting user'
      });
    }
  }
);
*/

/**
 * GET /api/users
 * 
 * List users with role-based filtering
 * 
 * Query parameters:
 * - page: number (optional, default: 1)
 * - limit: number (optional, default: 10, max: 100)
 * - role: string (optional, filter by role)
 * - status: string (optional, filter by status)
 * - isActive: boolean (optional, filter by active status)
 * - unitId: string (optional, filter by unit ID)
 * 
 * Response:
 * - 200: List of users with pagination info
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - ADMIN: Can see all users
 * - OPERATOR: Can see users in their unit only
 * - WORKER: Can see users in their unit only
 * 
 * Validates: Requirements 5.1
 */
router.get('/',
  authenticateToken,
  async (req, res) => {
    try {
      const {
        page = 1,
        limit = 10,
        role,
        status,
        isActive,
        unitId
      } = req.query;

      // Validate pagination parameters
      const pageNum = Math.max(1, parseInt(page) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 10));
      const skip = (pageNum - 1) * limitNum;

      // Build filter based on user role
      let filter = {};

      // Role-based filtering
      if (req.user.role === 'OPERATOR' || req.user.role === 'WORKER') {
        // OPERATOR and WORKER can only see users in their unit
        if (!req.user.unitId) {
          return res.status(403).json({
            error: 'Unit not assigned',
            code: 'AUTH_UNIT_NOT_ASSIGNED',
            message: 'You must have a unit assigned to view users'
          });
        }
        filter.unitId = req.user.unitId;
      }

      // Apply additional filters
      if (role && ['ADMIN', 'OPERATOR', 'WORKER'].includes(role)) {
        filter.role = role;
      }

      if (status && ['active', 'inactive'].includes(status)) {
        filter.status = status;
      }

      if (isActive !== undefined) {
        filter.isActive = isActive === 'true';
      }

      if (unitId && req.user.role === 'ADMIN') {
        // Only ADMIN can filter by arbitrary unitId
        filter.unitId = unitId;
      }

      // Get users with pagination
      const users = await userService.getUsersWithPagination(filter, skip, limitNum);
      const totalUsers = await userService.countUsers(filter);

      // Calculate pagination info
      const totalPages = Math.ceil(totalUsers / limitNum);
      const hasNextPage = pageNum < totalPages;
      const hasPrevPage = pageNum > 1;

      // Return paginated results
      res.status(200).json({
        success: true,
        users: users,
        pagination: {
          currentPage: pageNum,
          totalPages: totalPages,
          totalUsers: totalUsers,
          limit: limitNum,
          hasNextPage: hasNextPage,
          hasPrevPage: hasPrevPage
        }
      });
    } catch (error) {
      console.error('List users error:', error);
      res.status(500).json({
        error: 'Failed to retrieve users',
        code: 'LIST_USERS_FAILED',
        message: 'An error occurred while retrieving users'
      });
    }
  }
);

/**
 * POST /api/users/switch-unit
 * 
 * Switch user's current unit (admin-only)
 * 
 * Request body:
 * - unitId: string (required, MongoDB ObjectId)
 * 
 * Response:
 * - 200: Unit switched successfully
 * - 400: Validation error
 * - 401: Authentication required
 * - 403: Insufficient permissions
 * - 500: Server error
 * 
 * Access Control:
 * - Requires authentication
 * - ADMIN only: Can switch their own unit
 * - OPERATOR/WORKER: Cannot switch units
 */
router.post('/switch-unit', authenticateToken, async (req, res) => {
  try {
    const { unitId } = req.body;
    const currentUser = req.user;

    console.log('🔄 Unit switch request received:');
    console.log('  - Current user:', currentUser.email, 'Role:', currentUser.role);
    console.log('  - Target unit ID:', unitId);

    // Only ADMIN can switch units
    if (currentUser.role !== 'ADMIN') {
      console.log('❌ Non-ADMIN user tried to switch unit:', currentUser.role);
      return res.status(403).json({
        error: 'Only administrators can switch units',
        code: 'AUTH_INSUFFICIENT_PERMISSIONS'
      });
    }

    // Validate unitId is provided
    if (!unitId) {
      console.log('❌ Unit ID not provided');
      return res.status(400).json({
        error: 'Unit ID is required',
        code: 'VALIDATION_UNIT_ID_REQUIRED'
      });
    }

    // Update user's unitId
    const updatedUser = await userService.updateUser(
      currentUser.id,
      { unitId },
      currentUser.id
    );

    console.log('✅ Unit switched successfully for user:', currentUser.email);
    console.log('  - New unit ID:', unitId);

    // Return success response
    res.status(200).json({
      success: true,
      message: 'Unit switched successfully',
      user: {
        id: updatedUser._id,
        email: updatedUser.email,
        name: updatedUser.name,
        role: updatedUser.role,
        unitId: updatedUser.unitId
      }
    });
  } catch (error) {
    console.error('❌ Unit switch error:', error);
    res.status(500).json({
      error: 'Failed to switch unit',
      code: 'UNIT_SWITCH_FAILED',
      details: error.message
    });
  }
});

module.exports = router;
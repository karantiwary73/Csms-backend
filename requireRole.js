/**
 * Role-Based Authorization Middleware
 * 
 * Provides role-based access control with hierarchical permissions.
 * 
 * Requirements:
 * - 5.1: Validate role is one of ADMIN, OPERATOR, WORKER
 * - 5.2: Include role information in authentication response
 * - 5.3: Update role field and audit fields when role changes
 * 
 * Role Hierarchy:
 * - ADMIN: Full system access, can bypass all restrictions
 * - OPERATOR: Can manage users within their assigned unit
 * - WORKER: Can perform operational tasks, cannot assign users or change unit mappings
 */

/**
 * Middleware factory to check if user has required role
 * 
 * @param {string|string[]} allowedRoles - Single role or array of roles that are allowed
 * @returns {Function} Express middleware function
 * 
 * @example
 * // Allow only ADMIN
 * router.delete('/users/:id', requireRole('ADMIN'), deleteUser);
 * 
 * @example
 * // Allow ADMIN or OPERATOR
 * router.put('/users/:id', requireRole(['ADMIN', 'OPERATOR']), updateUser);
 */
function requireRole(allowedRoles) {
  // Normalize to array
  const rolesArray = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  
  // Validate that all roles are valid
  const validRoles = ['ADMIN', 'OPERATOR', 'WORKER'];
  for (const role of rolesArray) {
    if (!validRoles.includes(role)) {
      throw new Error(`Invalid role specified: ${role}. Must be one of: ${validRoles.join(', ')}`);
    }
  }

  return (req, res, next) => {
    try {
      // Ensure user is authenticated (should be set by authenticateToken middleware)
      if (!req.user) {
        return res.status(401).json({
          error: 'Authentication required',
          code: 'AUTH_REQUIRED',
          message: 'You must be authenticated to access this resource'
        });
      }

      const userRole = req.user.role;

      // Validate user has a valid role
      if (!userRole || !validRoles.includes(userRole)) {
        return res.status(403).json({
          error: 'Invalid role',
          code: 'AUTH_INVALID_ROLE',
          message: 'User has an invalid role assigned'
        });
      }

      // ADMIN can bypass all restrictions
      if (userRole === 'ADMIN') {
        return next();
      }

      // Check if user's role is in the allowed roles
      if (!rolesArray.includes(userRole)) {
        return res.status(403).json({
          error: 'Insufficient permissions',
          code: 'AUTH_INSUFFICIENT_PERMISSIONS',
          message: `You do not have permission to perform this action. Required role: ${rolesArray.join(' or ')}`
        });
      }

      // Role is allowed, continue to next middleware
      next();
    } catch (error) {
      console.error('Authorization middleware error:', error);
      return res.status(500).json({
        error: 'Internal server error',
        code: 'AUTH_INTERNAL_ERROR',
        message: 'An error occurred during authorization'
      });
    }
  };
}

/**
 * Middleware to enforce OPERATOR unit-level restrictions
 * 
 * OPERATORs can only manage users within their assigned unit.
 * ADMINs can bypass this restriction.
 * 
 * This middleware should be used after requireRole(['ADMIN', 'OPERATOR'])
 * 
 * @param {Function} getTargetUnitId - Function that extracts the target unitId from the request
 *                                      Receives (req) and returns unitId or null
 * @returns {Function} Express middleware function
 * 
 * @example
 * // Restrict OPERATOR to their unit when updating users
 * router.put('/users/:id', 
 *   authenticateToken,
 *   requireRole(['ADMIN', 'OPERATOR']),
 *   enforceUnitRestriction((req) => req.body.unitId),
 *   updateUser
 * );
 */
function enforceUnitRestriction(getTargetUnitId) {
  return async (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user) {
        return res.status(401).json({
          error: 'Authentication required',
          code: 'AUTH_REQUIRED',
          message: 'You must be authenticated to access this resource'
        });
      }

      const userRole = req.user.role;

      // ADMIN can bypass unit restrictions
      if (userRole === 'ADMIN') {
        return next();
      }

      // Only enforce for OPERATOR
      if (userRole === 'OPERATOR') {
        const userUnitId = req.user.unitId;
        
        // OPERATOR must have a unitId assigned
        if (!userUnitId) {
          return res.status(403).json({
            error: 'Unit not assigned',
            code: 'AUTH_UNIT_NOT_ASSIGNED',
            message: 'Operator must have a unit assigned to perform this action'
          });
        }

        // Get the target unitId from the request
        const targetUnitId = getTargetUnitId(req);

        // If target unitId is specified, it must match operator's unitId
        if (targetUnitId && targetUnitId.toString() !== userUnitId.toString()) {
          return res.status(403).json({
            error: 'Unit restriction',
            code: 'AUTH_UNIT_RESTRICTION',
            message: 'Operators can only manage users within their assigned unit'
          });
        }
      }

      // Continue to next middleware
      next();
    } catch (error) {
      console.error('Unit restriction middleware error:', error);
      return res.status(500).json({
        error: 'Internal server error',
        code: 'AUTH_INTERNAL_ERROR',
        message: 'An error occurred during authorization'
      });
    }
  };
}

/**
 * Middleware to enforce WORKER assignment restrictions
 * 
 * WORKERs cannot assign users or change unit mappings.
 * ADMINs and OPERATORs can perform these actions.
 * 
 * This middleware should be used on routes that modify user assignments or unit mappings.
 * 
 * @returns {Function} Express middleware function
 * 
 * @example
 * // Prevent WORKER from assigning users
 * router.post('/assignments', 
 *   authenticateToken,
 *   enforceAssignmentRestriction(),
 *   createAssignment
 * );
 */
function enforceAssignmentRestriction() {
  return (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user) {
        return res.status(401).json({
          error: 'Authentication required',
          code: 'AUTH_REQUIRED',
          message: 'You must be authenticated to access this resource'
        });
      }

      const userRole = req.user.role;

      // ADMIN and OPERATOR can assign users
      if (userRole === 'ADMIN' || userRole === 'OPERATOR') {
        return next();
      }

      // WORKER cannot assign users or change unit mappings
      if (userRole === 'WORKER') {
        return res.status(403).json({
          error: 'Assignment restriction',
          code: 'AUTH_ASSIGNMENT_RESTRICTION',
          message: 'Workers cannot assign users or change unit mappings'
        });
      }

      // Unknown role
      return res.status(403).json({
        error: 'Invalid role',
        code: 'AUTH_INVALID_ROLE',
        message: 'User has an invalid role assigned'
      });
    } catch (error) {
      console.error('Assignment restriction middleware error:', error);
      return res.status(500).json({
        error: 'Internal server error',
        code: 'AUTH_INTERNAL_ERROR',
        message: 'An error occurred during authorization'
      });
    }
  };
}

module.exports = {
  requireRole,
  enforceUnitRestriction,
  enforceAssignmentRestriction
};

/**
 * Authentication Middleware
 * 
 * Verifies JWT tokens and attaches user information to the request object.
 * 
 * Requirements:
 * - 2.1: Email and password authentication
 * - 2.5: Return user information including role and permissions
 */

const { verifyJWT } = require('./tokenGenerator');
const User = require('./user');

/**
 * Middleware to authenticate JWT token
 * 
 * Extracts the JWT token from the Authorization header, verifies it,
 * retrieves the user from the database, and attaches the user to req.user.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @returns {void} Calls next() on success, sends 401 response on failure
 * 
 * Expected Authorization header format: "Bearer <token>"
 * 
 * On success, attaches req.user with:
 * - id: User's MongoDB ObjectId
 * - username: User's username
 * - email: User's email
 * - name: User's full name
 * - role: User's role (ADMIN, OPERATOR, WORKER)
 * - status: User's status (active, inactive)
 * - mobile: User's mobile number (optional)
 * - unitId: User's unit ID (optional)
 * - isActive: User's active status
 */
async function authenticateToken(req, res, next) {
  try {
    // Extract token from Authorization header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || authHeader.trim() === '') {
      return res.status(401).json({
        error: 'Authentication required',
        code: 'AUTH_TOKEN_MISSING',
        message: 'No authorization header provided'
      });
    }

    // Check if header follows "Bearer <token>" format
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({
        error: 'Invalid authorization format',
        code: 'AUTH_INVALID_FORMAT',
        message: 'Authorization header must be in format: Bearer <token>'
      });
    }

    const token = parts[1];

    // Verify the JWT token
    let decoded;
    try {
      decoded = verifyJWT(token);
    } catch (error) {
      return res.status(401).json({
        error: 'Invalid or expired token',
        code: 'AUTH_TOKEN_INVALID',
        message: error.message
      });
    }

    // Extract user ID from decoded token
    const userId = decoded.userId;
    if (!userId) {
      return res.status(401).json({
        error: 'Invalid token payload',
        code: 'AUTH_INVALID_PAYLOAD',
        message: 'Token does not contain user ID'
      });
    }

    // Retrieve user from database
    const user = await User.findById(userId);
    
    if (!user) {
      return res.status(401).json({
        error: 'User not found',
        code: 'AUTH_USER_NOT_FOUND',
        message: 'User associated with token does not exist'
      });
    }

    // Check if user is active
    if (!user.isActive || user.status !== 'active') {
      return res.status(401).json({
        error: 'Account inactive',
        code: 'AUTH_ACCOUNT_INACTIVE',
        message: 'User account is not active'
      });
    }

    // Attach user information to request object (excluding password)
    req.user = {
      id: user._id,
      username: user.username,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      mobile: user.mobile,
      unitId: user.unitId,
      organizationId: user.organizationId,
      isActive: user.isActive
    };

    // Continue to next middleware
    next();
  } catch (error) {
    // Handle unexpected errors
    console.error('Authentication middleware error:', error);
    return res.status(500).json({
      error: 'Internal server error',
      code: 'AUTH_INTERNAL_ERROR',
      message: 'An error occurred during authentication'
    });
  }
}

module.exports = authenticateToken;

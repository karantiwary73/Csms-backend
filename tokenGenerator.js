/**
 * Token Generator Utility
 * 
 * Provides secure token generation for password resets and JWT authentication.
 * 
 * Requirements:
 * - 3.1: Generate unique reset tokens
 * - 9.5: Create cryptographically secure random tokens
 */

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

/**
 * Generate a cryptographically secure random token for password reset
 * Uses 32 bytes of random data, converted to hexadecimal string (64 characters)
 * 
 * @returns {string} A 64-character hexadecimal token
 * @throws {Error} If token generation fails
 */
function generateResetToken() {
  try {
    // Generate 32 bytes of random data
    const token = crypto.randomBytes(32).toString('hex');
    return token;
  } catch (error) {
    throw new Error(`Failed to generate reset token: ${error.message}`);
  }
}

/**
 * Generate a JWT token for authentication
 * 
 * @param {Object} payload - The data to encode in the token (typically user info)
 * @param {string} payload.userId - The user's ID
 * @param {string} payload.email - The user's email
 * @param {string} payload.role - The user's role
 * @param {string} [expiresIn='24h'] - Token expiration time (default: 24 hours)
 * @returns {string} The signed JWT token
 * @throws {Error} If JWT_SECRET is not configured or token generation fails
 */
function generateJWT(payload, expiresIn = '24h') {
  if (!payload) {
    throw new Error('Payload is required');
  }

  if (!payload.userId) {
    throw new Error('Payload must include userId');
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }

  try {
    const token = jwt.sign(payload, secret, { expiresIn });
    return token;
  } catch (error) {
    throw new Error(`Failed to generate JWT: ${error.message}`);
  }
}

/**
 * Verify and decode a JWT token
 * 
 * @param {string} token - The JWT token to verify
 * @returns {Object} The decoded token payload
 * @throws {Error} If token is invalid, expired, or JWT_SECRET is not configured
 */
function verifyJWT(token) {
  if (!token) {
    throw new Error('Token is required');
  }

  if (typeof token !== 'string') {
    throw new Error('Token must be a string');
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }

  try {
    const decoded = jwt.verify(token, secret);
    return decoded;
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new Error('Token has expired');
    } else if (error.name === 'JsonWebTokenError') {
      throw new Error('Invalid token');
    } else {
      throw new Error(`Failed to verify JWT: ${error.message}`);
    }
  }
}

module.exports = {
  generateResetToken,
  generateJWT,
  verifyJWT
};

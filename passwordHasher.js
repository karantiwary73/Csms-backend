/**
 * Password Hasher Utility
 * 
 * Provides secure password hashing and verification using bcrypt.
 * 
 * Requirements:
 * - 1.2: Hash passwords before storage
 * - 9.1: Use bcrypt for password hashing
 * - 9.2: Verify passwords against stored hashes
 */

const bcrypt = require('bcryptjs');

/**
 * Hash a plain text password using bcrypt with 10 salt rounds
 * 
 * @param {string} password - The plain text password to hash
 * @returns {Promise<string>} The hashed password
 * @throws {Error} If password is not provided or hashing fails
 */
async function hashPassword(password) {
  if (!password) {
    throw new Error('Password is required');
  }

  if (typeof password !== 'string') {
    throw new Error('Password must be a string');
  }

  const saltRounds = 10;
  const hashedPassword = await bcrypt.hash(password, saltRounds);
  return hashedPassword;
}

/**
 * Verify a plain text password against a bcrypt hash
 * 
 * @param {string} plainPassword - The plain text password to verify
 * @param {string} hashedPassword - The bcrypt hash to compare against
 * @returns {Promise<boolean>} True if password matches, false otherwise
 * @throws {Error} If parameters are not provided or verification fails
 */
async function verifyPassword(plainPassword, hashedPassword) {
  if (!plainPassword || !hashedPassword) {
    throw new Error('Both plainPassword and hashedPassword are required');
  }

  if (typeof plainPassword !== 'string' || typeof hashedPassword !== 'string') {
    throw new Error('Both plainPassword and hashedPassword must be strings');
  }

  const isMatch = await bcrypt.compare(plainPassword, hashedPassword);
  return isMatch;
}

module.exports = {
  hashPassword,
  verifyPassword
};

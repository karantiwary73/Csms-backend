/**
 * Authentication Service
 * Handles user authentication, password reset, and session management
 * 
 * Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.5, 3.6, 3.7, 3.8
 */

const User = require('./user');
const { hashPassword, verifyPassword } = require('./passwordHasher');
const { generateResetToken, generateJWT } = require('./tokenGenerator');
const EmailService = require('./emailService');
const userService = require('./userService');
const systemSettingsService = require('./systemSettingsService');

class AuthService {
  constructor() {
    this.emailService = new EmailService();
  }

  /**
   * Authenticate user with email and password
   * 
   * @param {string} email - User's email address
   * @param {string} password - User's plain text password
   * @returns {Promise<Object>} Object containing user info and JWT token
   * @throws {Error} If authentication fails
   * 
   * Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7
   */
  async login(email, password) {
    // Validate inputs
    if (!email || !password) {
      const error = new Error('Email and password are required');
      error.code = 'AUTH_MISSING_CREDENTIALS';
      throw error;
    }

    // Check if email looks like a mobile number (reject mobile authentication)
    // Mobile numbers typically contain only digits, +, -, (, ), spaces
    const mobilePattern = /^[\d\s\-\+\(\)]+$/;
    if (mobilePattern.test(email.trim())) {
      const error = new Error('Authentication with mobile number is not supported. Please use email.');
      error.code = 'AUTH_INVALID_METHOD';
      throw error;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      const error = new Error('Invalid email or password');
      error.code = 'AUTH_INVALID_CREDENTIALS';
      throw error;
    }

    // Find user by email (case-insensitive)
    const user = await User.findOne({ 
      email: email.toLowerCase() 
    });

    // User not found
    if (!user) {
      const error = new Error('Invalid email or password');
      error.code = 'AUTH_INVALID_CREDENTIALS';
      throw error;
    }

    // Verify password
    const isPasswordValid = await verifyPassword(password, user.password);
    if (!isPasswordValid) {
      const error = new Error('Invalid email or password');
      error.code = 'AUTH_INVALID_CREDENTIALS';
      throw error;
    }

    // Check if account is active
    if (!user.isActive || user.status !== 'active') {
      const error = new Error('Account is inactive');
      error.code = 'AUTH_ACCOUNT_INACTIVE';
      throw error;
    }

    // Update last login timestamp
    await userService.updateLastLogin(user._id);

    // Generate JWT token
    const token = generateJWT({
      userId: user._id.toString(),
      email: user.email,
      role: user.role
    });

    // Return user info (without password) and token
    return {
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        mobile: user.mobile,
        unitId: user.unitId,
        organizationId: user.organizationId,
        lastLogin: new Date() // Return the updated timestamp
      },
      token
    };
  }

  /**
   * Request password reset - generates token and sends email
   * 
   * @param {string} email - User's email address
   * @returns {Promise<Object>} Object with success status and message
   * @throws {Error} If email not found or email sending fails
   * 
   * Validates: Requirements 3.1, 3.2, 3.3, 3.4
   */
  async requestPasswordReset(email) {
    // Validate email
    if (!email) {
      const error = new Error('Email is required');
      error.code = 'RESET_EMAIL_REQUIRED';
      throw error;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      const error = new Error('Invalid email format');
      error.code = 'VALIDATION_INVALID_EMAIL';
      throw error;
    }

    // Find user by email
    const user = await User.findOne({ 
      email: email.toLowerCase() 
    });

    if (!user) {
      const error = new Error('No account found with that email address');
      error.code = 'RESET_EMAIL_NOT_FOUND';
      throw error;
    }

    // Generate reset token
    const resetToken = generateResetToken();

    // Set token expiry to 1 hour from now
    const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    // Update user with reset token and expiry
    user.resetToken = resetToken;
    user.resetTokenExpiry = resetTokenExpiry;
    await user.save();

    // Generate reset URL (this would typically be a frontend URL)
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;

    // Send password reset email
    const emailResult = await this.emailService.sendPasswordResetEmail(
      user.email,
      resetToken,
      resetUrl
    );

    if (!emailResult.success) {
      const error = new Error('Failed to send password reset email. Please check SMTP configuration.');
      error.code = 'EMAIL_SEND_FAILED';
      error.details = emailResult.error;
      throw error;
    }

    // Provide different messages based on environment
    const message = emailResult.devMode 
      ? 'Password reset email simulated in development mode. Check server console for reset details.'
      : 'Password reset email sent successfully';

    return {
      success: true,
      message,
      devMode: emailResult.devMode || false
    };
  }

  /**
   * Reset password using token
   * 
   * @param {string} token - Password reset token
   * @param {string} newPassword - New password (plain text, will be hashed)
   * @returns {Promise<Object>} Object with success status and message
   * @throws {Error} If token is invalid, expired, or password reset fails
   * 
   * Validates: Requirements 3.5, 3.6, 3.7, 3.8
   */
  async resetPassword(token, newPassword) {
    // Validate inputs
    if (!token || !newPassword) {
      const error = new Error('Token and new password are required');
      error.code = 'RESET_MISSING_PARAMS';
      throw error;
    }

    // Get security settings
    const securitySettings = await systemSettingsService.getSettingCategory('security');
    const minLength = securitySettings.passwordMinLength || 8;
    const requireSpecialChars = securitySettings.requireSpecialChars !== false;

    // Validate password strength
    if (newPassword.length < minLength) {
      const error = new Error(`Password must be at least ${minLength} characters long`);
      error.code = 'VALIDATION_PASSWORD_TOO_SHORT';
      throw error;
    }

    if (requireSpecialChars) {
      const specialCharPattern = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/;
      if (!specialCharPattern.test(newPassword)) {
        const error = new Error('Password must contain at least one special character (!@#$%^&*)');
        error.code = 'VALIDATION_PASSWORD_NO_SPECIAL_CHARS';
        throw error;
      }
    }

    // Find user by reset token
    const user = await User.findOne({ resetToken: token });

    if (!user) {
      const error = new Error('Password reset token is invalid or expired');
      error.code = 'RESET_INVALID_TOKEN';
      throw error;
    }

    // Check if token has expired
    if (!user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
      const error = new Error('Password reset token is invalid or expired');
      error.code = 'RESET_INVALID_TOKEN';
      throw error;
    }

    // Hash the new password
    const hashedPassword = await hashPassword(newPassword);

    // Update user password and clear reset token fields
    user.password = hashedPassword;
    user.resetToken = null;
    user.resetTokenExpiry = null;
    await user.save();

    return {
      success: true,
      message: 'Password reset successfully'
    };
  }

  /**
   * Verify a password against a hash (utility method)
   * 
   * @param {string} plainPassword - Plain text password
   * @param {string} hashedPassword - Hashed password
   * @returns {Promise<boolean>} True if password matches
   */
  async verifyPassword(plainPassword, hashedPassword) {
    return await verifyPassword(plainPassword, hashedPassword);
  }

  /**
   * Hash a password (utility method)
   * 
   * @param {string} password - Plain text password
   * @returns {Promise<string>} Hashed password
   */
  async hashPassword(password) {
    return await hashPassword(password);
  }
}

// Export singleton instance
module.exports = new AuthService();

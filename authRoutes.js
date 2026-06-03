/**
 * Authentication Routes
 * 
 * Provides endpoints for user authentication and password management:
 * - POST /api/auth/register - User registration
 * - POST /api/auth/login - User login
 * - POST /api/auth/forgot-password - Request password reset
 * - POST /api/auth/reset-password - Complete password reset
 * 
 * Requirements: 1.1, 2.1, 3.1, 3.6
 */

const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const authService = require('./authService');
const userService = require('./userService');
const User = require('./user');
const {
  validateUserRegistration,
  validateLogin,
  validatePasswordResetRequest,
  validatePasswordReset
} = require('./validateRequest');

/**
 * POST /api/auth/register
 * 
 * Register a new user
 * 
 * Request body:
 * - username: string (required)
 * - email: string (required, valid email format)
 * - password: string (required, min 8 characters)
 * - name: string (required)
 * - role: string (required, one of: ADMIN, OPERATOR, WORKER)
 * - mobile: string (optional, stored as profile data only)
 * - status: string (optional, 'active' or 'inactive')
 * 
 * Response:
 * - 201: User created successfully
 * - 400: Validation error
 * - 409: Email already exists
 * - 500: Server error
 * 
 * Validates: Requirements 1.1, 1.3, 1.4, 1.5, 1.6, 1.7
 */
router.post('/register', validateUserRegistration, async (req, res) => {
  try {
    const { username, email, password, name, role, mobile, status } = req.body;

    // Create user data object
    const userData = {
      username,
      email,
      password,
      name,
      role,
      mobile,
      status: status || 'active'
    };

    // For self-registration, we need to create the user first, then log the activity
    // We'll use a temporary ObjectId for createdBy and update it after creation
    const tempUserId = new mongoose.Types.ObjectId();
    const user = await userService.createUser(userData, tempUserId);

    // Update the createdBy to point to the user itself
    await User.findByIdAndUpdate(user.id, { createdBy: user.id });

    // Return success response (without password)
    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        mobile: user.mobile,
        isActive: user.isActive,
        createdDate: user.createdDate
      }
    });
  } catch (error) {
    // Handle duplicate email error
    if (error.code === 11000 || error.code === 'VALIDATION_EMAIL_EXISTS') {
      return res.status(409).json({
        error: 'Email address already registered',
        code: 'VALIDATION_EMAIL_EXISTS'
      });
    }

    // Handle validation errors
    if (error.code && error.code.startsWith('VALIDATION_')) {
      return res.status(400).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle other errors
    console.error('Registration error:', error);
    res.status(500).json({
      error: 'Failed to register user',
      code: 'REGISTRATION_FAILED'
    });
  }
});

/**
 * POST /api/auth/login
 * 
 * Authenticate user with email and password
 * 
 * Request body:
 * - email: string (required, valid email format)
 * - password: string (required)
 * 
 * Response:
 * - 200: Login successful, returns user info and JWT token
 * - 400: Validation error or invalid method (mobile number)
 * - 401: Invalid credentials
 * - 403: Account inactive
 * - 500: Server error
 * 
 * Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7
 */
router.post('/login', validateLogin, async (req, res) => {
  try {
    const { email, password } = req.body;

    // Authenticate user
    const result = await authService.login(email, password);

    // Return success response with user info and token
    res.status(200).json({
      success: true,
      message: 'Login successful',
      user: result.user,
      token: result.token
    });
  } catch (error) {
    // Handle mobile number authentication attempt
    if (error.code === 'AUTH_INVALID_METHOD') {
      return res.status(400).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle invalid credentials
    if (error.code === 'AUTH_INVALID_CREDENTIALS') {
      return res.status(401).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle inactive account
    if (error.code === 'AUTH_ACCOUNT_INACTIVE') {
      return res.status(403).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle missing credentials
    if (error.code === 'AUTH_MISSING_CREDENTIALS') {
      return res.status(400).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle other errors
    console.error('Login error:', error);
    res.status(500).json({
      error: 'Login failed',
      code: 'LOGIN_FAILED'
    });
  }
});

/**
 * POST /api/auth/forgot-password
 * 
 * Request password reset - generates token and sends email
 * 
 * Request body:
 * - email: string (required, valid email format)
 * 
 * Response:
 * - 200: Password reset email sent successfully
 * - 400: Validation error
 * - 404: Email not found
 * - 500: Server error or email send failure
 * 
 * Validates: Requirements 3.1, 3.2, 3.3, 3.4
 */
router.post('/forgot-password', validatePasswordResetRequest, async (req, res) => {
  try {
    const { email } = req.body;

    // Request password reset
    const result = await authService.requestPasswordReset(email);

    // Return success response
    res.status(200).json({
      success: true,
      message: result.message
    });
  } catch (error) {
    // Handle email not found
    if (error.code === 'RESET_EMAIL_NOT_FOUND') {
      return res.status(404).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle validation errors
    if (error.code === 'VALIDATION_INVALID_EMAIL' || error.code === 'RESET_EMAIL_REQUIRED') {
      return res.status(400).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle email send failure
    if (error.code === 'EMAIL_SEND_FAILED') {
      return res.status(500).json({
        error: error.message,
        code: error.code,
        details: error.details
      });
    }

    // Handle other errors
    console.error('Password reset request error:', error);
    res.status(500).json({
      error: 'Failed to process password reset request',
      code: 'RESET_REQUEST_FAILED'
    });
  }
});

/**
 * POST /api/auth/reset-password
 * 
 * Complete password reset with token
 * 
 * Request body:
 * - token: string (required, password reset token)
 * - newPassword: string (required, min 8 characters)
 * 
 * Response:
 * - 200: Password reset successful
 * - 400: Validation error, invalid/expired token, or password too short
 * - 500: Server error
 * 
 * Validates: Requirements 3.5, 3.6, 3.7, 3.8
 */
router.post('/reset-password', validatePasswordReset, async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    // Reset password
    const result = await authService.resetPassword(token, newPassword);

    // Return success response
    res.status(200).json({
      success: true,
      message: result.message
    });
  } catch (error) {
    // Handle invalid or expired token
    if (error.code === 'RESET_INVALID_TOKEN') {
      return res.status(400).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle validation errors
    if (error.code === 'RESET_MISSING_PARAMS' || error.code === 'VALIDATION_PASSWORD_TOO_SHORT') {
      return res.status(400).json({
        error: error.message,
        code: error.code
      });
    }

    // Handle other errors
    console.error('Password reset error:', error);
    res.status(500).json({
      error: 'Failed to reset password',
      code: 'RESET_FAILED'
    });
  }
});

module.exports = router;

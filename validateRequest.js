/**
 * Validation Middleware
 * 
 * Provides request validation using express-validator for various endpoints.
 * Returns 400 with validation errors if validation fails.
 * 
 * Requirements:
 * - 1.4: Email uniqueness and validation
 * - 10.1: Email format validation
 */

const { body, validationResult } = require('express-validator');

/**
 * Middleware to handle validation errors
 * 
 * Checks for validation errors from express-validator and returns
 * a 400 response with detailed error information if any errors exist.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @returns {void} Calls next() if no errors, sends 400 response if errors exist
 */
function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      errors: errors.array().map(err => ({
        field: err.path || err.param,
        message: err.msg,
        value: err.value
      }))
    });
  }
  
  next();
}

/**
 * Validation schema for user registration
 * 
 * Validates:
 * - username: required, non-empty string, trimmed
 * - email: required, valid email format, normalized to lowercase
 * - password: required, minimum 8 characters
 * - name: required, non-empty string, trimmed
 * - role: required, must be one of ADMIN, OPERATOR, WORKER
 * - mobile: optional string
 * - status: optional, must be 'active' or 'inactive' if provided
 */
const validateUserRegistration = [
  body('username')
    .trim()
    .notEmpty()
    .withMessage('Username is required')
    .isString()
    .withMessage('Username must be a string'),
  
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Invalid email format')
    .normalizeEmail(),
  
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long'),
  
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Name is required')
    .isString()
    .withMessage('Name must be a string'),
  
  body('role')
    .notEmpty()
    .withMessage('Role is required')
    .isIn(['ADMIN', 'OPERATOR', 'WORKER'])
    .withMessage('Role must be one of: ADMIN, OPERATOR, WORKER'),
  
  body('mobile')
    .optional()
    .isString()
    .withMessage('Mobile must be a string'),
  
  body('status')
    .optional()
    .isIn(['active', 'inactive'])
    .withMessage('Status must be either active or inactive'),
  
  handleValidationErrors
];

/**
 * Validation schema for user login
 * 
 * Validates:
 * - email: required, valid email format, normalized to lowercase
 * - password: required, non-empty
 */
const validateLogin = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Invalid email format')
    .normalizeEmail(),
  
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  
  handleValidationErrors
];

/**
 * Validation schema for profile update
 * 
 * Validates:
 * - username: optional, non-empty string if provided, trimmed
 * - email: optional, valid email format if provided, normalized to lowercase
 * - name: optional, non-empty string if provided, trimmed
 * - role: optional, must be one of ADMIN, OPERATOR, WORKER if provided
 * - mobile: optional string
 * - status: optional, must be 'active' or 'inactive' if provided
 * 
 * Note: At least one field must be provided for update
 */
const validateProfileUpdate = [
  body('username')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Username cannot be empty')
    .isString()
    .withMessage('Username must be a string'),
  
  body('email')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Email cannot be empty')
    .isEmail()
    .withMessage('Invalid email format')
    .normalizeEmail(),
  
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Name cannot be empty')
    .isString()
    .withMessage('Name must be a string'),
  
  body('role')
    .optional()
    .isIn(['ADMIN', 'OPERATOR', 'WORKER'])
    .withMessage('Role must be one of: ADMIN, OPERATOR, WORKER'),
  
  body('mobile')
    .optional()
    .isString()
    .withMessage('Mobile must be a string'),
  
  body('status')
    .optional()
    .isIn(['active', 'inactive'])
    .withMessage('Status must be either active or inactive'),
  
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean'),
  
  handleValidationErrors
];

/**
 * Validation schema for password reset request
 * 
 * Validates:
 * - email: required, valid email format, normalized to lowercase
 */
const validatePasswordResetRequest = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('Invalid email format')
    .normalizeEmail(),
  
  handleValidationErrors
];

/**
 * Validation schema for password reset completion
 * 
 * Validates:
 * - token: required, non-empty string
 * - newPassword: required, minimum 8 characters
 */
const validatePasswordReset = [
  body('token')
    .trim()
    .notEmpty()
    .withMessage('Reset token is required')
    .isString()
    .withMessage('Token must be a string'),
  
  body('newPassword')
    .notEmpty()
    .withMessage('New password is required')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long'),
  
  handleValidationErrors
];

/**
 * Validation schema for organization creation
 * 
 * Validates:
 * - name: required, non-empty string
 * - address: optional object with street, city, state, zipCode, country
 * - contactInfo: optional object with phone, email, website
 * - geoLocation: optional object with latitude and longitude
 * - smtpConfig: optional object with host, port, secure, auth
 */
const validateOrganizationCreate = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Organization name is required')
    .isString()
    .withMessage('Name must be a string'),
  
  body('address.street')
    .optional()
    .isString()
    .withMessage('Street must be a string'),
  
  body('address.city')
    .optional()
    .isString()
    .withMessage('City must be a string'),
  
  body('address.state')
    .optional()
    .isString()
    .withMessage('State must be a string'),
  
  body('address.zipCode')
    .optional()
    .isString()
    .withMessage('Zip code must be a string'),
  
  body('address.country')
    .optional()
    .isString()
    .withMessage('Country must be a string'),
  
  body('contactInfo.phone')
    .optional()
    .isString()
    .withMessage('Phone must be a string'),
  
  body('contactInfo.email')
    .optional()
    .isEmail()
    .withMessage('Invalid contact email format'),
  
  body('contactInfo.website')
    .optional()
    .isString()
    .withMessage('Website must be a string'),
  
  body('geoLocation.latitude')
    .optional()
    .isFloat({ min: -90, max: 90 })
    .withMessage('Latitude must be between -90 and 90'),
  
  body('geoLocation.longitude')
    .optional()
    .isFloat({ min: -180, max: 180 })
    .withMessage('Longitude must be between -180 and 180'),
  
  body('smtpConfig.host')
    .optional()
    .isString()
    .withMessage('SMTP host must be a string'),
  
  body('smtpConfig.port')
    .optional()
    .isInt({ min: 1, max: 65535 })
    .withMessage('SMTP port must be between 1 and 65535'),
  
  body('smtpConfig.secure')
    .optional()
    .isBoolean()
    .withMessage('SMTP secure must be a boolean'),
  
  body('smtpConfig.auth.user')
    .optional()
    .isString()
    .withMessage('SMTP auth user must be a string'),
  
  body('smtpConfig.auth.pass')
    .optional()
    .isString()
    .withMessage('SMTP auth password must be a string'),
  
  body('smtpConfig.from')
    .optional()
    .isString()
    .withMessage('SMTP from address must be a string'),
  
  handleValidationErrors
];

/**
 * Validation schema for organization update
 * 
 * More lenient than create - allows empty strings and handles type conversion
 */
const validateOrganizationUpdate = [
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Organization name cannot be empty')
    .isString()
    .withMessage('Name must be a string'),
  
  body('address.street')
    .optional()
    .isString()
    .withMessage('Street must be a string'),
  
  body('address.city')
    .optional()
    .isString()
    .withMessage('City must be a string'),
  
  body('address.state')
    .optional()
    .isString()
    .withMessage('State must be a string'),
  
  body('address.zipCode')
    .optional()
    .isString()
    .withMessage('Zip code must be a string'),
  
  body('address.country')
    .optional()
    .isString()
    .withMessage('Country must be a string'),
  
  body('contactInfo.phone')
    .optional()
    .isString()
    .withMessage('Phone must be a string'),
  
  body('contactInfo.email')
    .optional()
    .custom((value) => {
      if (value && value.trim() !== '') {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(value)) {
          throw new Error('Invalid contact email format');
        }
      }
      return true;
    }),
  
  body('contactInfo.website')
    .optional()
    .isString()
    .withMessage('Website must be a string'),
  
  body('geoLocation.latitude')
    .optional()
    .custom((value) => {
      if (value !== undefined && value !== null && value !== '') {
        const num = parseFloat(value);
        if (isNaN(num) || num < -90 || num > 90) {
          throw new Error('Latitude must be between -90 and 90');
        }
      }
      return true;
    }),
  
  body('geoLocation.longitude')
    .optional()
    .custom((value) => {
      if (value !== undefined && value !== null && value !== '') {
        const num = parseFloat(value);
        if (isNaN(num) || num < -180 || num > 180) {
          throw new Error('Longitude must be between -180 and 180');
        }
      }
      return true;
    }),
  
  body('smtpConfig.host')
    .optional()
    .isString()
    .withMessage('SMTP host must be a string'),
  
  body('smtpConfig.port')
    .optional()
    .custom((value) => {
      if (value !== undefined && value !== null && value !== '') {
        const num = parseInt(value);
        if (isNaN(num) || num < 1 || num > 65535) {
          throw new Error('SMTP port must be between 1 and 65535');
        }
      }
      return true;
    }),
  
  body('smtpConfig.secure')
    .optional()
    .isBoolean()
    .withMessage('SMTP secure must be a boolean'),
  
  body('smtpConfig.auth.user')
    .optional()
    .isString()
    .withMessage('SMTP auth user must be a string'),
  
  body('smtpConfig.auth.pass')
    .optional()
    .isString()
    .withMessage('SMTP auth password must be a string'),
  
  body('smtpConfig.from')
    .optional()
    .isString()
    .withMessage('SMTP from address must be a string'),
  
  handleValidationErrors
];

module.exports = {
  validateUserRegistration,
  validateLogin,
  validateProfileUpdate,
  validatePasswordResetRequest,
  validatePasswordReset,
  validateOrganizationCreate,
  validateOrganizationUpdate,
  handleValidationErrors
};

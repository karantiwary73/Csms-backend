/**
 * Reservation Input Validation Middleware
 * 
 * Provides validation for reservation and customer data fields.
 * Validates mobile numbers, emails, PIN codes, numeric fields, mandatory fields, and dates.
 * 
 * Requirements:
 * - 1.6: Mandatory field validation
 * - 1.7: Mobile number validation (10 digits)
 * - 1.8: Email format validation
 * - 1.9: PIN code validation (6 digits)
 * - 12.1-12.10: Input validation rules
 */

/**
 * Validates mobile number format (exactly 10 digits)
 * 
 * @param {string} value - The mobile number to validate
 * @returns {boolean} True if valid, false otherwise
 */
function validateMobileNumber(value) {
  if (!value) return false;
  const mobileRegex = /^\d{10}$/;
  return mobileRegex.test(value.toString());
}

/**
 * Validates email format
 * 
 * @param {string} value - The email to validate
 * @returns {boolean} True if valid, false otherwise
 */
function validateEmail(value) {
  if (!value) return false;
  // Standard email regex pattern
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(value.toString());
}

/**
 * Validates PIN code format (exactly 6 digits)
 * 
 * @param {string} value - The PIN code to validate
 * @returns {boolean} True if valid, false otherwise
 */
function validatePinCode(value) {
  if (!value) return false;
  const pinRegex = /^\d{6}$/;
  return pinRegex.test(value.toString());
}

/**
 * Validates numeric field (positive number)
 * 
 * @param {*} value - The value to validate
 * @param {string} fieldName - Name of the field for error messages
 * @param {Object} options - Validation options
 * @param {boolean} options.allowZero - Whether to allow zero (default: false)
 * @param {boolean} options.allowNegative - Whether to allow negative numbers (default: false)
 * @param {boolean} options.mustBeInteger - Whether value must be an integer (default: false)
 * @returns {Object} { valid: boolean, error: string|null }
 */
function validateNumericField(value, fieldName, options = {}) {
  const { allowZero = false, allowNegative = false, mustBeInteger = false } = options;
  
  if (value === null || value === undefined || value === '') {
    return { valid: false, error: `${fieldName} is required` };
  }
  
  const numValue = Number(value);
  
  if (isNaN(numValue)) {
    return { valid: false, error: `${fieldName} must be a number` };
  }
  
  if (mustBeInteger && !Number.isInteger(numValue)) {
    return { valid: false, error: `${fieldName} must be an integer` };
  }
  
  if (!allowNegative && numValue < 0) {
    return { valid: false, error: `${fieldName} must be non-negative` };
  }
  
  if (!allowZero && numValue === 0) {
    return { valid: false, error: `${fieldName} must be greater than 0` };
  }
  
  if (allowZero && !allowNegative && numValue < 0) {
    return { valid: false, error: `${fieldName} must be non-negative` };
  }
  
  return { valid: true, error: null };
}

/**
 * Validates mandatory field (not empty)
 * 
 * @param {*} value - The value to validate
 * @param {string} fieldName - Name of the field for error messages
 * @returns {Object} { valid: boolean, error: string|null }
 */
function validateMandatoryField(value, fieldName) {
  if (value === null || value === undefined || value === '' || 
      (typeof value === 'string' && value.trim() === '')) {
    return { valid: false, error: `${fieldName} is required` };
  }
  
  return { valid: true, error: null };
}

/**
 * Validates date field
 * 
 * @param {*} value - The date value to validate
 * @param {string} fieldName - Name of the field for error messages
 * @param {Object} options - Validation options
 * @param {boolean} options.allowPast - Whether to allow past dates (default: true)
 * @param {boolean} options.allowFuture - Whether to allow future dates (default: true)
 * @returns {Object} { valid: boolean, error: string|null }
 */
function validateDateField(value, fieldName, options = {}) {
  const { allowPast = true, allowFuture = true } = options;
  
  if (value === null || value === undefined || value === '') {
    return { valid: false, error: `${fieldName} is required` };
  }
  
  const dateValue = new Date(value);
  
  if (isNaN(dateValue.getTime())) {
    return { valid: false, error: `${fieldName} must be a valid date` };
  }
  
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const dateOnly = new Date(dateValue);
  dateOnly.setHours(0, 0, 0, 0);
  
  if (!allowPast && dateOnly < now) {
    return { valid: false, error: `${fieldName} cannot be in the past` };
  }
  
  if (!allowFuture && dateOnly > now) {
    return { valid: false, error: `${fieldName} cannot be in the future` };
  }
  
  return { valid: true, error: null };
}

/**
 * Middleware to validate reservation input
 * 
 * Validates all fields in req.body for reservation creation.
 * Returns 400 with error details if validation fails.
 * Calls next() if validation passes.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next middleware function
 * 
 * @returns {void} Calls next() if valid, sends 400 response if invalid
 */
function validateReservationInput(req, res, next) {
  const errors = [];
  const body = req.body;
  
  // Validate mandatory fields (only Name and Mobile are mandatory for Vendor/Farmer Details)
  const mandatoryFields = [
    'reservationNumber',
    'date',
    'expectedArrivalDate',
    'mobile',
    'customerName',
    'reservationRate',
    'reservedQuintal',
    'numberOfBags',
    'reservationFee'
  ];
  
  for (const field of mandatoryFields) {
    const validation = validateMandatoryField(body[field], field);
    if (!validation.valid) {
      errors.push({
        field,
        message: validation.error
      });
    }
  }
  
  // Validate mobile number (10 digits)
  if (body.mobile && !validateMobileNumber(body.mobile)) {
    errors.push({
      field: 'mobile',
      message: 'Mobile number must be exactly 10 digits'
    });
  }
  
  // Validate alternate mobile (10 digits or empty)
  if (body.altMobile && body.altMobile !== '' && !validateMobileNumber(body.altMobile)) {
    errors.push({
      field: 'altMobile',
      message: 'Alternate mobile number must be exactly 10 digits or empty'
    });
  }
  
  // Validate reservation number (max 10 characters)
  if (body.reservationNumber && body.reservationNumber.length > 10) {
    errors.push({
      field: 'reservationNumber',
      message: 'Reservation number must be 10 characters or less'
    });
  }
  
  // Validate email format (optional)
  if (body.email && body.email !== '' && !validateEmail(body.email)) {
    errors.push({
      field: 'email',
      message: 'Email address is not in valid format'
    });
  }
  
  // Validate PIN code (6 digits or empty)
  if (body.pinCode && body.pinCode !== '' && !validatePinCode(body.pinCode)) {
    errors.push({
      field: 'pinCode',
      message: 'PIN code must be exactly 6 digits or empty'
    });
  }
  
  // Validate reservation rate (positive number)
  if (body.reservationRate !== undefined && body.reservationRate !== null && body.reservationRate !== '') {
    const rateValidation = validateNumericField(body.reservationRate, 'reservationRate', { 
      allowZero: false,
      allowNegative: false 
    });
    if (!rateValidation.valid) {
      errors.push({
        field: 'reservationRate',
        message: rateValidation.error
      });
    }
  }
  
  // Validate reserved quintal (positive number)
  if (body.reservedQuintal !== undefined && body.reservedQuintal !== null && body.reservedQuintal !== '') {
    const quintalValidation = validateNumericField(body.reservedQuintal, 'reservedQuintal', { 
      allowZero: false,
      allowNegative: false 
    });
    if (!quintalValidation.valid) {
      errors.push({
        field: 'reservedQuintal',
        message: quintalValidation.error
      });
    }
  }
  
  // Validate number of bags (positive integer)
  if (body.numberOfBags !== undefined && body.numberOfBags !== null && body.numberOfBags !== '') {
    const bagsValidation = validateNumericField(body.numberOfBags, 'numberOfBags', { 
      allowZero: false,
      allowNegative: false,
      mustBeInteger: true
    });
    if (!bagsValidation.valid) {
      errors.push({
        field: 'numberOfBags',
        message: bagsValidation.error
      });
    }
  }
  
  // Validate reservation fee (non-negative number)
  if (body.reservationFee !== undefined && body.reservationFee !== null && body.reservationFee !== '') {
    const feeValidation = validateNumericField(body.reservationFee, 'reservationFee', { 
      allowZero: true,
      allowNegative: false 
    });
    if (!feeValidation.valid) {
      errors.push({
        field: 'reservationFee',
        message: feeValidation.error
      });
    }
  }
  
  // Validate date field (not in past)
  if (body.date) {
    const dateValidation = validateDateField(body.date, 'date', { 
      allowPast: true,
      allowFuture: true 
    });
    if (!dateValidation.valid) {
      errors.push({
        field: 'date',
        message: dateValidation.error
      });
    }
  }
  
  // Validate expected arrival date (allow today and future, not earlier than reservation date)
  if (body.expectedArrivalDate) {
    const arrivalDateValidation = validateDateField(body.expectedArrivalDate, 'expectedArrivalDate', { 
      allowPast: true,  // Allow past dates for flexibility (e.g., backdating reservations)
      allowFuture: true 
    });
    if (!arrivalDateValidation.valid) {
      errors.push({
        field: 'expectedArrivalDate',
        message: arrivalDateValidation.error
      });
    }
    
    // Additional validation: expected arrival date should not be earlier than reservation date
    if (body.date && body.expectedArrivalDate) {
      const reservationDate = new Date(body.date);
      const arrivalDate = new Date(body.expectedArrivalDate);
      reservationDate.setHours(0, 0, 0, 0);
      arrivalDate.setHours(0, 0, 0, 0);
      
      if (arrivalDate < reservationDate) {
        errors.push({
          field: 'expectedArrivalDate',
          message: 'Expected arrival date cannot be earlier than reservation date'
        });
      }
    }
  }
  
  // If there are validation errors, return 400 with error details
  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      code: 'VALIDATION_ERROR',
      details: errors
    });
  }
  
  // All validations passed, continue to next middleware
  next();
}

module.exports = {
  validateMobileNumber,
  validateEmail,
  validatePinCode,
  validateNumericField,
  validateMandatoryField,
  validateDateField,
  validateReservationInput
};

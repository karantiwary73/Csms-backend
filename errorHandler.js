/**
 * Global error handling middleware
 * Maps service errors to HTTP status codes and returns consistent error response format
 */

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error for debugging
  console.error('Error:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    timestamp: new Date().toISOString()
  });

  // Default error response
  let statusCode = 500;
  let errorCode = 'INTERNAL_SERVER_ERROR';
  let message = 'Internal server error';

  // Authentication errors
  if (err.name === 'JsonWebTokenError' || err.message === 'Invalid token') {
    statusCode = 401;
    errorCode = 'AUTH_INVALID_TOKEN';
    message = 'Invalid or malformed token';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    errorCode = 'AUTH_TOKEN_EXPIRED';
    message = 'Token has expired';
  }

  if (err.message === 'Invalid email or password') {
    statusCode = 401;
    errorCode = 'AUTH_INVALID_CREDENTIALS';
    message = 'Invalid email or password';
  }

  if (err.message === 'Account is inactive') {
    statusCode = 403;
    errorCode = 'AUTH_ACCOUNT_INACTIVE';
    message = 'Account is inactive';
  }

  if (err.message === 'Authentication with mobile number is not supported. Please use email.') {
    statusCode = 400;
    errorCode = 'AUTH_INVALID_METHOD';
    message = 'Authentication with mobile number is not supported. Please use email.';
  }

  // Password reset errors
  if (err.message === 'Password reset token is invalid or expired') {
    statusCode = 400;
    errorCode = 'RESET_INVALID_TOKEN';
    message = 'Password reset token is invalid or expired';
  }

  if (err.message === 'No account found with that email address') {
    statusCode = 404;
    errorCode = 'RESET_EMAIL_NOT_FOUND';
    message = 'No account found with that email address';
  }

  if (err.message === 'Failed to send password reset email') {
    statusCode = 500;
    errorCode = 'EMAIL_SEND_FAILED';
    message = 'Failed to send password reset email';
  }

  // Validation errors
  if (err.message === 'Email address already registered' || err.code === 11000) {
    statusCode = 409;
    errorCode = 'VALIDATION_EMAIL_EXISTS';
    message = 'Email address already registered';
  }

  if (err.message === 'Invalid email format') {
    statusCode = 400;
    errorCode = 'VALIDATION_INVALID_EMAIL';
    message = 'Invalid email format';
  }

  if (err.message === 'Role must be one of: ADMIN, OPERATOR, WORKER') {
    statusCode = 400;
    errorCode = 'VALIDATION_INVALID_ROLE';
    message = 'Role must be one of: ADMIN, OPERATOR, WORKER';
  }

  if (err.message && err.message.startsWith('Required field missing:')) {
    statusCode = 400;
    errorCode = 'VALIDATION_REQUIRED_FIELD';
    message = err.message;
  }

  // Authorization errors
  if (err.message === 'You do not have permission to perform this action') {
    statusCode = 403;
    errorCode = 'AUTH_INSUFFICIENT_PERMISSIONS';
    message = 'You do not have permission to perform this action';
  }

  if (err.message === 'Operators can only manage users within their assigned unit') {
    statusCode = 403;
    errorCode = 'AUTH_UNIT_RESTRICTION';
    message = 'Operators can only manage users within their assigned unit';
  }

  if (err.message === 'Workers cannot assign users or change unit mappings') {
    statusCode = 403;
    errorCode = 'AUTH_ASSIGNMENT_RESTRICTION';
    message = 'Workers cannot assign users or change unit mappings';
  }

  // Database errors
  if (err.name === 'MongoError' || err.name === 'MongooseError') {
    statusCode = 503;
    errorCode = 'DB_CONNECTION_ERROR';
    message = 'Database connection failed';
  }

  if (err.name === 'ValidationError') {
    statusCode = 400;
    errorCode = 'VALIDATION_ERROR';
    message = Object.values(err.errors).map(val => val.message).join(', ');
  }

  if (err.name === 'CastError') {
    statusCode = 400;
    errorCode = 'VALIDATION_INVALID_ID';
    message = 'Invalid ID format';
  }

  // Express validation errors
  if (err.array && typeof err.array === 'function') {
    statusCode = 400;
    errorCode = 'VALIDATION_ERROR';
    message = err.array().map(error => error.msg).join(', ');
  }

  // Return consistent error response format
  res.status(statusCode).json({
    success: false,
    error: {
      code: errorCode,
      message: message
    }
  });
};

module.exports = errorHandler;
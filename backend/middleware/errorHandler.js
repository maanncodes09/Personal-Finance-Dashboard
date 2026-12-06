
const ApiError = require('../utils/ApiError');

exports.notFound = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

// eslint-disable-next-line no-unused-vars
exports.errorHandler = (err, _req, res, _next) => {
  let status = err.statusCode || 500;
  let message = err.message || 'Server error';
  let errors = err.errors;

  if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON payload';
    errors = undefined;
  } else if (
    err.name === 'ValidationError' &&
    err.errors &&
    !Array.isArray(err.errors)
  ) {
    status = 400;
    message = 'Validation failed';
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message
    }));
  } else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid ${err.path}`;
    errors = undefined;
  } else if (err.code === 11000) {
    status = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `${field} already exists`;
    errors = undefined;
  } else if (
    err.name === 'JsonWebTokenError' ||
    err.name === 'TokenExpiredError'
  ) {
    status = 401;
    message = 'Invalid or expired token';
    errors = undefined;
  }

  if (status === 500 && process.env.NODE_ENV === 'production') {
    message = 'Server error';
  }

  if (status === 500) {
    console.error(err);
  }

  res.status(status).json({
    success: false,
    message,
    ...(errors ? { errors } : {})
  });
};

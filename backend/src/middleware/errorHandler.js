export const notFoundHandler = (req, res, next) => {
  const error = new Error(`Resource not found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};

export const errorHandler = (err, req, res, _next) => {
  const statusCode =
    res.statusCode && res.statusCode !== 200 ? res.statusCode : err.statusCode || 500;
  const isProd = process.env.NODE_ENV === 'production';

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      error: 'Validation Error',
      details: messages,
      success: false,
      message: 'Validation Error',
      errors: messages,
    });
  }

  // Bad JSON input / body-parser syntax error
  if (
    err instanceof SyntaxError &&
    (err.status === 400 || err.statusCode === 400) &&
    'body' in err
  ) {
    return res.status(400).json({
      error: 'Invalid JSON payload received',
      details: isProd ? null : err.message,
      success: false,
      message: 'Invalid JSON payload received',
    });
  }

  // Payload too large
  if (err.type === 'entity.too.large' || err.status === 413) {
    return res.status(413).json({
      error: 'Payload Too Large',
      details: 'Request payload exceeds the configured limit (10MB)',
      success: false,
      message: 'Payload Too Large',
    });
  }

  // CastError (e.g. invalid date or ObjectId)
  if (err.name === 'CastError') {
    return res.status(400).json({
      error: `Invalid format for field ${err.path}`,
      details: isProd ? null : err.message,
      success: false,
      message: `Invalid format for field ${err.path}`,
    });
  }

  // Never leak stack traces or internal server exception messages on 5xx in production
  const hideInternalDetails = isProd && statusCode >= 500 && !err.isOperational;
  const safeMessage = hideInternalDetails
    ? 'Internal Server Error'
    : err.message || 'Internal Server Error';

  res.status(statusCode).json({
    error: safeMessage,
    details: hideInternalDetails ? null : err.details || null,
    success: false,
    message: safeMessage,
    ...(!isProd && process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

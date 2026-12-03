'use strict';
const { ZodError } = require('zod');
const { Prisma } = require('@prisma/client');
const env = require('../config/env');
const { ApiError } = require('../utils/ApiError');

const notFound = (req, res, next) => next(new ApiError(404, `Route ${req.method} ${req.originalUrl} not found`));

// Central error handler: never leaks stack traces or database internals in production.
// eslint-disable-next-line no-unused-vars
const errorHandler = (error, req, res, next) => {
  let statusCode = error.statusCode || 500;
  let message = error.message || 'Unexpected server error';
  let details = error.details;

  if (error instanceof ZodError) {
    statusCode = 422;
    message = 'Validation failed';
    details = error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      statusCode = 409;
      message = `Duplicate value for ${(error.meta?.target || []).join(', ') || 'a unique field'}`;
    } else if (error.code === 'P2025') {
      statusCode = 404;
      message = 'Record not found';
    } else if (error.code === 'P2003') {
      statusCode = 409;
      message = 'Related record is missing or still referenced';
    } else {
      statusCode = 400;
      message = 'Database request could not be completed';
    }
  } else if (error.code === 'LIMIT_FILE_SIZE') {
    statusCode = 413;
    message = `File is too large. Maximum size is ${env.maxUploadMb}MB`;
  } else if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
    statusCode = 400;
    message = 'Too many files or unexpected upload field';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body is too large';
  }

  if (statusCode >= 500) {
    console.error('[error]', req.method, req.originalUrl, error);
    if (env.isProduction) message = 'Unexpected server error';
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(details ? { details } : {}),
    ...(!env.isProduction && statusCode >= 500 ? { stack: error.stack } : {}),
  });
};

module.exports = { notFound, errorHandler };

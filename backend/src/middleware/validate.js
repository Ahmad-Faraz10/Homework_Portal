'use strict';
const { z } = require('zod');
const { ApiError } = require('../utils/ApiError');

// Validates and replaces request parts with parsed data. Unknown keys are stripped.
const validate = (schemas) => (req, res, next) => {
  try {
    if (schemas.body) req.body = schemas.body.parse(req.body);
    if (schemas.query) req.validatedQuery = schemas.query.parse(req.query);
    if (schemas.params) req.params = schemas.params.parse(req.params);
    return next();
  } catch (error) {
    if (error instanceof z.ZodError) {
      const details = error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return next(new ApiError(422, 'Validation failed', details));
    }
    return next(error);
  }
};

const idParam = z.object({ id: z.coerce.number().int().positive() });

const email = z.string().trim().toLowerCase().email('A valid email address is required');
const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');
const optionalText = (max) => z.string().trim().max(max).optional().or(z.literal('')).transform((v) => v || undefined);
const mobileNumber = z
  .string()
  .trim()
  .regex(/^[0-9+\-\s()]{7,20}$/, 'Enter a valid mobile number');

module.exports = { z, validate, idParam, email, password, optionalText, mobileNumber };

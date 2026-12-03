'use strict';
const rateLimit = require('express-rate-limit');

const base = {
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please slow down and try again shortly' },
};

const apiLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, limit: 1200 });

const authLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: { success: false, message: 'Too many sign-in attempts. Try again in 15 minutes.' },
});

const registerLimiter = rateLimit({ ...base, windowMs: 60 * 60 * 1000, limit: 10 });

const uploadLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, limit: 120 });

module.exports = { apiLimiter, authLimiter, registerLimiter, uploadLimiter };

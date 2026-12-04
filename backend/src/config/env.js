'use strict';
const path = require('path');
const crypto = require('crypto');

require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
require('dotenv').config();

const nodeEnv = process.env.NODE_ENV || 'development';
const databaseUrl = process.env.DATABASE_URL || 'file:./demo.db';
// The generated Prisma client resolves env("DATABASE_URL") itself, so the
// resolved fallback must be visible on the process before any query runs.
process.env.DATABASE_URL = databaseUrl;

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  jwtSecret = crypto.randomBytes(48).toString('hex');
  if (nodeEnv === 'production') {
    // Random per-boot secret keeps the deployment usable without leaking a
    // hardcoded credential; sessions are invalidated on restart. Set JWT_SECRET
    // in the hosting environment for stable sessions.
    console.warn('[security] JWT_SECRET not set - generated an ephemeral secret for this process.');
  }
}

const env = {
  nodeEnv,
  isProduction: nodeEnv === 'production',
  port: Number(process.env.PORT || 3000),
  databaseUrl,
  isSqlite: !/^mysql:\/\//i.test(databaseUrl),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
  admin: {
    email: process.env.ADMIN_EMAIL || 'ahmad@school.edu',
    password: process.env.ADMIN_PASSWORD || 'Ahmad@123',
    name: process.env.ADMIN_NAME || 'Portal Administrator',
  },
  // Teachers and students are never invented on a fresh deployment: the portal
  // starts with the admin account only, and real accounts are created in the app.
  seedDemoData: (process.env.SEED_DEMO_DATA || 'false') !== 'false',
  uploadDir: path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'backend/uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 5),
  trustProxy: Number(process.env.TRUST_PROXY || 1),
  autoBootstrapDemoDb: (process.env.AUTO_BOOTSTRAP_DEMO_DB || 'true') !== 'false',
};

module.exports = env;

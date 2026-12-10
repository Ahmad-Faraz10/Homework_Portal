'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
require('dotenv').config();

const nodeEnv = process.env.NODE_ENV || 'development';

/**
 * Persistent data directory.
 *
 * Every deploy starts from a fresh container filesystem, so a database or an
 * upload stored inside the image is thrown away on the next release. When the
 * deployment mounts a persistent disk (AppJet mounts it at /data on plans that
 * include disks) the SQLite database and the uploaded homework live there and
 * survive redeploys. DATA_DIR overrides the location, and an external
 * DATABASE_URL (for example MySQL) always wins over the bundled file database.
 *
 * Without a writable data directory the portal keeps working on the bundled
 * demo file, but its contents are part of the image and reset on redeploy.
 */
function resolveDataDir() {
  const candidates = [process.env.DATA_DIR, '/data'];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      fs.mkdirSync(candidate, { recursive: true });
      fs.accessSync(candidate, fs.constants.W_OK);
      return path.resolve(candidate);
    } catch (error) {
      // Not mounted, or not writable by this user - try the next candidate.
    }
  }
  return null;
}

const dataDir = resolveDataDir();
const defaultDatabaseFile = path.resolve(__dirname, '../../prisma/demo.db');
const sqliteFile = dataDir ? path.join(dataDir, 'school.db') : defaultDatabaseFile;
const databaseUrl = process.env.DATABASE_URL || `file:${sqliteFile}`;
// The generated Prisma client resolves env("DATABASE_URL") itself, so the
// resolved fallback must be visible on the process before any query runs.
process.env.DATABASE_URL = databaseUrl;

const defaultUploadDir = path.resolve(process.cwd(), 'backend/uploads');
const uploadDir = process.env.UPLOAD_DIR
  ? path.resolve(process.cwd(), process.env.UPLOAD_DIR)
  : dataDir
    ? path.join(dataDir, 'uploads')
    : defaultUploadDir;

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
  dataDir,
  // True when the database and uploads sit on a mounted persistent disk or an
  // external server, so they are not part of the replaceable container image.
  persistentStorage: Boolean(dataDir) || !/^file:/i.test(databaseUrl),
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
  uploadDir,
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 5),
  trustProxy: Number(process.env.TRUST_PROXY || 1),
  autoBootstrapDemoDb: (process.env.AUTO_BOOTSTRAP_DEMO_DB || 'true') !== 'false',
};

module.exports = env;

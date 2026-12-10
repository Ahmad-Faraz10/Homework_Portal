'use strict';
/**
 * Startup bootstrap for single-service deployments.
 *
 * The canonical production datasource is MySQL, which is provisioned and
 * migrated outside the container (`prisma migrate deploy`). When the portal
 * runs on the bundled SQLite datasource (no DATABASE_URL / file: URL), the
 * container starts with an empty filesystem, so we create the schema and seed
 * the core dataset once — never on a database that already has users.
 *
 * The database file and the upload folder are placed on the persistent data
 * directory when one is mounted (see config/env.js), so students, homework,
 * submissions and marks survive a redeploy instead of being rebuilt from the
 * image every release.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const env = require('./config/env');

const scriptsDir = path.resolve(__dirname, '../scripts');

function runNodeScript(scriptPath) {
  execFileSync(process.execPath, [scriptPath], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: env.databaseUrl },
  });
}

/** Create the upload folder so homework files land on persistent storage. */
function ensureStorage() {
  try {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  } catch (error) {
    console.error(`[bootstrap] could not create upload directory ${env.uploadDir}:`, error.message);
    throw error;
  }
  if (env.persistentStorage) {
    console.log(`[bootstrap] persistent storage in use (database: ${env.databaseUrl.replace(/\/\/[^@]*@/, '//***@')}, uploads: ${env.uploadDir})`);
  } else {
    console.warn('[bootstrap] no persistent disk detected - data lives in the container image and is reset on redeploy. Mount a disk (DATA_DIR) or set DATABASE_URL to a MySQL server to keep data.');
  }
}

async function bootstrapDemoDatabase() {
  ensureStorage();

  if (!env.isSqlite) {
    console.log('[bootstrap] external database detected - schema is managed by migrations');
    return;
  }
  if (!env.autoBootstrapDemoDb) {
    console.log('[bootstrap] AUTO_BOOTSTRAP_DEMO_DB=false - skipping database setup');
    return;
  }

  try {
    // db push is additive: existing tables and rows are kept, only missing
    // columns/tables are added, so an existing portal database is never wiped.
    runNodeScript(path.join(scriptsDir, 'db-push.mjs'));
  } catch (error) {
    console.error('[bootstrap] schema push failed:', error.message);
    throw error;
  }

  const prisma = require('./config/db');
  let userCount = 0;
  try {
    userCount = await prisma.user.count();
  } catch (error) {
    console.error('[bootstrap] could not read user count:', error.message);
    throw error;
  }

  if (userCount > 0) {
    console.log(`[bootstrap] database already seeded (${userCount} users) - keeping existing data`);
    return;
  }
  // seed.js always creates the core dataset (admin, sessions, subjects) and adds
  // teachers/students only when SEED_DEMO_DATA=true, so a fresh container always
  // ends up with a working admin login and no invented people.
  console.log('[bootstrap] seeding core dataset (demo teachers/students only when SEED_DEMO_DATA=true)');
  runNodeScript(path.resolve(__dirname, '../prisma/seed.js'));
}

module.exports = { bootstrapDemoDatabase, ensureStorage };

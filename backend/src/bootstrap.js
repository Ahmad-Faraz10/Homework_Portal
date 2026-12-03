'use strict';
/**
 * Startup bootstrap for single-service deployments.
 *
 * The canonical production datasource is MySQL, which is provisioned and
 * migrated outside the container (`prisma migrate deploy`). When the portal
 * runs on the bundled SQLite demo datasource (no DATABASE_URL / file: URL),
 * the container starts with an empty filesystem, so we create the schema and
 * seed the demo dataset once — never on a database that already has users.
 */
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

async function bootstrapDemoDatabase() {
  if (!env.isSqlite) {
    console.log('[bootstrap] external database detected - schema is managed by migrations');
    return;
  }
  if (!env.autoBootstrapDemoDb) {
    console.log('[bootstrap] AUTO_BOOTSTRAP_DEMO_DB=false - skipping demo database setup');
    return;
  }

  try {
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
    console.log(`[bootstrap] demo database already seeded (${userCount} users)`);
    return;
  }
  // seed.js always creates the core dataset (admin, sessions, subjects) and adds
  // teachers/students only when SEED_DEMO_DATA=true, so a fresh container always
  // ends up with a working admin login and no invented people.
  console.log('[bootstrap] seeding core dataset (demo teachers/students only when SEED_DEMO_DATA=true)');
  runNodeScript(path.resolve(__dirname, '../prisma/seed.js'));
}

module.exports = { bootstrapDemoDatabase };

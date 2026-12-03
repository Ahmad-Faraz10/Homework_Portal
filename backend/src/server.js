'use strict';
const app = require('./app');
const env = require('./config/env');
const prisma = require('./config/db');
const { bootstrapDemoDatabase } = require('./bootstrap');

let server;

async function start() {
  await bootstrapDemoDatabase();

  server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`[api] listening on 0.0.0.0:${env.port} (${env.nodeEnv}, ${env.isSqlite ? 'sqlite-demo' : 'mysql'})`);
  });
}

const shutdown = async (signal) => {
  console.log(`[api] ${signal} received, shutting down`);
  if (!server) process.exit(0);
  server.close(async () => {
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((error) => {
  console.error('[api] failed to start:', error);
  process.exit(1);
});

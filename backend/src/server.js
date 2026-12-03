'use strict';
const app = require('./app');
const env = require('./config/env');
const prisma = require('./config/db');

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`[api] listening on 0.0.0.0:${env.port} (${env.nodeEnv}, ${env.isSqlite ? 'sqlite-demo' : 'mysql'})`);
});

const shutdown = async (signal) => {
  console.log(`[api] ${signal} received, shutting down`);
  server.close(async () => {
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

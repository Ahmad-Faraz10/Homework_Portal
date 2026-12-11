'use strict';
/**
 * Database storage usage for the admin dashboard pie chart.
 *
 * The numbers are measured, not estimated:
 *  - SQLite: size of the database file plus its WAL/SHM companions on disk.
 *  - MySQL:  data + index length of the current schema.
 *
 * Capacity comes from an explicit quota (DB_STORAGE_LIMIT_MB) when the
 * deployment knows its database limit, otherwise from the free/total space of
 * the volume that holds the database. When neither is available the report
 * says so instead of inventing a percentage.
 */
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const prisma = require('../config/db');

const MB = 1024 * 1024;

const quotaBytes = () => {
  const mb = Number(process.env.DB_STORAGE_LIMIT_MB || 0);
  return Number.isFinite(mb) && mb > 0 ? Math.round(mb * MB) : 0;
};

/**
 * `file:/data/school.db?connection_limit=1` -> `/data/school.db`
 * Prisma resolves a relative `file:./x.db` against the schema folder
 * (backend/prisma), so the same rule is applied here before measuring.
 */
const sqliteFile = () => {
  const raw = String(env.databaseUrl || '').replace(/^file:/i, '').split('?')[0];
  if (!raw) return '';
  return path.isAbsolute(raw) ? raw : path.resolve(__dirname, '../../prisma', raw);
};

const fileSize = (file) => {
  try {
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
};

/** Total/free bytes of the volume holding the database, when the OS reports it. */
const volumeSpace = (dir) => {
  try {
    const stat = fs.statfsSync(dir);
    const blockSize = Number(stat.bsize) || 0;
    return {
      total: blockSize * Number(stat.blocks || 0),
      free: blockSize * Number(stat.bavail || 0),
    };
  } catch {
    return null;
  }
};

const countTables = async () => {
  try {
    const rows = env.isSqlite
      ? await prisma.$queryRawUnsafe(
          "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%'"
        )
      : await prisma.$queryRawUnsafe(
          'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()'
        );
    return Number(rows && rows[0] ? rows[0].n : 0) || 0;
  } catch {
    return 0;
  }
};

const databaseStorage = async () => {
  const quota = quotaBytes();
  let usedBytes = 0;
  let volume = null;

  if (env.isSqlite) {
    const file = sqliteFile();
    usedBytes = fileSize(file) + fileSize(`${file}-wal`) + fileSize(`${file}-shm`);
    volume = volumeSpace(path.dirname(file));
  } else {
    try {
      const rows = await prisma.$queryRawUnsafe(
        'SELECT COALESCE(SUM(data_length + index_length), 0) AS size FROM information_schema.tables WHERE table_schema = DATABASE()'
      );
      usedBytes = Number(rows && rows[0] ? rows[0].size : 0) || 0;
    } catch {
      usedBytes = 0;
    }
  }

  const capacityBytes = quota || (volume ? volume.total : 0);
  const limitSource = quota ? 'quota' : volume ? 'disk' : 'unknown';
  const freeBytes = capacityBytes ? Math.max(capacityBytes - usedBytes, 0) : 0;
  const percentUsed = capacityBytes ? Math.min(100, (usedBytes / capacityBytes) * 100) : null;

  return {
    engine: env.isSqlite ? 'sqlite' : 'mysql',
    database: env.isSqlite ? 'file' : 'mysql',
    persistent: Boolean(env.dataDir),
    dataDir: env.dataDir || null,
    usedBytes,
    capacityBytes,
    freeBytes,
    percentUsed: percentUsed === null ? null : Number(percentUsed.toFixed(2)),
    limitSource,
    volumeFreeBytes: volume ? volume.free : null,
    tableCount: await countTables(),
    checkedAt: new Date().toISOString(),
  };
};

module.exports = { databaseStorage };

#!/usr/bin/env node
/**
 * Pushes the current schema to the configured database.
 * For SQLite demo databases this creates the file schema (no migrations needed).
 * For MySQL, prefer `npx prisma migrate deploy` (see backend/prisma/migrations)
 * or this script during development.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const prismaDir = path.resolve(here, '..', 'prisma');
const databaseUrl = process.env.DATABASE_URL || 'file:./demo.db';
const isSqlite = !/^mysql:\/\//i.test(databaseUrl);
const schema = path.join(prismaDir, isSqlite ? 'schema.sqlite.prisma' : 'schema.prisma');

if (isSqlite && !existsSync(schema)) {
  execFileSync(process.execPath, [path.join(here, 'prisma-prepare.mjs')], { stdio: 'inherit' });
}

const prismaBin = path.resolve(here, '..', '..', 'node_modules', 'prisma', 'build', 'index.js');
const cli = ['db', 'push', `--schema=${schema}`, '--skip-generate', '--accept-data-loss'];
const env = { ...process.env, DATABASE_URL: databaseUrl };

try {
  if (existsSync(prismaBin)) {
    execFileSync(process.execPath, [prismaBin, ...cli], { stdio: 'inherit', env });
  } else {
    execFileSync('npx', ['--no-install', 'prisma', ...cli], { stdio: 'inherit', env });
  }
  console.log(`[prisma] schema pushed (${isSqlite ? 'sqlite demo' : 'mysql'})`);
} catch (error) {
  console.error('[prisma] db push failed:', error.message);
  process.exit(1);
}

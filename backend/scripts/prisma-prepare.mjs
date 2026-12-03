#!/usr/bin/env node
/**
 * Prepares Prisma for the configured datasource.
 *
 * - DATABASE_URL starts with "mysql://"  -> generate client from schema.prisma (MySQL, canonical)
 * - otherwise (default file:./demo.db)   -> derive schema.sqlite.prisma from schema.prisma
 *                                           (same models, sqlite provider, native @db types removed)
 *                                           and generate the client from it.
 *
 * This keeps one source of truth for the data model while allowing the portal to
 * run locally/in this sandbox without a MySQL server. Production should use MySQL.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const prismaDir = path.resolve(here, '..', 'prisma');
const mysqlSchema = path.join(prismaDir, 'schema.prisma');
const sqliteSchema = path.join(prismaDir, 'schema.sqlite.prisma');

const databaseUrl = process.env.DATABASE_URL || 'file:./demo.db';
export const isSqlite = !/^mysql:\/\//i.test(databaseUrl);

export function buildSqliteSchema(source) {
  return source
    .replace(/provider\s*=\s*"mysql"/, 'provider = "sqlite"')
    // strip MySQL native type attributes such as @db.VarChar(191) / @db.Text
    .replace(/\s@db\.[A-Za-z]+(\([^)]*\))?/g, '')
    .replace(
      /^\/\/ Canonical datasource: MySQL[\s\S]*?^\/\/ the same model definitions work on MySQL and SQLite\.$/m,
      '// GENERATED FILE - do not edit. Derived from schema.prisma by scripts/prisma-prepare.mjs\n// for SQLite demo/local runs. MySQL remains the canonical production datasource.'
    );
}

const source = readFileSync(mysqlSchema, 'utf8');
const generated = buildSqliteSchema(source);
if (!existsSync(sqliteSchema) || readFileSync(sqliteSchema, 'utf8') !== generated) {
  writeFileSync(sqliteSchema, generated);
  console.log('[prisma] regenerated prisma/schema.sqlite.prisma from schema.prisma');
}

const schema = isSqlite ? sqliteSchema : mysqlSchema;
const prismaBin = path.resolve(here, '..', '..', 'node_modules', 'prisma', 'build', 'index.js');
const prismaCli = existsSync(prismaBin) ? prismaBin : null;

const args = ['generate', `--schema=${schema}`];
try {
  if (prismaCli) {
    execFileSync(process.execPath, [prismaCli, ...args], { stdio: 'inherit' });
  } else {
    execFileSync('npx', ['--no-install', 'prisma', ...args], { stdio: 'inherit' });
  }
  console.log(`[prisma] client generated for ${isSqlite ? 'sqlite (demo)' : 'mysql'}`);
} catch (error) {
  console.error('[prisma] generate failed:', error.message);
  process.exit(1);
}

if (process.argv[1] && process.argv[1].endsWith('prisma-prepare.mjs')) {
  console.log(`[prisma] active schema: ${schema}`);
}

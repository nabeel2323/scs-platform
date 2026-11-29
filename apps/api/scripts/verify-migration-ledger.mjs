#!/usr/bin/env node
/**
 * Read-only migration ledger verification.
 *
 * Staging requires the exact target/approval contract used by the dedicated
 * read-only audit principal. Test runs are restricted to loopback disposable
 * PostgreSQL and an explicitly named database. No other environment is allowed.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import {
  assertStagingReadOnlyAuditTarget,
  setStagingReadOnlyAuditActorContext,
} from './staging-read-only-audit-safety.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const migrationsDir = process.env['MIGRATIONS_DIR']
  ? path.resolve(process.env['MIGRATIONS_DIR'])
  : path.resolve(__dirname, '..', '..', '..', 'infra', 'drizzle', 'migrations');

function fail(message, exitCode = 2) {
  const error = new Error(message);
  error.exitCode = exitCode;
  throw error;
}

function validatePreConnectConfiguration(connectionString) {
  const environment = process.env['SCS_ENVIRONMENT']?.trim().toLowerCase();
  if (!environment) fail('SCS_ENVIRONMENT must be explicitly set to staging or test.');

  if (environment === 'staging') {
    const expectedDatabase = process.env['SCS_STAGING_READ_ONLY_AUDIT_DATABASE']?.trim();
    if (!expectedDatabase) {
      fail('SCS_STAGING_READ_ONLY_AUDIT_DATABASE must name the exact target database.');
    }
    if (
      process.env['SCS_STAGING_READ_ONLY_AUDIT_APPROVAL'] !==
      'I_APPROVE_STAGING_READ_ONLY_AUDIT:' + expectedDatabase
    ) {
      fail('SCS_STAGING_READ_ONLY_AUDIT_APPROVAL must match the exact target database.');
    }
    const caFile = process.env['PGSSLROOTCERT'];
    if (!caFile || !fs.existsSync(caFile) || !fs.readFileSync(caFile, 'utf8').trim()) {
      fail('PGSSLROOTCERT must point to a non-empty verified CA certificate for staging.');
    }
    return { environment, expectedDatabase };
  }

  if (environment === 'test') {
    if (process.env['SCS_TEST_DATABASE_CONFIRM'] !== 'true') {
      fail('SCS_TEST_DATABASE_CONFIRM=true is required for the disposable test ledger verifier.');
    }
    const expectedDatabase = process.env['SCS_TEST_DATABASE']?.trim();
    if (!expectedDatabase) fail('SCS_TEST_DATABASE must name the exact disposable test database.');
    let parsed;
    try {
      parsed = new URL(connectionString);
    } catch {
      fail('DATABASE_URL is not a valid PostgreSQL URL.');
    }
    if (!['localhost', '127.0.0.1', '::1'].includes(parsed.hostname)) {
      fail('Test ledger verification is restricted to loopback PostgreSQL hosts.');
    }
    return { environment, expectedDatabase };
  }

  fail('Migration ledger verification is denied outside explicit staging or disposable test environments.');
}

async function main() {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) fail('DATABASE_URL environment variable is required');

  const target = validatePreConnectConfiguration(connectionString);
  console.log('Migration Ledger Verification');
  console.log('==============================\\n');
  console.log(`Migrations directory: ${migrationsDir}\\n`);

  if (!fs.existsSync(migrationsDir)) fail(`Migrations directory not found: ${migrationsDir}`);

  const migrationFiles = fs.readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort();
  console.log(`Found ${migrationFiles.length} migration file(s):`);

  const caFile = process.env['PGSSLROOTCERT'];
  const pool = new Pool({
    connectionString,
    max: 1,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    ...(target.environment === 'staging' && caFile
      ? { ssl: { ca: fs.readFileSync(caFile, 'utf8'), rejectUnauthorized: true } }
      : {}),
  });

  let client;
  let transactionOpen = false;
  try {
    client = await pool.connect();
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;

    if (target.environment === 'staging') {
      await assertStagingReadOnlyAuditTarget(client, 'migration-ledger-verifier');
      await setStagingReadOnlyAuditActorContext(client, 'migration-ledger-verifier');
    } else {
      const identity = await client.query(
        'SELECT current_database()::text AS current_database',
      );
      if (identity.rows[0]?.current_database !== target.expectedDatabase) {
        fail('Connected test database does not match SCS_TEST_DATABASE.');
      }
      await setStagingReadOnlyAuditActorContext(client, 'migration-ledger-verifier-test');
    }

    const tableCheck = await client.query(
      `SELECT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = '_migration_log'
      ) AS exists`,
    );
    if (!tableCheck.rows[0]?.exists) {
      fail('_migration_log table does not exist. Run migrations first to create the ledger table.');
    }

    const logResult = await client.query(
      'SELECT name FROM public._migration_log ORDER BY name',
    );
    const loggedMigrations = new Set(logResult.rows.map((row) => row.name));

    console.log(`Found ${migrationFiles.length} migration file(s) and ${loggedMigrations.size} ledger entr(y/ies).`);

    const missing = migrationFiles.filter((file) => !loggedMigrations.has(file));
    const extra = [...loggedMigrations].filter((name) => !migrationFiles.includes(name));

    if (missing.length > 0) {
      console.error('✗ VERIFICATION FAILED');
      console.error(`\\n${missing.length} migration file(s) not recorded in _migration_log:`);
      for (const file of missing) console.error(`  - ${file}`);
      fail('Migration ledger is missing one or more migration files.', 1);
    }

    if (extra.length > 0) {
      console.warn('⚠ WARNING: Orphaned _migration_log entries detected');
      for (const name of extra) console.warn(`  - ${name}`);
    }

    await client.query('COMMIT');
    transactionOpen = false;
    console.log('✓ VERIFICATION PASSED');
    console.log(`\\nAll ${migrationFiles.length} migration file(s) are recorded in _migration_log.`);
  } finally {
    if (client) {
      if (transactionOpen) {
        try { await client.query('ROLLBACK'); } catch { /* preserve original failure */ }
      }
      client.release();
    }
    await pool.end();
  }
}

main().catch((error) => {
  console.error('✗ Verification failed:', error instanceof Error ? error.message : String(error));
  process.exitCode = Number.isInteger(error?.exitCode) ? error.exitCode : 2;
});

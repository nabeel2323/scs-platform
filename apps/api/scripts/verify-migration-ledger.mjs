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


async function assertStagingLedgerIdentity(client, expectedDatabase, expectedRole, sharedCredential = false) {
  const result = await client.query(`
    SELECT
      session_user::text AS session_user,
      current_user::text AS current_user,
      current_database()::text AS current_database,
      session_role.rolsuper AS session_role_superuser,
      session_role.rolbypassrls AS session_role_bypassrls,
      session_role.rolcreaterole AS session_role_createrole,
      session_role.rolcreatedb AS session_role_createdb,
      effective_role.rolsuper AS effective_role_superuser,
      effective_role.rolbypassrls AS effective_role_bypassrls,
      effective_role.rolcreaterole AS effective_role_createrole,
      effective_role.rolcreatedb AS effective_role_createdb,
      EXISTS (
        SELECT 1 FROM pg_class AS relation
        JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
        WHERE namespace.nspname = 'public'
          AND relation.relkind IN ('r', 'p')
          AND relation.relowner = effective_role.oid
      ) AS owns_public_tables,
      EXISTS (
        SELECT 1 FROM pg_namespace AS namespace
        WHERE namespace.nspname = 'public'
          AND namespace.nspowner = effective_role.oid
      ) AS owns_public_schema,
    FROM pg_roles AS session_role
    JOIN pg_roles AS effective_role ON effective_role.rolname = current_user
    LEFT JOIN pg_stat_ssl ON pg_stat_ssl.pid = pg_backend_pid()
    WHERE session_role.rolname = session_user
  `);
  const identity = result.rows[0];
  if (!identity || identity.current_database !== expectedDatabase) {
    fail('Connected database does not match SCS_STAGING_READ_ONLY_AUDIT_DATABASE.');
  }
  if (identity.session_user !== expectedRole || identity.current_user !== expectedRole) {
    fail('Connected session/effective role does not match SCS_STAGING_READ_ONLY_AUDIT_ROLE.');
  }
  const unsafe = [];
  if (identity.session_user !== identity.current_user) unsafe.push('session/effective role mismatch');
  if (!sharedCredential) {
    if (identity.session_role_superuser || identity.effective_role_superuser) unsafe.push('superuser');
    if (identity.session_role_bypassrls || identity.effective_role_bypassrls) unsafe.push('BYPASSRLS');
    if (identity.session_role_createrole || identity.effective_role_createrole) unsafe.push('CREATEROLE');
    if (identity.session_role_createdb || identity.effective_role_createdb) unsafe.push('CREATEDB');
    if (identity.owns_public_tables || identity.owns_public_schema) unsafe.push('owns public tables/schema');
  }
  // pg_stat_ssl reports PostgreSQL backend TLS. Supabase's pooler may
  // terminate client TLS, so inspect the actual node-postgres client socket.
  // The pool below supplies the staging CA with rejectUnauthorized=true.
  const tlsStream = client.connection?.stream;
  if (tlsStream?.encrypted !== true || tlsStream?.authorized !== true) {
    unsafe.push('client TLS is not encrypted and CA-verified');
  }
  if (unsafe.length) fail('Read-only staging audit role is unsafe: ' + unsafe.join(', ') + '.');
}

async function setLedgerAuditActor(client, actorId) {
  await client.query(
    `SELECT
      set_config('app.actor_id', $1, true),
      set_config('app.actor_role', '', true),
      set_config('app.active_org_id', '', true),
      set_config('app.actor_kind', 'audit', true),
      set_config('app.worker_id', '', true),
      set_config('app.auth_operation', '', true)`,
    [actorId],
  );
}

function validatePreConnectConfiguration(connectionString) {
  const environment = process.env['SCS_ENVIRONMENT']?.trim().toLowerCase();
  if (!environment) fail('SCS_ENVIRONMENT must be explicitly set to staging or test.');

  if (environment === 'staging') {
    const sharedCredential = process.env['SCS_STAGING_SHARED_DATABASE_MODE'] === 'true';
    const expectedDatabase = sharedCredential
      ? process.env['SCS_STAGING_SHARED_DATABASE']?.trim()
      : process.env['SCS_STAGING_READ_ONLY_AUDIT_DATABASE']?.trim();
    const expectedRole = sharedCredential
      ? process.env['SCS_STAGING_SHARED_DATABASE_ROLE']?.trim()
      : process.env['SCS_STAGING_READ_ONLY_AUDIT_ROLE']?.trim();
    if (sharedCredential && (expectedDatabase !== 'postgres' || expectedRole !== 'postgres')) {
      fail('Shared staging ledger verification is pinned to the confirmed postgres database and role.');
    }
    if (!expectedDatabase) fail('The exact staging audit database must be configured.');
    if (!expectedRole) fail('The exact staging audit database role must be configured.');
    const approval = sharedCredential
      ? process.env['SCS_STAGING_SHARED_DATABASE_APPROVAL']
      : process.env['SCS_STAGING_READ_ONLY_AUDIT_APPROVAL'];
    const expectedApproval = sharedCredential
      ? 'I_APPROVE_STAGING_SHARED_DATABASE:' + expectedDatabase + ':' + expectedRole
      : 'I_APPROVE_STAGING_READ_ONLY_AUDIT:' + expectedDatabase;
    if (approval !== expectedApproval) fail(sharedCredential
      ? 'SCS_STAGING_SHARED_DATABASE_APPROVAL must match the exact target database and role.'
      : 'SCS_STAGING_READ_ONLY_AUDIT_APPROVAL must match the exact target database.');
    const caFile = process.env['PGSSLROOTCERT'];
    if (!caFile || !fs.existsSync(caFile) || !fs.readFileSync(caFile, 'utf8').trim()) {
      fail('PGSSLROOTCERT must point to a non-empty verified CA certificate for staging.');
    }
    return { environment, expectedDatabase, expectedRole, sharedCredential };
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
  console.log('==============================\n');
  console.log(`Migrations directory: ${migrationsDir}\n`);

  if (!fs.existsSync(migrationsDir)) fail(`Migrations directory not found: ${migrationsDir}`);

  const migrationFiles = fs.readdirSync(migrationsDir).filter((file) => file.endsWith('.sql')).sort();
  console.log(`Found ${migrationFiles.length} migration file(s):`);

  const caFile = process.env['PGSSLROOTCERT'];
  // Match the migration runner: pg-connection-string SSL query parameters
  // can override the explicit CA-verified SSL object. Strip URL-level SSL
  // overrides so the configured CA and rejectUnauthorized=true are authoritative.
  let verifiedConnectionString = connectionString;
  if (target.environment === 'staging') {
    const parsed = new URL(connectionString);
    for (const parameter of [
      'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'sslpassword', 'sslcrl',
    ]) parsed.searchParams.delete(parameter);
    verifiedConnectionString = parsed.toString();
  }

  const pool = new Pool({
    connectionString: verifiedConnectionString,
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
      await assertStagingLedgerIdentity(client, target.expectedDatabase, target.expectedRole, target.sharedCredential);
      await setLedgerAuditActor(client, 'audit-cli:migration-ledger-verifier');
    } else {
      const identity = await client.query(
        'SELECT current_database()::text AS current_database',
      );
      if (identity.rows[0]?.current_database !== target.expectedDatabase) {
        fail('Connected test database does not match SCS_TEST_DATABASE.');
      }
      await setLedgerAuditActor(client, 'audit-cli:migration-ledger-verifier-test');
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
      console.error(`\n${missing.length} migration file(s) not recorded in _migration_log:`);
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
    console.log(`\nAll ${migrationFiles.length} migration file(s) are recorded in _migration_log.`);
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

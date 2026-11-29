import { Client } from 'pg';
import * as fs from 'node:fs';

const LOCAL_DATABASE_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  'postgres',
  'scs-postgres',
]);

export interface ResetAuthorization {
  environment: 'development' | 'test';
  expectedDatabase: string;
  expectedRole: string;
}

export function readResetAuthorization(
  connectionString: string,
  env: NodeJS.ProcessEnv = process.env,
): ResetAuthorization {
  const environment = env['SCS_ENVIRONMENT']?.trim().toLowerCase();
  if (environment !== 'development' && environment !== 'test') {
    throw new Error(
      'SCS_ENVIRONMENT must explicitly be development or test; staging and production resets are prohibited.',
    );
  }

  const expectedDatabase = env['SCS_DB_RESET_DATABASE']?.trim();
  if (!expectedDatabase) {
    throw new Error('SCS_DB_RESET_DATABASE must name the exact local database to reset.');
  }
  const expectedRole = env['SCS_DB_RESET_ROLE']?.trim();
  if (!expectedRole) {
    throw new Error('SCS_DB_RESET_ROLE must name the exact local database role.');
  }

  const confirmation = env['SCS_DB_RESET_CONFIRM'];
  if (confirmation !== 'DROP:' + environment + ':' + expectedDatabase) {
    throw new Error('SCS_DB_RESET_CONFIRM must exactly match DROP:<environment>:<database>.');
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (databaseUrl.protocol !== 'postgres:' && databaseUrl.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use the postgres or postgresql protocol.');
  }
  if (!LOCAL_DATABASE_HOSTS.has(databaseUrl.hostname.toLowerCase())) {
    throw new Error('Development/test reset is restricted to a local PostgreSQL host.');
  }

  let databaseFromUrl: string;
  try {
    databaseFromUrl = decodeURIComponent(databaseUrl.pathname.replace(/^\\//, ''));
  } catch {
    throw new Error('DATABASE_URL contains an invalid encoded database name.');
  }
  if (!databaseFromUrl || databaseFromUrl !== expectedDatabase) {
    throw new Error('DATABASE_URL database path does not match SCS_DB_RESET_DATABASE.');
  }

  return { environment, expectedDatabase, expectedRole };
}

async function main(): Promise<void> {
  const connectionString = process.env['DATABASE_URL'];
  const sslCaFile = process.env['PGSSLROOTCERT'];

  if (!connectionString) {
    throw new Error('DATABASE_URL is required');
  }
  if (!sslCaFile) {
    throw new Error('PGSSLROOTCERT is required for this direct PostgreSQL reset utility.');
  }

  const authorization = readResetAuthorization(connectionString);
  const ca = fs.readFileSync(sslCaFile, 'utf8');
  if (!ca.trim()) throw new Error('PGSSLROOTCERT must contain a non-empty CA certificate.');

  const client = new Client({
    connectionString,
    ssl: {
      ca,
      rejectUnauthorized: true,
    },
    application_name: 'scs-local-database-reset',
  });

  await client.connect();

  try {
    const identity = await client.query(`
      SELECT current_database()::text AS current_database,
             session_user::text AS session_user,
             current_user::text AS current_user,
             version() AS version
    `);
    const actualDatabase = identity.rows[0]?.current_database;
    if (actualDatabase !== authorization.expectedDatabase) {
      throw new Error(
        'Connected database does not match SCS_DB_RESET_DATABASE; refusing destructive reset.',
      );
    }
    if (
      identity.rows[0]?.session_user !== authorization.expectedRole ||
      identity.rows[0]?.current_user !== authorization.expectedRole
    ) {
      throw new Error('Connected session/effective role does not match SCS_DB_RESET_ROLE; refusing destructive reset.');
    }

    console.log('Local database reset authorization verified.');
    console.log('Environment: ' + authorization.environment);
    console.log('Database: ' + actualDatabase);
    console.log('Role: ' + authorization.expectedRole);
    console.log('WARNING: ALL PUBLIC APPLICATION TABLES WILL BE DELETED.');

    await client.query('BEGIN');

    const tables = await client.query(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);

    console.log('Found ' + tables.rows.length + ' public application table(s).');

    const partmanResult = await client.query(`
      DELETE FROM partman.part_config
      WHERE parent_table = 'public.analytics_events'
      RETURNING parent_table
    `);

    console.log(
      partmanResult.rowCount
        ? 'Removed public.analytics_events from pg_partman configuration.'
        : 'No analytics pg_partman configuration found.',
    );

    for (const row of tables.rows) {
      const table = String(row.tablename).replace(/"/g, '""');
      console.log('  Dropping public.' + row.tablename);
      await client.query('DROP TABLE IF EXISTS public."' + table + '" CASCADE');
    }

    const remaining = await client.query(`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename
    `);

    if (remaining.rows.length > 0) {
      throw new Error('Reset incomplete: ' + remaining.rows.length + ' public table(s) remain.');
    }

    await client.query('COMMIT');
    console.log('DATABASE RESET COMPLETED SUCCESSFULLY');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback failure.
    }
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error('RESET FAILED:', message);
  process.exitCode = 1;
});

import type { PoolClient } from 'pg';

export interface RuntimeDatabaseTargetPolicy {
  purpose: 'migration';
  environment: 'development' | 'test';
  expectedDatabase: string;
  expectedRole: string;
}

type RuntimeTargetClient = Pick<PoolClient, 'query'>;

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(name + ' must be explicitly configured.');
  return value;
}

function assertLoopback(connectionString: string, environment: 'development' | 'test', env: NodeJS.ProcessEnv): void {
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use the postgres or postgresql protocol.');
  }
  // node-postgres connection-string parsing honors the `host` query parameter,
  // which can override the authority hostname. Reject it rather than validating
  // one host here and connecting to another host when the pool is created.
  if (parsed.searchParams.has('host')) {
    throw new Error('DATABASE_URL host query overrides are not permitted for local runtime database access.');
  }
  const allowed = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  if (environment === 'development') {
    for (const host of (env['SCS_LOCAL_DATABASE_HOSTS'] ?? '').split(',')) {
      if (host.trim()) allowed.add(host.trim().toLowerCase());
    }
  }
  if (!allowed.has(parsed.hostname.toLowerCase())) {
    throw new Error('Development/test runtime database access is restricted to loopback hosts.');
  }
}

/**
 * The API automatically applies development/test migrations and RBAC seed data
 * during startup. This self-contained guard intentionally lives under src so
 * the compiled API image never imports an uncompiled infra/ CLI TypeScript file.
 */
export function resolveRuntimeDatabaseTarget(
  nodeEnv: string,
  connectionString: string,
  env: NodeJS.ProcessEnv = process.env,
): RuntimeDatabaseTargetPolicy | null {
  const normalizedNodeEnv = nodeEnv.trim().toLowerCase();
  if (normalizedNodeEnv !== 'development' && normalizedNodeEnv !== 'test') return null;

  const environment = env['SCS_ENVIRONMENT']?.trim().toLowerCase();
  if (environment !== normalizedNodeEnv) {
    throw new Error('SCS_ENVIRONMENT must match the effective NODE_ENV for local runtime database access.');
  }
  if (!connectionString) throw new Error('DATABASE_URL must be set before runtime database access.');

  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use the postgres or postgresql protocol.');
  }

  let expectedDatabase: string;
  let expectedRole: string;
  if (environment === 'test') {
    if (env['SCS_TEST_DATABASE_CONFIRM'] !== 'true') {
      throw new Error('SCS_TEST_DATABASE_CONFIRM=true is required for disposable test database operations.');
    }
    expectedDatabase = required(env, 'SCS_TEST_DATABASE');
    expectedRole = required(env, 'SCS_TEST_DATABASE_ROLE');
  } else {
    if (env['SCS_LOCAL_DATABASE_CONFIRM'] !== 'true') {
      throw new Error('SCS_LOCAL_DATABASE_CONFIRM=true is required for local database operations.');
    }
    expectedDatabase = required(env, 'SCS_LOCAL_DATABASE');
    expectedRole = required(env, 'SCS_LOCAL_DATABASE_ROLE');
  }

  assertLoopback(connectionString, environment, env);
  let database: string;
  try {
    database = decodeURIComponent(parsed.pathname.startsWith('/') ? parsed.pathname.slice(1) : parsed.pathname);
  } catch {
    throw new Error('DATABASE_URL contains an invalid encoded database name.');
  }
  if (!database || database !== expectedDatabase) {
    throw new Error('Runtime DATABASE_URL database path does not match the exact approved database target.');
  }

  return { purpose: 'migration', environment, expectedDatabase, expectedRole };
}

/** Verify the actual session/effective role and database before runtime writes. */
export async function assertConnectedRuntimeDatabaseTarget(
  client: RuntimeTargetClient,
  policy: RuntimeDatabaseTargetPolicy,
): Promise<void> {
  const result = await client.query(
    'SELECT current_database()::text AS current_database, session_user::text AS session_user, current_user::text AS current_user',
  );
  const identity = result.rows[0] as {
    current_database?: string;
    session_user?: string;
    current_user?: string;
  } | undefined;
  if (!identity || identity.current_database !== policy.expectedDatabase) {
    throw new Error('Connected runtime database does not match the exact approved database target.');
  }
  if (identity.session_user !== policy.expectedRole || identity.current_user !== policy.expectedRole) {
    throw new Error('Connected runtime session/effective role does not match the exact approved database role.');
  }
}

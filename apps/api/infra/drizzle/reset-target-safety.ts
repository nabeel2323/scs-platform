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

/** Fail-closed authorization for the legacy direct PostgreSQL reset entrypoint. */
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
  if (env['SCS_DB_RESET_CONFIRM'] !== 'DROP:' + environment + ':' + expectedDatabase) {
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
    databaseFromUrl = decodeURIComponent(databaseUrl.pathname.startsWith('/') ? databaseUrl.pathname.slice(1) : databaseUrl.pathname);
  } catch {
    throw new Error('DATABASE_URL contains an invalid encoded database name.');
  }
  if (!databaseFromUrl || databaseFromUrl !== expectedDatabase) {
    throw new Error('DATABASE_URL database path does not match SCS_DB_RESET_DATABASE.');
  }

  return { environment, expectedDatabase, expectedRole };
}

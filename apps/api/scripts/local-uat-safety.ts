import { execFileSync } from 'node:child_process';
import { isIP } from 'node:net';

const LOCAL_DATABASE_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  'postgres',
  'scs-postgres',
]);
const LOCAL_SERVICE_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export interface LocalUatTargets {
  databaseUrl?: string;
  apiUrl?: string;
  redisUrl?: string;
  dockerHost?: string;
}

function assertLocalUrl(value: string, label: string, allowedHosts: Set<string>): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(label + ' must be a valid URL.');
  }
  if (!allowedHosts.has(parsed.hostname)) {
    throw new Error(label + ' must target a local host; refusing remote UAT access.');
  }
}

function assertLocalDockerHost(value: string): void {
  const endpoint = value.trim();
  // Accept only path-form local sockets/pipes, not URI forms with a host.
  if (endpoint.startsWith('unix:///')) return;
  if (endpoint.startsWith('npipe:////./pipe/')) return;

  let parsed: URL;
  try {
    parsed = new URL(endpoint);
  } catch {
    throw new Error('Docker endpoint must be a recognized local daemon endpoint.');
  }
  if (parsed.protocol !== 'tcp:' || !LOCAL_SERVICE_HOSTS.has(parsed.hostname)) {
    throw new Error('Docker endpoint must target a local daemon; refusing remote Docker context.');
  }
}

/**
 * Guard for manually invoked M5/M6 test and diagnostic scripts.
 * It cannot inspect the database behind a separately running local API;
 * callers must also ensure that API process uses a local development/test DB.
 */
export function assertLocalUatExecution(scriptName: string, targets: LocalUatTargets = {}): void {
  const environment = process.env['SCS_ENVIRONMENT']?.trim().toLowerCase();
  if (environment !== 'development' && environment !== 'test') {
    throw new Error(scriptName + ': SCS_ENVIRONMENT must be development or test.');
  }
  if (process.env['SCS_UAT_CONFIRM'] !== 'true') {
    throw new Error(scriptName + ': set SCS_UAT_CONFIRM=true to confirm local UAT execution.');
  }
  if (targets.databaseUrl)
    assertLocalUrl(targets.databaseUrl, 'DATABASE_URL', LOCAL_DATABASE_HOSTS);
  if (targets.apiUrl) assertLocalUrl(targets.apiUrl, 'SCS_UAT_API_URL', LOCAL_SERVICE_HOSTS);
  if (targets.redisUrl) assertLocalUrl(targets.redisUrl, 'SCS_UAT_REDIS_URL', LOCAL_SERVICE_HOSTS);
  if (targets.dockerHost !== undefined) assertLocalDockerHost(targets.dockerHost);
  console.log('[local UAT safety] ' + scriptName + ' target checks passed (' + environment + ').');
}

/**
 * Resolve the Docker endpoint the next docker CLI invocation will use.
 * Context metadata inspection is local-only and does not connect to the daemon.
 * Docker CLI precedence: DOCKER_CONTEXT overrides DOCKER_HOST.
 */
export function getActiveDockerEndpoint(): string {
  const contextName = process.env['DOCKER_CONTEXT']?.trim();
  const contextEndpoint = execFileSync(
    'docker',
    [
      'context',
      'inspect',
      '--format',
      '{{.Endpoints.docker.Host}}',
      ...(contextName ? [contextName] : []),
    ],
    { encoding: 'utf-8' },
  ).trim();
  return contextName ? contextEndpoint : (process.env['DOCKER_HOST']?.trim() || contextEndpoint);
}


export interface LocalUatDatabaseClient {
  query(sql: string): Promise<{ rows: Array<Record<string, unknown>> }>;
  end(): Promise<void>;
}

function isPrivateDatabaseAddress(address: string): boolean {
  const normalized = address.toLowerCase().split('%')[0] ?? '';
  if (normalized === '::1' || normalized === '::' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe80:')) return true;
  const mappedIpv4 = normalized.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/)?.[1];
  const candidate = mappedIpv4 ?? normalized;
  if (isIP(candidate) !== 4) return false;
  const [first, second] = candidate.split('.').map(Number);
  return (
    first === 10 ||
    first === 127 ||
    (first === 172 && second !== undefined && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 169 && second === 254)
  );
}

/**
 * Verify the connected PostgreSQL Client before any UAT SQL. Keep this same
 * Client connected for all later statements: unlike a Pool, it cannot silently
 * open an unverified replacement session after an idle timeout or disconnect.
 * A non-loopback private Docker address must be explicitly pinned through
 * SCS_UAT_EXPECTED_DB_SERVER_ADDRESS. Public addresses are always rejected.
 */
export async function assertLocalUatDatabaseIdentity(
  client: LocalUatDatabaseClient,
  scriptName: string,
  databaseUrl: string,
): Promise<void> {
  try {
    let parsed: URL;
    try {
      parsed = new URL(databaseUrl);
    } catch {
      throw new Error(scriptName + ': DATABASE_URL must be a valid PostgreSQL URL.');
    }
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      throw new Error(scriptName + ': DATABASE_URL must use PostgreSQL.');
    }
    assertLocalUrl(databaseUrl, 'DATABASE_URL', LOCAL_DATABASE_HOSTS);

    let expectedDatabase: string;
    let expectedRole: string;
    try {
      expectedDatabase = decodeURIComponent(parsed.pathname.startsWith('/') ? parsed.pathname.slice(1) : parsed.pathname);
      expectedRole = decodeURIComponent(parsed.username);
    } catch {
      throw new Error(scriptName + ': DATABASE_URL contains invalid encoded identity values.');
    }
    if (!expectedDatabase || !expectedRole) {
      throw new Error(scriptName + ': DATABASE_URL must explicitly name the expected database and role.');
    }

    const result = await client.query(`
      SELECT
        current_database()::text AS current_database,
        session_user::text AS session_user,
        current_user::text AS current_user,
        inet_server_addr()::text AS server_address
    `);
    const identity = result.rows[0];
    if (!identity || identity['current_database'] !== expectedDatabase) {
      throw new Error(scriptName + ': connected PostgreSQL database does not match DATABASE_URL.');
    }
    if (identity['session_user'] !== expectedRole || identity['current_user'] !== expectedRole) {
      throw new Error(scriptName + ': connected PostgreSQL session/effective role does not match DATABASE_URL.');
    }
    const serverAddress = identity['server_address'];
    // PostgreSQL returns NULL for Unix-socket sessions and a string for TCP.
    // Missing or non-string values are not proof of a local transport.
    if (serverAddress !== null && typeof serverAddress !== 'string') {
      throw new Error(scriptName + ': connected PostgreSQL server address is missing or malformed.');
    }
    if (typeof serverAddress === 'string') {
      const normalizedAddress = serverAddress.toLowerCase();
      const isLoopback =
        normalizedAddress === '::1' ||
        normalizedAddress === '127.0.0.1' ||
        normalizedAddress.startsWith('127.') ||
        normalizedAddress === '::ffff:127.0.0.1';
      if (!isLoopback) {
        if (!isPrivateDatabaseAddress(serverAddress)) {
          throw new Error(scriptName + ': connected PostgreSQL server has a public address; refusing possible remote tunnel.');
        }
        const expectedServerAddress = process.env['SCS_UAT_EXPECTED_DB_SERVER_ADDRESS']?.trim().toLowerCase();
        if (!expectedServerAddress || expectedServerAddress !== normalizedAddress) {
          throw new Error(scriptName + ': non-loopback PostgreSQL server address must exactly match SCS_UAT_EXPECTED_DB_SERVER_ADDRESS.');
        }
      }
    }
  } catch (error) {
    await client.end().catch(() => undefined);
    throw error;
  }
}


/**
 * Verify the first Docker-executed psql response before a demo seed performs
 * any writes. The caller forces a Unix-domain socket inside the fixed local
 * PostgreSQL container; a TCP server address indicates a different route.
 */
export function assertLocalUatPsqlDatabaseIdentity(
  output: string,
  scriptName: string,
  expectedDatabase: string,
  expectedRole: string,
): void {
  const fields = output.trim().split('|');
  if (fields.length !== 4) {
    throw new Error(scriptName + ': PostgreSQL identity preflight returned an invalid result.');
  }
  const [database, sessionUser, currentUser, serverAddress] = fields;
  if (database !== expectedDatabase) {
    throw new Error(scriptName + ': connected PostgreSQL database does not match the fixed demo target.');
  }
  if (sessionUser !== expectedRole || currentUser !== expectedRole) {
    throw new Error(scriptName + ': connected PostgreSQL session/effective role does not match the fixed demo target.');
  }
  if (serverAddress !== 'unix-socket') {
    throw new Error(scriptName + ': demo seed must connect through the PostgreSQL Unix socket inside the local container.');
  }
}

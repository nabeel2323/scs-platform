import { execFileSync } from 'node:child_process';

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

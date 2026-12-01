import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertLocalUatDatabaseIdentity,
  assertLocalUatExecution,
  assertLocalUatPsqlDatabaseIdentity,
  type LocalUatDatabaseClient,
} from '../../../../scripts/local-uat-safety';

describe('local UAT safety guard', () => {
  beforeEach(() => {
    vi.stubEnv('SCS_ENVIRONMENT', 'development');
    vi.stubEnv('SCS_UAT_CONFIRM', 'true');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts explicitly confirmed local database, API, Redis and Docker targets', () => {
    expect(() =>
      assertLocalUatExecution('test-script', {
        databaseUrl: 'postgresql://scs:secret@localhost:5432/scs_platform',
        apiUrl: 'http://127.0.0.1:3000/v1',
        redisUrl: 'redis://localhost:6379',
        dockerHost: 'unix:///var/run/docker.sock',
      }),
    ).not.toThrow();
    expect(() =>
      assertLocalUatExecution('test-script', { dockerHost: 'npipe:////./pipe/docker_engine' }),
    ).not.toThrow();
    expect(() =>
      assertLocalUatExecution('test-script', { dockerHost: 'tcp://127.0.0.1:2375' }),
    ).not.toThrow();
  });

  it('rejects staging or production environment labels', () => {
    vi.stubEnv('SCS_ENVIRONMENT', 'staging');
    expect(() => assertLocalUatExecution('test-script')).toThrow(/development or test/);
  });

  it('requires explicit UAT confirmation', () => {
    vi.stubEnv('SCS_UAT_CONFIRM', 'false');
    expect(() => assertLocalUatExecution('test-script')).toThrow(/SCS_UAT_CONFIRM/);
  });

  it('rejects a remote database URL', () => {
    expect(() =>
      assertLocalUatExecution('test-script', {
        databaseUrl: 'postgresql://scs:secret@staging.example.com:5432/scs_platform',
      }),
    ).toThrow(/local host/);
  });

  it('rejects remote API or Redis targets', () => {
    expect(() =>
      assertLocalUatExecution('test-script', { apiUrl: 'https://staging.example.com' }),
    ).toThrow(/local host/);
    expect(() =>
      assertLocalUatExecution('test-script', { redisUrl: 'redis://redis.example.com:6379' }),
    ).toThrow(/local host/);
  });

  it('rejects remote, unsupported and malformed Docker endpoints', () => {
    for (const dockerHost of [
      'tcp://docker.example.com:2375',
      'ssh://user@remote-docker.example.com',
      'http://localhost:2375',
      'unix://remote-host/var/run/docker.sock',
      'npipe://remote-host/pipe/docker_engine',
      '',
      'not-a-docker-endpoint',
    ]) {
      expect(() => assertLocalUatExecution('test-script', { dockerHost })).toThrow(/Docker endpoint/);
    }
  });
});


function clientWithIdentity(identity: Record<string, unknown>): LocalUatDatabaseClient {
  return { query: async () => ({ rows: [identity] }), end: async () => undefined };
}

const localDatabaseUrl = 'postgresql://scs:secret@localhost:5432/scs_platform';

describe('connected local UAT PostgreSQL identity', () => {
  beforeEach(() => {
    vi.stubEnv('SCS_UAT_EXPECTED_DB_SERVER_ADDRESS', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('accepts the expected database and both roles on an explicitly pinned private Docker bridge address', async () => {
    vi.stubEnv('SCS_UAT_EXPECTED_DB_SERVER_ADDRESS', '172.18.0.2');
    await expect(assertLocalUatDatabaseIdentity(clientWithIdentity({
      current_database: 'scs_platform',
      session_user: 'scs',
      current_user: 'scs',
      server_address: '172.18.0.2',
    }), 'm6-uat', localDatabaseUrl)).resolves.toBeUndefined();
  });

  it('accepts Unix socket connections with no server IP', async () => {
    await expect(assertLocalUatDatabaseIdentity(clientWithIdentity({
      current_database: 'scs_platform',
      session_user: 'scs',
      current_user: 'scs',
      server_address: null,
    }), 'm6-uat', localDatabaseUrl)).resolves.toBeUndefined();
  });

  it('rejects a missing or malformed connected server address', async () => {
    for (const identity of [
      { current_database: 'scs_platform', session_user: 'scs', current_user: 'scs' },
      { current_database: 'scs_platform', session_user: 'scs', current_user: 'scs', server_address: 42 },
    ]) {
      await expect(assertLocalUatDatabaseIdentity(clientWithIdentity(identity), 'm6-uat', localDatabaseUrl))
        .rejects.toThrow(/server address is missing or malformed/);
    }
  });

  it('rejects a connection forwarded to a different database', async () => {
    await expect(assertLocalUatDatabaseIdentity(clientWithIdentity({
      current_database: 'staging',
      session_user: 'scs',
      current_user: 'scs',
      server_address: '10.0.0.4',
    }), 'm6-uat', localDatabaseUrl)).rejects.toThrow(/database does not match/);
  });

  it('rejects a changed login role or effective role', async () => {
    for (const identity of [
      { current_database: 'scs_platform', session_user: 'admin', current_user: 'scs', server_address: '10.0.0.4' },
      { current_database: 'scs_platform', session_user: 'scs', current_user: 'admin', server_address: '10.0.0.4' },
    ]) {
      await expect(assertLocalUatDatabaseIdentity(clientWithIdentity(identity), 'm6-uat', localDatabaseUrl))
        .rejects.toThrow(/session\/effective role/);
    }
  });

  it('rejects an unpinned private PostgreSQL server address that could be a remote tunnel', async () => {
    await expect(assertLocalUatDatabaseIdentity(clientWithIdentity({
      current_database: 'scs_platform',
      session_user: 'scs',
      current_user: 'scs',
      server_address: '10.0.0.4',
    }), 'm6-uat', localDatabaseUrl)).rejects.toThrow(/SCS_UAT_EXPECTED_DB_SERVER_ADDRESS/);
  });

  it('rejects a public PostgreSQL server address even when names match', async () => {
    await expect(assertLocalUatDatabaseIdentity(clientWithIdentity({
      current_database: 'scs_platform',
      session_user: 'scs',
      current_user: 'scs',
      server_address: '203.0.113.10',
    }), 'm6-uat', localDatabaseUrl)).rejects.toThrow(/public address/);
  });

  it('rejects a pinned address that does not match the connected server', async () => {
    vi.stubEnv('SCS_UAT_EXPECTED_DB_SERVER_ADDRESS', '10.0.0.5');
    await expect(assertLocalUatDatabaseIdentity(clientWithIdentity({
      current_database: 'scs_platform',
      session_user: 'scs',
      current_user: 'scs',
      server_address: '10.0.0.4',
    }), 'm6-uat', localDatabaseUrl)).rejects.toThrow(/SCS_UAT_EXPECTED_DB_SERVER_ADDRESS/);
  });

  it('closes the connected client when identity verification fails', async () => {
    const end = vi.fn(async () => undefined);
    const client: LocalUatDatabaseClient = {
      query: async () => ({
        rows: [{ current_database: 'staging', session_user: 'scs', current_user: 'scs', server_address: null }],
      }),
      end,
    };
    await expect(assertLocalUatDatabaseIdentity(client, 'm6-uat', localDatabaseUrl))
      .rejects.toThrow(/database does not match/);
    expect(end).toHaveBeenCalledOnce();
  });

  it('rejects malformed or incomplete PostgreSQL URLs', async () => {
    const pool = clientWithIdentity({ current_database: 'scs_platform', session_user: 'scs', current_user: 'scs' });
    await expect(assertLocalUatDatabaseIdentity(pool, 'm6-uat', 'not-a-url')).rejects.toThrow(/valid PostgreSQL URL/);
    await expect(assertLocalUatDatabaseIdentity(pool, 'm6-uat', 'postgresql://localhost/')).rejects.toThrow(/explicitly name/);
  });
});


describe('Docker-backed demo seed PostgreSQL identity', () => {
  it('accepts only the fixed database and role over the container Unix socket', () => {
    expect(() =>
      assertLocalUatPsqlDatabaseIdentity(
        'scs_platform|scs|scs|unix-socket',
        'db:demo',
        'scs_platform',
        'scs',
      ),
    ).not.toThrow();
  });

  it('rejects a different connected database', () => {
    expect(() =>
      assertLocalUatPsqlDatabaseIdentity(
        'staging|scs|scs|unix-socket',
        'db:demo',
        'scs_platform',
        'scs',
      ),
    ).toThrow(/database does not match/);
  });

  it('rejects a different login or effective role', () => {
    for (const output of [
      'scs_platform|admin|scs|unix-socket',
      'scs_platform|scs|admin|unix-socket',
    ]) {
      expect(() =>
        assertLocalUatPsqlDatabaseIdentity(output, 'db:demo', 'scs_platform', 'scs'),
      ).toThrow(/session\/effective role/);
    }
  });

  it('rejects TCP connections, including private Docker bridge addresses', () => {
    expect(() =>
      assertLocalUatPsqlDatabaseIdentity(
        'scs_platform|scs|scs|172.18.0.2',
        'db:demo',
        'scs_platform',
        'scs',
      ),
    ).toThrow(/Unix socket/);
  });

  it('rejects malformed identity output', () => {
    expect(() =>
      assertLocalUatPsqlDatabaseIdentity('scs_platform|scs', 'db:demo', 'scs_platform', 'scs'),
    ).toThrow(/invalid result/);
  });
});

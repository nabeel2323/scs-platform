import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertStagingBootstrapTarget,
  resolveStagingBootstrapTarget,
  setStagingBootstrapActorContext,
  type StagingBootstrapIdentity,
} from '../../../../scripts/staging-bootstrap-safety';

const temporaryDirectories: string[] = [];

function makeCaFile(): string {
  const directory = mkdtempSync(resolve(tmpdir(), 'scs-staging-bootstrap-'));
  temporaryDirectories.push(directory);
  const path = resolve(directory, 'ca.pem');
  writeFileSync(path, 'test CA certificate\n', 'utf8');
  return path;
}

const safeIdentity: StagingBootstrapIdentity = {
  session_user: 'scs_bootstrap',
  current_user: 'scs_bootstrap',
  current_database: 'scs_staging',
  session_role_superuser: false,
  session_role_bypassrls: false,
  session_role_createrole: false,
  session_role_createdb: false,
  effective_role_superuser: false,
  effective_role_bypassrls: false,
  effective_role_createrole: false,
  effective_role_createdb: false,
  owns_public_tables: false,
  owns_public_schema: false,
  ssl: true,
};

function clientWithIdentity(identity: StagingBootstrapIdentity | null) {
  return {
    query: vi.fn().mockResolvedValue({ rows: identity ? [identity] : [] }),
  };
}

describe('staging bootstrap target guard', () => {
  beforeEach(() => {
    vi.stubEnv('SCS_ENVIRONMENT', 'staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_CONFIRM', 'true');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_DATABASE', 'scs_staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_APPROVAL', 'I_APPROVE_STAGING_BOOTSTRAP:scs_staging');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const directory of temporaryDirectories.splice(0)) {
      rmSync(directory, { recursive: true, force: true });
    }
  });


  it('rejects a non-staging environment before any connection is possible', () => {
    vi.stubEnv('SCS_ENVIRONMENT', 'production');
    expect(() => resolveStagingBootstrapTarget(
      'postgres://user:pass@db.example/scs_staging',
      '/missing/ca.pem',
    )).toThrow(/SCS_ENVIRONMENT=staging/);
  });

  it('requires explicit confirmation and exact database approval before connecting', () => {
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_CONFIRM', 'false');
    expect(() => resolveStagingBootstrapTarget(
      'postgres://user:pass@db.example/scs_staging',
      '/missing/ca.pem',
    )).toThrow(/SCS_STAGING_BOOTSTRAP_CONFIRM/);

    vi.stubEnv('SCS_STAGING_BOOTSTRAP_CONFIRM', 'true');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_APPROVAL', 'I_APPROVE_STAGING_BOOTSTRAP:another_db');
    expect(() => resolveStagingBootstrapTarget(
      'postgres://user:pass@db.example/scs_staging',
      '/missing/ca.pem',
    )).toThrow(/APPROVAL/);
  });

  it('rejects a URL database path that differs from the approved database before connecting', () => {
    expect(() => resolveStagingBootstrapTarget(
      'postgres://user:pass@db.example/scs_production',
      '/missing/ca.pem',
    )).toThrow(/DATABASE_URL database path does not match/);
  });

  it('validates CA material and returns it for verified TLS connection options', () => {
    const caFile = makeCaFile();
    expect(resolveStagingBootstrapTarget(
      'postgres://user:pass@db.example/scs_staging',
      caFile,
    )).toEqual({
      expectedDatabase: 'scs_staging',
      ca: 'test CA certificate\\n',
    });
  });

  it('rejects missing CA material before connecting', () => {
    expect(() => resolveStagingBootstrapTarget(
      'postgres://user:pass@db.example/scs_staging',
      '/missing/ca.pem',
    )).toThrow(/PGSSLROOTCERT/);
  });

  it('sets a transaction-local bootstrap principal for staging CLI work', async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }) };
    await setStagingBootstrapActorContext(client as any, 'test-bootstrap');
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining("set_config('app.actor_kind', $2, true)"),
      ['bootstrap-cli:test-bootstrap', 'bootstrap'],
    );
  });

  it('rejects an empty bootstrap script identity', async () => {
    const client = { query: vi.fn() };
    await expect(setStagingBootstrapActorContext(client as any, '  ')).rejects.toThrow(
      /script name is required/,
    );
    expect(client.query).not.toHaveBeenCalled();
  });

  it('accepts a non-privileged, non-owning connection to the explicitly approved target over TLS', async () => {
    const client = clientWithIdentity(safeIdentity);
    await expect(assertStagingBootstrapTarget(client as any, 'test-bootstrap')).resolves.toEqual(
      safeIdentity,
    );
    expect(client.query).toHaveBeenCalledOnce();
    expect(client.query.mock.calls[0]?.[0]).toContain('pg_stat_ssl');
    expect(client.query.mock.calls[0]?.[0]).toContain('pg_roles');
  });

  it('rejects a non-staging environment before querying', async () => {
    vi.stubEnv('SCS_ENVIRONMENT', 'production');
    const client = { query: vi.fn() };
    await expect(assertStagingBootstrapTarget(client as any, 'test-bootstrap')).rejects.toThrow(
      /must explicitly be staging/,
    );
    expect(client.query).not.toHaveBeenCalled();
  });

  it('requires the second explicit approval value', async () => {
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_APPROVAL', 'wrong-target');
    const client = { query: vi.fn() };
    await expect(assertStagingBootstrapTarget(client as any, 'test-bootstrap')).rejects.toThrow(
      /APPROVAL/,
    );
    expect(client.query).not.toHaveBeenCalled();
  });

  it('rejects a connection to a database other than the approved name', async () => {
    const client = clientWithIdentity({ ...safeIdentity, current_database: 'scs_production' });
    await expect(assertStagingBootstrapTarget(client as any, 'test-bootstrap')).rejects.toThrow(
      /does not match/,
    );
  });

  it('rejects an unavailable database identity', async () => {
    await expect(
      assertStagingBootstrapTarget(clientWithIdentity(null) as any, 'test-bootstrap'),
    ).rejects.toThrow(/does not match/);
  });

  const unsafeIdentities: Array<[string, Partial<StagingBootstrapIdentity>]> = [
    ['session/effective role mismatch', { current_user: 'other_role' }],
    ['superuser', { session_role_superuser: true }],
    ['BYPASSRLS', { effective_role_bypassrls: true }],
    ['CREATEROLE', { session_role_createrole: true }],
    ['CREATEDB', { effective_role_createdb: true }],
    ['public table ownership', { owns_public_tables: true }],
    ['public schema ownership', { owns_public_schema: true }],
    ['disabled TLS', { ssl: false }],
    ['unverified TLS', { ssl: null }],
  ];

  it.each(unsafeIdentities)('rejects an unsafe connection: %s', async (_label, override) => {
    const client = clientWithIdentity({ ...safeIdentity, ...override });
    await expect(assertStagingBootstrapTarget(client as any, 'test-bootstrap')).rejects.toThrow(
      /requires a non-privileged, non-owning role over verified TLS/,
    );
  });
});

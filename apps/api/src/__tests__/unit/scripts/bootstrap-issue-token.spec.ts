import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertBootstrapTokenTarget } from '../../../scripts/bootstrap-issue-token';

const stagingIdentity = {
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

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('bootstrap token target preflight', () => {
  it('requires exact staging environment, target and approval before querying the connection', async () => {
    vi.stubEnv('SCS_ENVIRONMENT', 'staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_CONFIRM', 'true');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_DATABASE', 'scs_staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_APPROVAL', 'I_APPROVE_STAGING_BOOTSTRAP:scs_staging');

    const query = vi.fn().mockResolvedValue({ rows: [stagingIdentity] });
    await expect(assertBootstrapTokenTarget({ query } as any, 'staging')).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledOnce();
    expect(query.mock.calls[0]?.[0]).toContain('current_database');
  });

  it('fails before issuing any identity query when the exact target approval is missing', async () => {
    vi.stubEnv('SCS_ENVIRONMENT', 'staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_CONFIRM', 'true');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_DATABASE', 'scs_staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_APPROVAL', '');

    const query = vi.fn();
    await expect(assertBootstrapTokenTarget({ query } as any, 'staging'))
      .rejects.toThrow('SCS_STAGING_BOOTSTRAP_APPROVAL');
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects a connection whose actual database differs from the approved target', async () => {
    vi.stubEnv('SCS_ENVIRONMENT', 'staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_CONFIRM', 'true');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_DATABASE', 'scs_staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_APPROVAL', 'I_APPROVE_STAGING_BOOTSTRAP:scs_staging');

    const query = vi.fn().mockResolvedValue({
      rows: [{ ...stagingIdentity, current_database: 'wrong_database' }],
    });
    await expect(assertBootstrapTokenTarget({ query } as any, 'staging'))
      .rejects.toThrow('connected database does not match');
  });

  it('rejects an unsafe staging role or unverified TLS', async () => {
    vi.stubEnv('SCS_ENVIRONMENT', 'staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_CONFIRM', 'true');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_DATABASE', 'scs_staging');
    vi.stubEnv('SCS_STAGING_BOOTSTRAP_APPROVAL', 'I_APPROVE_STAGING_BOOTSTRAP:scs_staging');

    const query = vi.fn().mockResolvedValue({
      rows: [{ ...stagingIdentity, session_role_superuser: true, ssl: false }],
    });
    await expect(assertBootstrapTokenTarget({ query } as any, 'staging'))
      .rejects.toThrow(/superuser.*TLS disabled or unverified/);
  });
});


describe('bootstrap token local/test target preflight', () => {
  const databaseUrl = 'postgresql://scs:secret@localhost:5432/scs_platform';
  const localEnv = {
    SCS_ENVIRONMENT: 'development',
    SCS_LOCAL_DATABASE: 'scs_platform',
    SCS_LOCAL_DATABASE_ROLE: 'scs_local_admin',
    SCS_LOCAL_DATABASE_CONFIRM: 'true',
  };

  it('requires exact local target and connected role before token issuance', async () => {
    vi.stubEnv('SCS_ENVIRONMENT', localEnv.SCS_ENVIRONMENT);
    vi.stubEnv('SCS_LOCAL_DATABASE', localEnv.SCS_LOCAL_DATABASE);
    vi.stubEnv('SCS_LOCAL_DATABASE_ROLE', localEnv.SCS_LOCAL_DATABASE_ROLE);
    vi.stubEnv('SCS_LOCAL_DATABASE_CONFIRM', localEnv.SCS_LOCAL_DATABASE_CONFIRM);

    const query = vi.fn().mockResolvedValue({
      rows: [{
        current_database: 'scs_platform',
        session_user: 'scs_local_admin',
        current_user: 'scs_local_admin',
      }],
    });
    await expect(assertBootstrapTokenTarget({ query } as any, 'development', databaseUrl)).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledOnce();
  });

  it('rejects remote local/test URLs before opening an identity query', async () => {
    vi.stubEnv('SCS_ENVIRONMENT', localEnv.SCS_ENVIRONMENT);
    vi.stubEnv('SCS_LOCAL_DATABASE', localEnv.SCS_LOCAL_DATABASE);
    vi.stubEnv('SCS_LOCAL_DATABASE_ROLE', localEnv.SCS_LOCAL_DATABASE_ROLE);
    vi.stubEnv('SCS_LOCAL_DATABASE_CONFIRM', localEnv.SCS_LOCAL_DATABASE_CONFIRM);

    const query = vi.fn();
    await expect(
      assertBootstrapTokenTarget(
        { query } as any,
        'development',
        'postgresql://scs:secret@db.example.com:5432/scs_platform',
      ),
    ).rejects.toThrow(/loopback PostgreSQL hosts/);
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects a connected database or role that differs from the exact local target', async () => {
    vi.stubEnv('SCS_ENVIRONMENT', localEnv.SCS_ENVIRONMENT);
    vi.stubEnv('SCS_LOCAL_DATABASE', localEnv.SCS_LOCAL_DATABASE);
    vi.stubEnv('SCS_LOCAL_DATABASE_ROLE', localEnv.SCS_LOCAL_DATABASE_ROLE);
    vi.stubEnv('SCS_LOCAL_DATABASE_CONFIRM', localEnv.SCS_LOCAL_DATABASE_CONFIRM);

    const wrongDatabase = vi.fn().mockResolvedValue({
      rows: [{ current_database: 'other_db', session_user: 'scs_local_admin', current_user: 'scs_local_admin' }],
    });
    await expect(assertBootstrapTokenTarget({ query: wrongDatabase } as any, 'development', databaseUrl))
      .rejects.toThrow(/exact approved database target/);

    const wrongRole = vi.fn().mockResolvedValue({
      rows: [{ current_database: 'scs_platform', session_user: 'postgres', current_user: 'postgres' }],
    });
    await expect(assertBootstrapTokenTarget({ query: wrongRole } as any, 'development', databaseUrl))
      .rejects.toThrow(/exact approved purpose-specific role/);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertConnectedDatabaseCliTarget,
  resolveDatabaseCliTarget,
  type DatabaseCliTargetPolicy,
} from '../../../../infra/drizzle/cli-target-guard';

const safeIdentity = {
  session_user: 'scs_seed',
  current_user: 'scs_seed',
  current_database: 'scs_test',
  is_superuser: false,
  bypass_rls: false,
  can_create_role: false,
  can_create_database: false,
  ssl: null,
  owns_public_schema: false,
  owned_public_tables: [],
  anon_role_exists: true,
  authenticated_role_exists: true,
  pg_partman_installed: true,
};

afterEach(() => {
  vi.restoreAllMocks();
});

function clientWith(rows: unknown[]) {
  const query = vi.fn();
  for (const row of rows) query.mockResolvedValueOnce({ rows: [row] });
  return { query } as any;
}

describe('purpose-specific database CLI target guard', () => {
  it('requires an explicit environment before creating a connection pool', () => {
    expect(() =>
      resolveDatabaseCliTarget('migration', 'postgres://scs:pw@127.0.0.1:5432/scs_test', {}),
    ).toThrow('SCS_ENVIRONMENT');
  });

  it('restricts disposable test targets to an explicitly confirmed loopback database', () => {
    const env = {
      SCS_ENVIRONMENT: 'test',
      SCS_TEST_DATABASE_CONFIRM: 'true',
      SCS_TEST_DATABASE: 'scs_test',
      SCS_TEST_DATABASE_ROLE: 'scs_seed',
    } as NodeJS.ProcessEnv;
    expect(resolveDatabaseCliTarget('rbac-seed', 'postgres://scs:pw@localhost:5432/scs_test', env))
      .toMatchObject({ purpose: 'rbac-seed', expectedDatabase: 'scs_test', expectedRole: 'scs_seed' });
    expect(() =>
      resolveDatabaseCliTarget('rbac-seed', 'postgres://scs:pw@staging.example:5432/scs_test', env),
    ).toThrow('loopback');
  });

  it('requires the exact staging database, role, approval and CA before connecting', () => {
    const env = {
      SCS_ENVIRONMENT: 'staging',
      SCS_STAGING_MIGRATION_DATABASE: 'scs_stage',
      SCS_STAGING_MIGRATION_ROLE: 'scs_migrator',
      SCS_STAGING_MIGRATION_APPROVAL: 'I_APPROVE_STAGING_MIGRATION:wrong:scs_migrator',
      PGSSLROOTCERT: '/not-used-until-approval-is-valid.pem',
    } as NodeJS.ProcessEnv;
    expect(() =>
      resolveDatabaseCliTarget('migration', 'postgres://user:pw@db.example/scs_stage', env),
    ).toThrow('exactly name');
  });

  it('denies demo catalog profile on staging and requires explicit catalog profile', () => {
    const env = {
      SCS_ENVIRONMENT: 'staging',
      SCS_STAGING_CATALOG_SEED_DATABASE: 'scs_stage',
      SCS_STAGING_CATALOG_SEED_ROLE: 'scs_catalog',
      SCS_STAGING_CATALOG_SEED_APPROVAL: 'I_APPROVE_STAGING_CATALOG_SEED:scs_stage:scs_catalog',
      CATALOG_SEED_PROFILE: 'demo',
      PGSSLROOTCERT: '/does-not-exist.pem',
    } as NodeJS.ProcessEnv;
    expect(() =>
      resolveDatabaseCliTarget('catalog-seed', 'postgres://user:pw@db.example/scs_stage', env),
    ).toThrow('demo catalog profile is denied');
  });

  it('rejects a connected database or role that differs from the approved test target', async () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'migration',
      environment: 'test',
      expectedDatabase: 'scs_test',
      expectedRole: 'scs_seed',
    };
    const wrongDatabase = clientWith([{ ...safeIdentity, current_database: 'production' }]);
    await expect(assertConnectedDatabaseCliTarget(wrongDatabase, policy)).rejects.toThrow('exact approved database');
    const wrongRole = clientWith([{ ...safeIdentity, session_user: 'other', current_user: 'other' }]);
    await expect(assertConnectedDatabaseCliTarget(wrongRole, policy)).rejects.toThrow('exact approved purpose-specific role');
  });

  it('requires explicit elevated migration approval whenever the staging migration role is elevated', async () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'migration',
      environment: 'staging',
      expectedDatabase: 'scs_stage',
      expectedRole: 'scs_migrator',
    };
    const identity = {
      ...safeIdentity,
      current_database: 'scs_stage',
      session_user: 'scs_migrator',
      current_user: 'scs_migrator',
      ssl: true,
      pg_partman_installed: false,
      is_superuser: true,
    };
    await expect(assertConnectedDatabaseCliTarget(clientWith([identity]), policy))
      .rejects.toThrow('SCS_STAGING_MIGRATION_ELEVATED_ROLE_APPROVAL');
    await expect(assertConnectedDatabaseCliTarget(clientWith([identity]), {
      ...policy,
      elevatedMigrationApproval: 'I_APPROVE_ELEVATED_STAGING_MIGRATION:scs_stage:scs_migrator',
    })).resolves.toBeUndefined();
  });

  it('rejects a migration role missing extension prerequisites without the required capability', async () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'migration',
      environment: 'staging',
      expectedDatabase: 'scs_stage',
      expectedRole: 'scs_migrator',
    };
    const identity = {
      ...safeIdentity,
      current_database: 'scs_stage',
      session_user: 'scs_migrator',
      current_user: 'scs_migrator',
      ssl: true,
      pg_partman_installed: false,
      is_superuser: false,
      can_create_role: false,
    };
    await expect(assertConnectedDatabaseCliTarget(clientWith([identity]), policy))
      .rejects.toThrow('not a superuser');
  });

  it('requires elevated migration approval for CREATEROLE even when bootstrap prerequisites already exist', async () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'migration',
      environment: 'staging',
      expectedDatabase: 'scs_stage',
      expectedRole: 'scs_migrator',
    };
    const identity = {
      ...safeIdentity,
      current_database: 'scs_stage',
      session_user: 'scs_migrator',
      current_user: 'scs_migrator',
      ssl: true,
      can_create_role: true,
    };
    await expect(assertConnectedDatabaseCliTarget(clientWith([identity]), policy))
      .rejects.toThrow('SCS_STAGING_MIGRATION_ELEVATED_ROLE_APPROVAL');
  });

  it('enforces least-privilege RBAC seed role flags and table grants', async () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'rbac-seed',
      environment: 'staging',
      expectedDatabase: 'scs_stage',
      expectedRole: 'scs_seed',
    };
    const identity = {
      ...safeIdentity,
      current_database: 'scs_stage',
      session_user: 'scs_seed',
      current_user: 'scs_seed',
      ssl: true,
    };
    const wrongRole = clientWith([{ ...identity, bypass_rls: true }]);
    await expect(assertConnectedDatabaseCliTarget(wrongRole, policy)).rejects.toThrow('BYPASSRLS');

    const allowed = clientWith([
      identity,
      { can_select: true, can_insert: true },
      { can_select: true, can_insert: true },
      { can_select: true, can_insert: true },
    ]);
    await expect(assertConnectedDatabaseCliTarget(allowed, policy)).resolves.toBeUndefined();
    expect(allowed.query).toHaveBeenCalledTimes(4);
  });

  it('requires catalog seeder ownership to be limited to categories and its declared table grants', async () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'catalog-seed',
      environment: 'staging',
      expectedDatabase: 'scs_stage',
      expectedRole: 'scs_catalog',
      catalogProfile: 'production',
    };
    const identity = {
      ...safeIdentity,
      current_database: 'scs_stage',
      session_user: 'scs_catalog',
      current_user: 'scs_catalog',
      ssl: true,
      owned_public_tables: ['categories'],
    };
    const rows = [identity, ...Array.from({ length: 12 }, () => ({
      can_select: true, can_insert: true, can_update: true,
    }))];
    const allowed = clientWith(rows);
    await expect(assertConnectedDatabaseCliTarget(allowed, policy)).resolves.toBeUndefined();
    expect(allowed.query).toHaveBeenCalledTimes(13);
  });
});

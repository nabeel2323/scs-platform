import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertConnectedDatabaseCliTarget,
  databaseCliPoolOptions,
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
  can_create_public_schema_objects: false,
  has_public_sequence_privileges: false,
  owned_public_tables: [],
  anon_role_exists: true,
  authenticated_role_exists: true,
  pg_partman_installed: true,
};

const rbacGrantRows = ['permissions', 'roles', 'role_permissions'].map((relname) => ({
  relname,
  can_select: true,
  can_insert: true,
  can_update: false,
  can_delete: false,
  can_truncate: false,
  can_references: false,
  can_trigger: false,
  any_column_insert: true,
  any_column_update: false,
}));

const catalogTableNames = [
  'categories',
  'brands',
  'attribute_groups',
  'attribute_definitions',
  'attribute_options',
  'product_types',
  'product_type_attributes',
  'products',
  'product_variants',
  'product_attribute_values',
  'variant_attribute_values',
];

const catalogGrantRows = catalogTableNames.map((relname) => ({
  relname,
  can_select: true,
  can_insert: true,
  can_update: true,
  can_delete: false,
  can_truncate: false,
  can_references: false,
  can_trigger: false,
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function clientWith(
  resultSets: unknown[][],
  transport: { encrypted?: boolean; authorized?: boolean } = { encrypted: true, authorized: true },
) {
  const query = vi.fn();
  for (const rows of resultSets) query.mockResolvedValueOnce({ rows });
  return { query, connection: { stream: transport } } as any;
}

describe('purpose-specific database CLI target guard', () => {
  it('forces the verified staging CA instead of allowing URL SSL parameters to override it', () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'migration',
      environment: 'staging',
      expectedDatabase: 'postgres',
      expectedRole: 'postgres',
      caFile: '/etc/ssl/certs/ca-certificates.crt',
    };
    const options = databaseCliPoolOptions(
      'postgres://postgres:pw@db.example:5432/postgres?sslmode=disable&sslrootcert=%2Ftmp%2Funtrusted.pem&sslcert=%2Ftmp%2Fclient.pem&sslkey=%2Ftmp%2Fclient.key&application_name=scs-release',
      policy,
    );
    const parsed = new URL(options.connectionString);
    for (const parameter of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) {
      expect(parsed.searchParams.has(parameter)).toBe(false);
    }
    expect(parsed.searchParams.get('application_name')).toBe('scs-release');
    expect(options.ssl).toMatchObject({ rejectUnauthorized: true });
    expect(options.ssl?.ca).toContain('BEGIN CERTIFICATE');
  });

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

  it('rejects a DATABASE_URL database path that differs from the approved target before connecting', () => {
    const env = {
      SCS_ENVIRONMENT: 'test',
      SCS_TEST_DATABASE_CONFIRM: 'true',
      SCS_TEST_DATABASE: 'scs_test',
      SCS_TEST_DATABASE_ROLE: 'scs_seed',
    } as NodeJS.ProcessEnv;
    expect(() =>
      resolveDatabaseCliTarget('rbac-seed', 'postgres://scs:pw@localhost:5432/other_database', env),
    ).toThrow('database path does not match');
    expect(resolveDatabaseCliTarget(
      'rbac-seed',
      'postgres://scs:pw@localhost:5432/scs_test',
      env,
    )).toMatchObject({ expectedDatabase: 'scs_test', expectedRole: 'scs_seed' });
  });

  it('allows a named local Docker database host only when explicitly allowlisted', () => {
    const base = {
      SCS_ENVIRONMENT: 'development',
      SCS_LOCAL_DATABASE_CONFIRM: 'true',
      SCS_LOCAL_DATABASE: 'scs_platform',
      SCS_LOCAL_DATABASE_ROLE: 'scs',
    } as NodeJS.ProcessEnv;
    expect(() =>
      resolveDatabaseCliTarget('migration', 'postgres://scs:pw@postgres:5432/scs_platform', base),
    ).toThrow('loopback');
    expect(resolveDatabaseCliTarget(
      'migration',
      'postgres://scs:pw@postgres:5432/scs_platform',
      { ...base, SCS_LOCAL_DATABASE_HOSTS: 'postgres' },
    )).toMatchObject({ environment: 'development', expectedDatabase: 'scs_platform', expectedRole: 'scs' });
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

  it('supports the explicitly approved shared Supabase staging credential for migration and RBAC seed', async () => {
    const env = {
      SCS_ENVIRONMENT: 'staging',
      SCS_STAGING_SHARED_DATABASE_MODE: 'true',
      SCS_STAGING_SHARED_DATABASE: 'postgres',
      SCS_STAGING_SHARED_DATABASE_ROLE: 'postgres',
      SCS_STAGING_SHARED_DATABASE_APPROVAL: 'I_APPROVE_STAGING_SHARED_DATABASE:postgres:postgres',
      SCS_STAGING_SHARED_RBAC_SEED_APPROVAL: 'I_APPROVE_SHARED_STAGING_RBAC_SEED:postgres:postgres',
      SCS_STAGING_MIGRATION_ELEVATED_ROLE_APPROVAL:
        'I_APPROVE_ELEVATED_STAGING_MIGRATION:postgres:postgres',
      PGSSLROOTCERT: '/etc/ssl/certs/ca-certificates.crt',
    } as NodeJS.ProcessEnv;
    const url = 'postgres://postgres:pw@db.example:5432/postgres';
    const migration = resolveDatabaseCliTarget('migration', url, env);
    expect(migration).toMatchObject({
      environment: 'staging',
      expectedDatabase: 'postgres',
      expectedRole: 'postgres',
      sharedStagingCredential: true,
    });
    const seed = resolveDatabaseCliTarget('rbac-seed', url, env);
    expect(seed).toMatchObject({
      purpose: 'rbac-seed',
      expectedDatabase: 'postgres',
      expectedRole: 'postgres',
      sharedStagingCredential: true,
    });
    expect(() => resolveDatabaseCliTarget('migration', url, {
      ...env,
      SCS_STAGING_SHARED_DATABASE: 'other_database',
      SCS_STAGING_SHARED_DATABASE_ROLE: 'other_role',
      SCS_STAGING_SHARED_DATABASE_APPROVAL: 'I_APPROVE_STAGING_SHARED_DATABASE:other_database:other_role',
    })).toThrow('pinned to the confirmed postgres database and role');
    expect(() => resolveDatabaseCliTarget('catalog-seed', url, {
      ...env,
      CATALOG_SEED_PROFILE: 'production',
    })).toThrow('not permitted for catalog-seed');

    const elevatedIdentity = {
      ...safeIdentity,
      session_user: 'postgres',
      current_user: 'postgres',
      current_database: 'postgres',
      is_superuser: true,
      ssl: true,
    };
    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[elevatedIdentity]]),
      seed,
    )).resolves.toBeUndefined();
    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[elevatedIdentity]]),
      { ...seed, sharedRbacSeedApproval: undefined },
    )).rejects.toThrow('explicit elevated-seed approval');
    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[elevatedIdentity]]),
      { ...migration, elevatedMigrationApproval: undefined },
    )).rejects.toThrow('SCS_STAGING_MIGRATION_ELEVATED_ROLE_APPROVAL');
    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[{ ...elevatedIdentity, pg_partman_installed: true }]]),
      migration,
    )).resolves.toBeUndefined();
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
    delete env['CATALOG_SEED_PROFILE'];
    expect(() =>
      resolveDatabaseCliTarget('catalog-seed', 'postgres://user:pw@db.example/scs_stage', env),
    ).toThrow('CATALOG_SEED_PROFILE');
  });

  it('rejects a connected database or role that differs from the approved test target', async () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'migration',
      environment: 'test',
      expectedDatabase: 'scs_test',
      expectedRole: 'scs_seed',
    };
    const wrongDatabase = clientWith([[{ ...safeIdentity, current_database: 'production' }]]);
    await expect(assertConnectedDatabaseCliTarget(wrongDatabase, policy)).rejects.toThrow('exact approved database');
    const wrongRole = clientWith([[{ ...safeIdentity, session_user: 'other', current_user: 'other' }]]);
    await expect(assertConnectedDatabaseCliTarget(wrongRole, policy)).rejects.toThrow('exact approved purpose-specific role');
  });

  it('verifies TLS on the client socket rather than the pooled PostgreSQL backend', async () => {
    const policy: DatabaseCliTargetPolicy = {
      purpose: 'migration', environment: 'staging',
      expectedDatabase: 'scs_stage', expectedRole: 'scs_migrator',
    };
    const identity = {
      ...safeIdentity, current_database: 'scs_stage',
      session_user: 'scs_migrator', current_user: 'scs_migrator',
      // A Supabase pooler backend may report ssl=false while client TLS is active.
      ssl: false, pg_partman_installed: true,
    };
    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[identity]], { encrypted: false, authorized: false }), policy,
    )).rejects.toThrow('encrypted, CA-verified client TLS connection');
    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[identity]], { encrypted: true, authorized: false }), policy,
    )).rejects.toThrow('encrypted, CA-verified client TLS connection');
    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[identity]], { encrypted: true, authorized: true }), policy,
    )).resolves.toBeUndefined();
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
    await expect(assertConnectedDatabaseCliTarget(clientWith([[identity]]), policy))
      .rejects.toThrow('SCS_STAGING_MIGRATION_ELEVATED_ROLE_APPROVAL');
    await expect(assertConnectedDatabaseCliTarget(clientWith([[identity]]), {
      ...policy,
      elevatedMigrationApproval: 'I_APPROVE_ELEVATED_STAGING_MIGRATION:scs_stage:scs_migrator',
    })).resolves.toBeUndefined();
  });

  it('rejects a missing pg_partman prerequisite when the migration role cannot install it', async () => {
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
    };
    await expect(assertConnectedDatabaseCliTarget(clientWith([[identity]]), policy))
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
    await expect(assertConnectedDatabaseCliTarget(clientWith([[identity]]), policy))
      .rejects.toThrow('SCS_STAGING_MIGRATION_ELEVATED_ROLE_APPROVAL');
  });

  it('enforces RBAC seed role flags and rejects write grants outside its three-table allowlist', async () => {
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
    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[{ ...identity, bypass_rls: true }]]),
      policy,
    )).rejects.toThrow('BYPASSRLS');

    await expect(assertConnectedDatabaseCliTarget(
      clientWith([[{ ...identity, can_create_public_schema_objects: true }]]),
      policy,
    )).rejects.toThrow('CREATE on public schema');

    const allowed = clientWith([[identity], [ ...rbacGrantRows, {
      relname: 'orders',
      can_select: true,
      can_insert: false,
      can_update: false,
      can_delete: false,
      can_truncate: false,
      can_references: false,
      can_trigger: false,
    }]]);
    await expect(assertConnectedDatabaseCliTarget(allowed, policy)).resolves.toBeUndefined();
    expect(allowed.query).toHaveBeenCalledTimes(2);

    const columnOverGranted = clientWith([[identity], [
      ...rbacGrantRows,
      {
        relname: 'orders',
        can_select: false,
        can_insert: false,
        can_update: false,
        can_delete: false,
        can_truncate: false,
        can_references: false,
        can_trigger: false,
        any_column_insert: false,
        any_column_update: true,
      },
    ]]);
    await expect(assertConnectedDatabaseCliTarget(columnOverGranted, policy))
      .rejects.toThrow('column-level UPDATE');

    const overGranted = clientWith([[identity], [
      ...rbacGrantRows,
      {
        relname: 'orders',
        can_select: true,
        can_insert: true,
        can_update: false,
        can_delete: false,
        can_truncate: false,
        can_references: false,
        can_trigger: false,
        any_column_insert: false,
        any_column_update: false,
      },
    ]]);
    await expect(assertConnectedDatabaseCliTarget(overGranted, policy)).rejects.toThrow('outside its table allowlist');
  });

  it('enforces catalog DML grants without requiring table ownership', async () => {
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
    };
    const allowed = clientWith([[identity], [
      ...catalogGrantRows,
      {
        relname: 'orders',
        can_select: true,
        can_insert: false,
        can_update: false,
        can_delete: false,
        can_truncate: false,
        can_references: false,
        can_trigger: false,
      },
    ]]);
    await expect(assertConnectedDatabaseCliTarget(allowed, policy)).resolves.toBeUndefined();
    expect(allowed.query).toHaveBeenCalledTimes(2);

    const overGranted = clientWith([[identity], [
      ...catalogGrantRows,
      {
        relname: 'orders',
        can_select: true,
        can_insert: false,
        can_update: true,
        can_delete: false,
        can_truncate: false,
        can_references: false,
        can_trigger: false,
      },
    ]]);
    await expect(assertConnectedDatabaseCliTarget(overGranted, policy)).rejects.toThrow('outside its table allowlist');
  });
});

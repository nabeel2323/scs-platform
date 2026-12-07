import * as fs from 'node:fs';
import type { PoolClient } from 'pg';

export type DatabaseCliPurpose = 'migration' | 'rbac-seed' | 'catalog-seed';
export type DatabaseCliEnvironment = 'staging' | 'test' | 'development';

export interface DatabaseCliTargetPolicy {
  purpose: DatabaseCliPurpose;
  environment: DatabaseCliEnvironment;
  expectedDatabase: string;
  expectedRole: string;
  caFile?: string;
  catalogProfile?: 'production' | 'demo';
  elevatedMigrationApproval?: string;
  sharedStagingCredential?: boolean;
  sharedRbacSeedApproval?: string;
}

type QueryClient = Pick<PoolClient, 'query'> & {
  /** The live node-postgres transport; for TLS connections this is a Node TLSSocket. */
  connection?: { stream?: unknown };
};

const STAGING_PURPOSE_CONFIG: Record<
  DatabaseCliPurpose,
  { database: string; role: string; approval: string; token: string }
> = {
  migration: {
    database: 'SCS_STAGING_MIGRATION_DATABASE',
    role: 'SCS_STAGING_MIGRATION_ROLE',
    approval: 'SCS_STAGING_MIGRATION_APPROVAL',
    token: 'I_APPROVE_STAGING_MIGRATION',
  },
  'rbac-seed': {
    database: 'SCS_STAGING_RBAC_SEED_DATABASE',
    role: 'SCS_STAGING_RBAC_SEED_ROLE',
    approval: 'SCS_STAGING_RBAC_SEED_APPROVAL',
    token: 'I_APPROVE_STAGING_RBAC_SEED',
  },
  'catalog-seed': {
    database: 'SCS_STAGING_CATALOG_SEED_DATABASE',
    role: 'SCS_STAGING_CATALOG_SEED_ROLE',
    approval: 'SCS_STAGING_CATALOG_SEED_APPROVAL',
    token: 'I_APPROVE_STAGING_CATALOG_SEED',
  },
};

const RBAC_TABLES = ['permissions', 'roles', 'role_permissions'] as const;
const CATALOG_TABLES = [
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
] as const;
function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(name + ' must be explicitly configured.');
  return value;
}

function assertDatabaseUrlTarget(
  connectionString: string,
  expectedDatabase: string,
  purpose: string,
): void {
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use the postgres or postgresql protocol.');
  }
  let database: string;
  try {
    database = decodeURIComponent(parsed.pathname.startsWith('/') ? parsed.pathname.slice(1) : parsed.pathname);
  } catch {
    throw new Error('DATABASE_URL contains an invalid encoded database name.');
  }
  if (!database || database !== expectedDatabase) {
    throw new Error(
      purpose + ' DATABASE_URL database path does not match the exact approved database target.',
    );
  }
}

function assertLoopbackDatabaseUrl(
  connectionString: string,
  purpose: string,
  explicitlyAllowedHosts: string[] = [],
): void {
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }
  const allowedHosts = new Set([
    'localhost',
    '127.0.0.1',
    '::1',
    '[::1]',
    ...explicitlyAllowedHosts.map((host) => host.trim().toLowerCase()).filter(Boolean),
  ]);
  if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
    throw new Error(purpose + ' is restricted to loopback PostgreSQL hosts outside staging.');
  }
}

export function resolveDatabaseCliTarget(
  purpose: DatabaseCliPurpose,
  connectionString: string,
  env: NodeJS.ProcessEnv = process.env,
): DatabaseCliTargetPolicy {
  if (!connectionString) throw new Error('DATABASE_URL must be set before the database CLI can run.');
  const environment = env['SCS_ENVIRONMENT']?.trim().toLowerCase();
  if (environment !== 'staging' && environment !== 'test' && environment !== 'development') {
    throw new Error('SCS_ENVIRONMENT must explicitly be staging, test, or development.');
  }

  let expectedDatabase: string;
  let expectedRole: string;
  let caFile: string | undefined;
  let catalogProfile: 'production' | 'demo' | undefined;
  if (purpose === 'catalog-seed') {
    const profile = env['CATALOG_SEED_PROFILE']?.trim().toLowerCase();
    if (profile !== 'production' && profile !== 'demo') {
      throw new Error('CATALOG_SEED_PROFILE must be explicitly set to production or demo.');
    }
    if (environment === 'staging' && profile !== 'production') {
      throw new Error('The demo catalog profile is denied on staging targets.');
    }
    catalogProfile = profile;
  }

  let sharedStagingCredential = false;
  if (environment === 'staging' && env['SCS_STAGING_SHARED_DATABASE_MODE'] === 'true') {
    if (purpose === 'catalog-seed') {
      throw new Error('Shared staging credentials are not permitted for catalog-seed operations.');
    }
    expectedDatabase = required(env, 'SCS_STAGING_SHARED_DATABASE');
    expectedRole = required(env, 'SCS_STAGING_SHARED_DATABASE_ROLE');
    if (expectedDatabase !== 'postgres' || expectedRole !== 'postgres') {
      throw new Error('Shared staging compatibility is pinned to the confirmed postgres database and role.');
    }
    const approval = required(env, 'SCS_STAGING_SHARED_DATABASE_APPROVAL');
    if (approval !== 'I_APPROVE_STAGING_SHARED_DATABASE:' + expectedDatabase + ':' + expectedRole) {
      throw new Error('SCS_STAGING_SHARED_DATABASE_APPROVAL must exactly name the approved staging database and role.');
    }
    caFile = required(env, 'PGSSLROOTCERT');
    if (!fs.existsSync(caFile) || !fs.readFileSync(caFile, 'utf8').trim()) {
      throw new Error('PGSSLROOTCERT must point to a non-empty CA certificate for staging.');
    }
    sharedStagingCredential = true;
  } else if (environment === 'staging') {
    const config = STAGING_PURPOSE_CONFIG[purpose];
    expectedDatabase = required(env, config.database);
    expectedRole = required(env, config.role);
    const approval = required(env, config.approval);
    if (approval !== config.token + ':' + expectedDatabase + ':' + expectedRole) {
      throw new Error(config.approval + ' must exactly name the approved database and role.');
    }
    caFile = required(env, 'PGSSLROOTCERT');
    if (!fs.existsSync(caFile) || !fs.readFileSync(caFile, 'utf8').trim()) {
      throw new Error('PGSSLROOTCERT must point to a non-empty CA certificate for staging.');
    }
  } else if (environment === 'test') {
    if (env['SCS_TEST_DATABASE_CONFIRM'] !== 'true') {
      throw new Error('SCS_TEST_DATABASE_CONFIRM=true is required for disposable test database operations.');
    }
    expectedDatabase = required(env, 'SCS_TEST_DATABASE');
    expectedRole = required(env, 'SCS_TEST_DATABASE_ROLE');
    assertLoopbackDatabaseUrl(connectionString, 'Test database operations');
  } else {
    if (env['SCS_LOCAL_DATABASE_CONFIRM'] !== 'true') {
      throw new Error('SCS_LOCAL_DATABASE_CONFIRM=true is required for local database operations.');
    }
    expectedDatabase = required(env, 'SCS_LOCAL_DATABASE');
    expectedRole = required(env, 'SCS_LOCAL_DATABASE_ROLE');
    const localContainerHosts = (env['SCS_LOCAL_DATABASE_HOSTS'] ?? '')
      .split(',')
      .map((host) => host.trim())
      .filter(Boolean);
    assertLoopbackDatabaseUrl(connectionString, 'Development database operations', localContainerHosts);
  }

  assertDatabaseUrlTarget(connectionString, expectedDatabase, purpose);

  return {
    purpose,
    environment,
    expectedDatabase,
    expectedRole,
    caFile,
    catalogProfile,
    elevatedMigrationApproval: env['SCS_STAGING_MIGRATION_ELEVATED_ROLE_APPROVAL']?.trim(),
    sharedStagingCredential,
    sharedRbacSeedApproval: env['SCS_STAGING_SHARED_RBAC_SEED_APPROVAL']?.trim(),
  };
}

/**
 * pg-connection-string parses SSL query parameters from DATABASE_URL and can
 * override the explicit `ssl` object supplied to pg.Pool. Staging must
 * always use the verified CA bundle configured by the release workflow, so
 * remove URL-level SSL overrides before passing the URL to node-postgres.
 */
function stagingConnectionStringWithVerifiedTls(connectionString: string): string {
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
  }
  for (const parameter of [
    'sslmode',
    'sslrootcert',
    'sslcert',
    'sslkey',
    'sslpassword',
    'sslcrl',
  ]) {
    parsed.searchParams.delete(parameter);
  }
  return parsed.toString();
}

export function databaseCliPoolOptions(
  connectionString: string,
  policy: DatabaseCliTargetPolicy,
): {
  connectionString: string;
  connectionTimeoutMillis: number;
  max: number;
  ssl?: { ca: string; rejectUnauthorized: true };
} {
  return {
    connectionString: policy.environment === 'staging'
      ? stagingConnectionStringWithVerifiedTls(connectionString)
      : connectionString,
    connectionTimeoutMillis: 10_000,
    max: 1,
    ...(policy.environment === 'staging' && policy.caFile
      ? {
          ssl: {
            ca: fs.readFileSync(policy.caFile, 'utf8'),
            rejectUnauthorized: true as const,
          },
        }
      : {}),
  };
}

type TableGrantRow = {
  relname: string;
  can_select: boolean;
  can_insert: boolean;
  can_update: boolean;
  can_delete: boolean;
  can_truncate: boolean;
  can_references: boolean;
  can_trigger: boolean;
  any_column_insert: boolean;
  any_column_update: boolean;
};

async function assertPublicTableGrantAllowlist(
  client: QueryClient,
  purpose: string,
  allowedTables: readonly string[],
  requiredPrivileges: readonly ('SELECT' | 'INSERT' | 'UPDATE')[],
): Promise<void> {
  const result = await client.query(`
    SELECT
      relation.relname::text AS relname,
      has_table_privilege(current_user, relation.oid, 'SELECT') AS can_select,
      has_table_privilege(current_user, relation.oid, 'INSERT') AS can_insert,
      has_table_privilege(current_user, relation.oid, 'UPDATE') AS can_update,
      has_table_privilege(current_user, relation.oid, 'DELETE') AS can_delete,
      has_table_privilege(current_user, relation.oid, 'TRUNCATE') AS can_truncate,
      has_table_privilege(current_user, relation.oid, 'REFERENCES') AS can_references,
      has_table_privilege(current_user, relation.oid, 'TRIGGER') AS can_trigger,
      has_any_column_privilege(current_user, relation.oid, 'INSERT') AS any_column_insert,
      has_any_column_privilege(current_user, relation.oid, 'UPDATE') AS any_column_update
    FROM pg_class AS relation
    JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
      AND relation.relkind IN ('r', 'p')
  `);
  const rows = result.rows as TableGrantRow[];
  const allowed = new Set(allowedTables);
  const byName = new Map(rows.map((row) => [row.relname, row]));
  const privilegeKeys: Record<'SELECT' | 'INSERT' | 'UPDATE', keyof TableGrantRow> = {
    SELECT: 'can_select',
    INSERT: 'can_insert',
    UPDATE: 'can_update',
  };
  const forbiddenKeys: (keyof TableGrantRow)[] = [
    'can_delete',
    'can_truncate',
    'can_references',
    'can_trigger',
  ];

  for (const table of allowedTables) {
    const row = byName.get(table);
    if (!row) throw new Error(purpose + ' required table public.' + table + ' does not exist.');
    for (const privilege of requiredPrivileges) {
      if (!row[privilegeKeys[privilege]]) {
        throw new Error(purpose + ' role requires ' + requiredPrivileges.join(', ') + ' on public.' + table + '.');
      }
    }
    const extra = forbiddenKeys.filter((key) => row[key]);
    if (extra.length > 0) {
      throw new Error(purpose + ' role has unnecessary destructive/DDL privileges on public.' + table + '.');
    }
    for (const privilege of ['SELECT', 'INSERT', 'UPDATE'] as const) {
      if (!requiredPrivileges.includes(privilege) && row[privilegeKeys[privilege]]) {
        throw new Error(purpose + ' role has an unnecessary ' + privilege + ' grant on public.' + table + '.');
      }
    }
    if (!requiredPrivileges.includes('UPDATE') && row.any_column_update) {
      throw new Error(purpose + ' role has an unnecessary column-level UPDATE grant on public.' + table + '.');
    }
  }

  for (const row of rows) {
    if (allowed.has(row.relname)) continue;
    const extra = [
      row.can_insert && 'INSERT',
      row.can_update && 'UPDATE',
      row.can_delete && 'DELETE',
      row.can_truncate && 'TRUNCATE',
      row.can_references && 'REFERENCES',
      row.can_trigger && 'TRIGGER',
      row.any_column_insert && 'column-level INSERT',
      row.any_column_update && 'column-level UPDATE',
    ].filter(Boolean);
    if (extra.length > 0) {
      throw new Error(
        purpose + ' role has write/DDL privileges outside its table allowlist on public.' +
          row.relname + ': ' + extra.join(', ') + '.',
      );
    }
  }
}

export async function assertConnectedDatabaseCliTarget(
  client: QueryClient,
  policy: DatabaseCliTargetPolicy,
): Promise<void> {
  const result = await client.query(`
    SELECT
      session_user::text AS session_user,
      current_user::text AS current_user,
      current_database()::text AS current_database,
      database_role.rolsuper AS is_superuser,
      database_role.rolbypassrls AS bypass_rls,
      database_role.rolcreaterole AS can_create_role,
      database_role.rolcreatedb AS can_create_database,
      has_schema_privilege(current_user, 'public', 'CREATE') AS can_create_public_schema_objects,
      EXISTS (
        SELECT 1 FROM pg_class AS sequence
        JOIN pg_namespace AS namespace ON namespace.oid = sequence.relnamespace
        WHERE namespace.nspname = 'public'
          AND sequence.relkind = 'S'
          AND (
            has_sequence_privilege(current_user, sequence.oid, 'USAGE') OR
            has_sequence_privilege(current_user, sequence.oid, 'SELECT') OR
            has_sequence_privilege(current_user, sequence.oid, 'UPDATE')
          )
      ) AS has_public_sequence_privileges,
      pg_stat_ssl.ssl AS ssl,
      EXISTS (
        SELECT 1 FROM pg_namespace
        WHERE nspname = 'public' AND nspowner = database_role.oid
      ) AS owns_public_schema,
      COALESCE((
        SELECT array_agg(relation.relname::text ORDER BY relation.relname)
        FROM pg_class AS relation
        JOIN pg_namespace AS namespace ON namespace.oid = relation.relnamespace
        WHERE namespace.nspname = 'public'
          AND relation.relkind IN ('r', 'p')
          AND relation.relowner = database_role.oid
      ), ARRAY[]::text[]) AS owned_public_tables,
      EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AS anon_role_exists,
      EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') AS authenticated_role_exists,
      EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_partman') AS pg_partman_installed
    FROM pg_roles AS database_role
    LEFT JOIN pg_stat_ssl ON pg_stat_ssl.pid = pg_backend_pid()
    WHERE database_role.rolname = current_user
  `);
  const identity = result.rows[0];
  if (!identity || identity.current_database !== policy.expectedDatabase) {
    throw new Error('Connected database does not match the exact approved database target.');
  }
  if (identity.session_user !== policy.expectedRole || identity.current_user !== policy.expectedRole) {
    throw new Error('Connected session/effective role does not match the exact approved purpose-specific role.');
  }
  // pg_stat_ssl describes the PostgreSQL server-side backend connection. When
  // Supabase's pooler terminates client TLS, that backend can legitimately report
  // ssl=false even though this client has a fully verified TLS connection to the
  // pooler. Verify the actual node-postgres client transport instead: the explicit
  // CA bundle is passed to pg.Pool above and rejectUnauthorized=true makes the TLS
  // handshake fail unless the peer certificate chains to that CA.
  const tlsStream = client.connection?.stream as
    | { encrypted?: boolean; authorized?: boolean }
    | undefined;
  if (policy.environment === 'staging' &&
      (tlsStream?.encrypted !== true || tlsStream.authorized !== true)) {
    throw new Error('Staging database CLI requires an encrypted, CA-verified client TLS connection.');
  }

  if (policy.purpose === 'migration' && policy.environment === 'staging') {
    const missingPrerequisites: string[] = [];
    if (!identity.anon_role_exists) missingPrerequisites.push('anon role');
    if (!identity.authenticated_role_exists) missingPrerequisites.push('authenticated role');
    if (!identity.pg_partman_installed) missingPrerequisites.push('pg_partman extension');
    const needsRoleCreation = !identity.anon_role_exists || !identity.authenticated_role_exists;
    const needsExtensionInstall = !identity.pg_partman_installed;
    if (needsRoleCreation && !identity.can_create_role && !identity.is_superuser) {
      throw new Error('Migration prerequisites missing (' + missingPrerequisites.join(', ') + '); approved migration role lacks CREATEROLE capability.');
    }
    if (needsExtensionInstall && !identity.is_superuser) {
      throw new Error('pg_partman is not installed and the approved migration role is not a superuser; provision the extension through the managed database administration path before migration.');
    }
    if (identity.is_superuser || identity.can_create_role || identity.can_create_database || identity.bypass_rls) {
      const expected = 'I_APPROVE_ELEVATED_STAGING_MIGRATION:' + policy.expectedDatabase + ':' + policy.expectedRole;
      if (policy.elevatedMigrationApproval !== expected) {
        throw new Error('Missing SCS_STAGING_MIGRATION_ELEVATED_ROLE_APPROVAL for the exact database and elevated migration role.');
      }
    }
    return;
  }

  if (policy.environment === 'staging' && policy.purpose === 'rbac-seed') {
    if (policy.sharedStagingCredential) {
      const expectedApproval = 'I_APPROVE_SHARED_STAGING_RBAC_SEED:postgres:postgres';
      if (policy.expectedDatabase !== 'postgres' || policy.expectedRole !== 'postgres' ||
          policy.sharedRbacSeedApproval !== expectedApproval) {
        throw new Error('Shared staging RBAC seed requires the exact postgres target and explicit elevated-seed approval.');
      }
      return;
    }
    const unsafe: string[] = [];
    if (identity.is_superuser) unsafe.push('superuser');
    if (identity.bypass_rls) unsafe.push('BYPASSRLS');
    if (identity.can_create_role) unsafe.push('CREATEROLE');
    if (identity.can_create_database) unsafe.push('CREATEDB');
    if (identity.owns_public_schema) unsafe.push('owns public schema');
    if (identity.can_create_public_schema_objects) unsafe.push('CREATE on public schema');
    if (identity.has_public_sequence_privileges) unsafe.push('public sequence privileges');
    if ((identity.owned_public_tables as string[]).length > 0) unsafe.push('owns public tables');
    if (unsafe.length) throw new Error('RBAC seed role exceeds its least-privilege contract: ' + unsafe.join(', '));
    await assertPublicTableGrantAllowlist(
      client,
      'RBAC seed',
      RBAC_TABLES,
      ['SELECT', 'INSERT'],
    );
    return;
  }

  if (policy.environment === 'staging' && policy.purpose === 'catalog-seed') {
    const unsafe: string[] = [];
    if (identity.is_superuser) unsafe.push('superuser');
    if (identity.bypass_rls) unsafe.push('BYPASSRLS');
    if (identity.can_create_role) unsafe.push('CREATEROLE');
    if (identity.can_create_database) unsafe.push('CREATEDB');
    if (identity.owns_public_schema) unsafe.push('owns public schema');
    if (identity.can_create_public_schema_objects) unsafe.push('CREATE on public schema');
    if (identity.has_public_sequence_privileges) unsafe.push('public sequence privileges');
    if ((identity.owned_public_tables as string[]).length > 0) {
      unsafe.push('owns public tables');
    }
    if (unsafe.length) throw new Error('Catalog seed role exceeds its least-privilege contract: ' + unsafe.join(', '));

    await assertPublicTableGrantAllowlist(
      client,
      'Catalog seed',
      CATALOG_TABLES,
      ['SELECT', 'INSERT', 'UPDATE'],
    );
  }
}

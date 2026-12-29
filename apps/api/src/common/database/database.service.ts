import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';
import { sql } from 'drizzle-orm';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, PoolClient } from 'pg';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import * as schema from '../../drizzle/schema';
import { isProductionLikeEnv, resolveDatabaseUrl, resolveDeploymentNodeEnv } from '../../config/env-gate';
import { stripDatabaseUrlSslOptions } from './database-connection-string';
import { PERMISSIONS, ROLES } from './rbac-seed.data';
import { acquireMigrationLock, releaseMigrationLock } from './migration-lock';
import { DEV_MIGRATION_EXCLUSIONS } from './migration-config';
import { setOperatorActorContext } from './operator-actor-context';
import {
  assertConnectedRuntimeDatabaseTarget,
  resolveRuntimeDatabaseTarget,
  type RuntimeDatabaseTargetPolicy,
} from './runtime-database-target';
import {
  logRuntimeDatabaseIdentity,
  RUNTIME_DATABASE_IDENTITY_SQL,
  type RuntimeDatabaseIdentity,
} from './runtime-database-identity';

export type DatabaseActorKind = 'anonymous' | 'authentication' | 'user' | 'worker' | 'system' | 'bootstrap' | 'audit';
export type DatabaseAuthenticationOperation =
  | 'phone_otp_login'
  | 'email_otp_login'
  | 'password_login'
  | 'refresh_token'
  | 'logout';

export type DatabaseActorContext =
  | {
      actorKind: 'anonymous';
      actorId?: null;
      actorRole?: null;
      activeOrgId?: null;
      workerId?: null;
    }
  | {
      actorKind: 'authentication';
      authOperation: DatabaseAuthenticationOperation;
      actorId?: null;
      actorRole?: null;
      activeOrgId?: null;
      workerId?: null;
    }
  | {
      actorKind: 'user';
      actorId: string;
      actorRole: string;
      activeOrgId?: string | null;
      workerId?: null;
    }
  | {
      actorKind: 'worker';
      actorId?: null;
      actorRole?: null;
      activeOrgId?: string | null;
      workerId: string;
    }
  | {
      actorKind: 'system' | 'bootstrap' | 'audit';
      actorId: string;
      actorRole?: string | null;
      activeOrgId?: string | null;
      workerId?: null;
    };

type NormalizedDatabaseActorContext = {
  actorKind: DatabaseActorKind;
  actorId: string | null;
  actorRole: string | null;
  activeOrgId: string | null;
  workerId: string | null;
  authOperation: DatabaseAuthenticationOperation | null;
};


/**
 * Resolve the migrations directory. Works for both:
 * - Compiled JS: dist/common/database/ -> repo root/infra/drizzle/migrations
 * - tsx/ts-node:  src/common/database/ -> repo root/infra/drizzle/migrations
 */
function resolveMigrationsDir(): string {
  // From compiled dist/ or source src/, go up to apps/api root, then to repo infra/
  const here = __dirname; // e.g. .../apps/api/dist/common/database or .../apps/api/src/common/database
  const apiRoot = path.resolve(here, '..', '..', '..'); // apps/api
  return path.resolve(apiRoot, '..', '..', 'infra', 'drizzle', 'migrations');
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private static readonly logger = new Logger('DatabaseService');
  private pool!: Pool;
  private rootDb!: NodePgDatabase<typeof schema>;
  private actorContextStorage?: AsyncLocalStorage<{
    db: NodePgDatabase<typeof schema>;
    actor: NormalizedDatabaseActorContext;
    active: boolean;
  }>;

  private getActorContextStorage() {
    // Lazily initialize as well as using normal Nest construction. Prototype-
    // based test doubles therefore behave like an empty AsyncLocalStorage.
    return (this.actorContextStorage ??= new AsyncLocalStorage<{
      db: NodePgDatabase<typeof schema>;
      actor: NormalizedDatabaseActorContext;
      active: boolean;
    }>());
  }

  /**
   * All existing services continue to use DatabaseService.db. During an explicitly
   * scoped operation this getter resolves to the transaction-bound Drizzle handle;
   * outside that operation it resolves to the process-wide pool handle.
   *
   * The setter preserves the existing bootstrap/test injection contract.
   */
  get db(): NodePgDatabase<typeof schema> {
    const scope = this.getActorContextStorage().getStore();
    if (scope && !scope.active) {
      throw new Error('Database actor context has already completed');
    }
    const handle = scope?.db ?? this.rootDb;
    if (!handle) throw new Error('DatabaseService has not initialized its database handle');
    return handle;
  }

  set db(handle: NodePgDatabase<typeof schema>) {
    this.rootDb = handle;
  }

  get currentActorContext(): Readonly<NormalizedDatabaseActorContext> | null {
    const scope = this.getActorContextStorage().getStore();
    return scope?.active ? scope.actor : null;
  }

  /**
   * Run an explicitly selected operation on one transaction-bound connection and
   * establish transaction-local PostgreSQL context before application queries.
   *
   * This is an opt-in primitive only: it does not install a global HTTP interceptor,
   * does not automatically wrap controllers/workers, and does not enable RLS.
   * Callers must pass context derived from authenticated server-side identity or a
   * reviewed worker/system principal; never pass client-supplied tenant headers.
   *
   * Existing service calls to DatabaseService.db resolve to this transaction handle
   * for the lifetime of the async operation, including raw Drizzle execute() calls.
   * A nested call with the identical actor reuses the current transaction. Attempting
   * to switch actors inside an active transaction fails closed.
   */
  async withActorContext<T>(
    context: DatabaseActorContext,
    operation: () => Promise<T>,
  ): Promise<T> {
    const actor = this.normalizeActorContext(context);
    const active = this.getActorContextStorage().getStore();

    if (active) {
      if (!active.active) {
        throw new Error('Cannot reuse a completed database actor context');
      }
      if (!this.sameActor(active.actor, actor)) {
        throw new Error('Cannot change database actor context inside an active transaction');
      }
      return operation();
    }

    if (!this.rootDb) throw new Error('DatabaseService has not initialized its database handle');

    return this.rootDb.transaction(async (tx) => {
      // The third argument MUST be true: every setting is transaction-local and is
      // cleared by commit/rollback before this pool connection can serve another task.
      await tx.execute(sql`
        SELECT
          set_config('app.actor_id', ${actor.actorId ?? ''}, true),
          set_config('app.actor_role', ${actor.actorRole ?? ''}, true),
          set_config('app.active_org_id', ${actor.activeOrgId ?? ''}, true),
          set_config('app.actor_kind', ${actor.actorKind}, true),
          set_config('app.worker_id', ${actor.workerId ?? ''}, true),
          set_config('app.auth_operation', ${actor.authOperation ?? ''}, true)
      `);

      const scope = {
        db: tx as unknown as NodePgDatabase<typeof schema>,
        actor,
        active: true,
      };
      try {
        return await this.getActorContextStorage().run(scope, operation);
      } finally {
        // Detached async work inherits the ALS store. Mark it closed so it cannot
        // issue queries on a transaction after its callback has committed/rolled back.
        scope.active = false;
      }
    });
  }

  private normalizeActorContext(context: DatabaseActorContext): NormalizedDatabaseActorContext {
    if (!context || typeof context !== 'object') {
      throw new TypeError('A database actor context is required');
    }

    const actorId = typeof context.actorId === 'string' ? context.actorId.trim() : null;
    const actorRole = typeof context.actorRole === 'string' ? context.actorRole.trim() : null;
    const activeOrgId =
      typeof context.activeOrgId === 'string' ? context.activeOrgId.trim() : null;
    const workerId = typeof context.workerId === 'string' ? context.workerId.trim() : null;

    let authOperation: DatabaseAuthenticationOperation | null = null;
    if (context.actorKind === 'anonymous') {
      if (actorId || actorRole || activeOrgId || workerId) {
        throw new TypeError('Anonymous database context cannot carry actor or tenant identity');
      }
    } else if (context.actorKind === 'authentication') {
      const allowedOperations: DatabaseAuthenticationOperation[] = [
        'phone_otp_login', 'email_otp_login', 'password_login', 'refresh_token', 'logout',
      ];
      if (
        actorId || actorRole || activeOrgId || workerId ||
        !allowedOperations.includes(context.authOperation)
      ) {
        throw new TypeError('Authentication database context requires one approved operation and no user or tenant identity');
      }
      authOperation = context.authOperation;
    } else if (context.actorKind === 'user') {
      if (!actorId || !actorRole || workerId) {
        throw new TypeError('User database context requires actorId and actorRole only');
      }
    } else if (context.actorKind === 'worker') {
      if (!workerId || actorId || actorRole) {
        throw new TypeError('Worker database context requires workerId and no user identity');
      }
    } else if (
      context.actorKind === 'system' ||
      context.actorKind === 'bootstrap' ||
      context.actorKind === 'audit'
    ) {
      if (!actorId || workerId) {
        throw new TypeError(`${context.actorKind} database context requires actorId`);
      }
    } else {
      throw new TypeError('Unsupported database actor kind');
    }

    return {
      actorKind: context.actorKind,
      actorId,
      actorRole,
      activeOrgId,
      workerId,
      authOperation,
    };
  }

  private sameActor(
    left: NormalizedDatabaseActorContext,
    right: NormalizedDatabaseActorContext,
  ): boolean {
    return (
      left.actorKind === right.actorKind &&
      left.actorId === right.actorId &&
      left.actorRole === right.actorRole &&
      left.activeOrgId === right.activeOrgId &&
      left.workerId === right.workerId &&
      left.authOperation === right.authOperation
    );
  }

  async onModuleInit() {
    // Resolved through the production config gate (P13 Phase 4.1, finding F-4): the
    // development DSN is used only in development/test, and a deployed process that
    // has no DATABASE_URL refuses to boot instead of silently aiming at a local box.
    const nodeEnv = resolveDeploymentNodeEnv(process.env);
    const requireSecureRuntime = isProductionLikeEnv(nodeEnv);
    const connectionString = resolveDatabaseUrl({
      nodeEnv,
      url: process.env['DATABASE_URL'],
    });
    // Development/test startup automatically applies migrations and RBAC seed data.
    // Require the same exact local database/role contract as the standalone migration
    // CLI before opening a write-capable runtime or bootstrap pool.
    const localDatabaseTarget = resolveRuntimeDatabaseTarget(nodeEnv, connectionString);

    const sslCaFile = process.env['PGSSLROOTCERT'];
    // Deployed environments must use verified TLS even when a CA file is not
    // explicitly mounted; in that case Node's system trust store is used. A
    // configured CA file takes precedence and is never allowed to disable checks.
    const ssl = sslCaFile
      ? {
          ca: fs.readFileSync(sslCaFile, 'utf8'),
          rejectUnauthorized: true,
        }
      : requireSecureRuntime
        ? { rejectUnauthorized: true }
        : undefined;

    // URL-level SSL query parameters can override the explicit CA-verified SSL
    // object in node-postgres. In deployed environments, the configured CA and
    // rejectUnauthorized=true below must remain authoritative.
    const poolConnectionString = requireSecureRuntime
      ? stripDatabaseUrlSslOptions(connectionString)
      : connectionString;

    this.pool = new Pool({
      connectionString: poolConnectionString,
      max: parseInt(process.env['DATABASE_POOL_MAX'] || '20', 10),
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      ...(ssl && { ssl }),
    });

    if (localDatabaseTarget) {
      try {
        const client = await this.pool.connect();
        try {
          await assertConnectedRuntimeDatabaseTarget(client, localDatabaseTarget);
        } finally {
          client.release();
        }
      } catch (error) {
        await this.pool.end().catch(() => undefined);
        throw error;
      }
    }

    // Use the shared diagnostic query, but keep the production startup gate here:
    // diagnostics may be non-fatal in development; an unverified identity is fatal
    // in every production-like runtime.
    const identity: RuntimeDatabaseIdentity | null = await logRuntimeDatabaseIdentity(
      async () => {
        // Inspect the actual client-side TLS socket. Supabase poolers can
        // terminate TLS before the PostgreSQL backend, making pg_stat_ssl.ssl
        // false even when this API connection is CA-verified.
        const client = await this.pool.connect();
        try {
          const result = await client.query<RuntimeDatabaseIdentity>(RUNTIME_DATABASE_IDENTITY_SQL);
          const tlsStream = (
            client as unknown as {
              connection?: { stream?: { encrypted?: boolean; authorized?: boolean } };
            }
          ).connection?.stream;
          if (result.rows[0]) {
            result.rows[0].ssl =
              tlsStream?.encrypted === true && tlsStream?.authorized === true;
          }
          return result;
        } finally {
          client.release();
        }
      },
      DatabaseService.logger,
    );

    if (!identity) {
      if (requireSecureRuntime) {
        throw new Error(
          'Runtime database identity is unavailable; refusing to start in a production-like environment.',
        );
      }
    } else if (requireSecureRuntime) {
      const unsafe: string[] = [];
      if (identity.session_user !== identity.current_user) unsafe.push('session/effective role mismatch');
      if (identity.session_role_superuser || identity.effective_role_superuser) unsafe.push('superuser');
      if (identity.session_role_bypassrls || identity.effective_role_bypassrls) unsafe.push('BYPASSRLS');
      if (identity.session_role_createrole || identity.effective_role_createrole) unsafe.push('CREATEROLE');
      if (identity.session_role_createdb || identity.effective_role_createdb) unsafe.push('CREATEDB');
      if (identity.owns_public_tables || identity.owns_public_schema) unsafe.push('owns public tables/schema');
      if (identity.ssl !== true) unsafe.push('TLS disabled or unverified');

      if (unsafe.length > 0) {
        DatabaseService.logger.error(
          `Unsafe runtime database identity (${unsafe.join(', ')}); refusing to start.`,
        );
        throw new Error(
          'Unsafe runtime database role or TLS configuration; refusing to start in a production-like environment.',
        );
      }
    }

    // Auto-migrate and seed in development mode so debugging "just works".
    if (nodeEnv === 'development' || nodeEnv === 'test') {
      if (!localDatabaseTarget) {
        throw new Error('Development/test database target was not validated; refusing automatic migrations and seed.');
      }
      await this.runDevMigrationsAndSeed(connectionString, sslCaFile, localDatabaseTarget);
    }

    this.db = drizzle(this.pool, { schema });
  }

  async onModuleDestroy() {
    await this.pool?.end();
  }

  /**
   * Development-only: apply pending SQL migrations and run the RBAC seed.
   * Uses a dedicated client so it doesn't consume a pool connection during bootstrap.
   * Idempotent — safe to run on every start.
   */
  private async runDevMigrationsAndSeed(
    connectionString: string,
    sslCaFile: string | undefined,
    target: RuntimeDatabaseTargetPolicy,
  ): Promise<void> {
    const bootstrapPool = new Pool({
      connectionString,
      max: 2,
      idleTimeoutMillis: 5_000,
      connectionTimeoutMillis: 10_000,
      ...(sslCaFile && {
        ssl: {
          ca: fs.readFileSync(sslCaFile, 'utf8'),
          rejectUnauthorized: true,
        },
      }),
    });

    let client: PoolClient | undefined;
    let migrationLockAcquired = false;
    try {
      client = await bootstrapPool.connect();
      await assertConnectedRuntimeDatabaseTarget(client, target);
      await client.query('SELECT 1'); // prove connectivity
      await acquireMigrationLock(client);
      migrationLockAcquired = true;

      // ── Migrations ──────────────────────────────────────────────────────
      const migrationsDir = resolveMigrationsDir();
      if (fs.existsSync(migrationsDir)) {
        const files = fs
          .readdirSync(migrationsDir)
          .filter((f) => f.endsWith('.sql'))
          .sort();

        // Ensure migration log table exists
        await client.query(`CREATE TABLE IF NOT EXISTS _migration_log (
          name TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`);

        const excluded = files.filter((file) => DEV_MIGRATION_EXCLUSIONS.has(file));
        for (const file of excluded) {
          DatabaseService.logger.warn(
            'Skipping ' + file + ': ' + DEV_MIGRATION_EXCLUSIONS.get(file),
          );
        }
        const applicableFiles = files.filter((file) => !DEV_MIGRATION_EXCLUSIONS.has(file));
        const appliedRes = await client.query('SELECT name FROM _migration_log ORDER BY name');
        const applied = new Set(appliedRes.rows.map((r) => r.name));
        const staleExcluded = excluded.filter((file) => applied.has(file));
        if (staleExcluded.length > 0) {
          throw new Error(
            'Local migration ledger contains pg_partman-dependent files that this image skips: ' +
              staleExcluded.join(', ') +
              '. The local database may contain partial migration state; rebuild it explicitly before use.',
          );
        }
        const pending = applicableFiles.filter((f) => !applied.has(f));

        if (pending.length > 0) {
          DatabaseService.logger.log(`Applying ${pending.length} pending migration(s)...`);
          for (const file of pending) {
            const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
            try {
              await client.query('BEGIN');
              await client.query(sql);
              await client.query('INSERT INTO _migration_log (name) VALUES ($1)', [file]);
              await client.query('COMMIT');
              DatabaseService.logger.log(`  ✓ ${file}`);
            } catch (err: any) {
              await client.query('ROLLBACK');
              DatabaseService.logger.error(`  ✗ ${file}: ${err.message}`);
              throw err;
            }
          }
          DatabaseService.logger.log(`Migrations complete (${pending.length} applied).`);
        } else {
          DatabaseService.logger.log(
            'Database up-to-date — all ' + applicableFiles.length + ' eligible migration(s) applied' +
              (excluded.length > 0 ? '; ' + excluded.length + ' extension-dependent migration(s) skipped.' : '.'),
          );
        }
      } else {
        DatabaseService.logger.warn(`Migrations directory not found: ${migrationsDir}`);
      }

      // ── RBAC Seed (idempotent) ──────────────────────────────────────────
      await this.runDevSeed(client);
    } catch (err: any) {
      DatabaseService.logger.error(`Dev bootstrap failed: ${err.message}`);
      // Don't crash — let the app try to start anyway (tables may already exist).
    } finally {
      if (client) {
        if (migrationLockAcquired) {
          try {
            await releaseMigrationLock(client);
          } catch {
            DatabaseService.logger.warn('Could not explicitly release development migration lock.');
          }
        }
        try {
          await client.release();
        } catch {
          /* ignore */
        }
      }
      await bootstrapPool.end();
    }
  }

  /**
   * Idempotent RBAC seed — ensures permissions, roles, and mappings exist.
   * Uses data from rbac-seed.data.ts (compiled with the rest of src/).
   */
  private async runDevSeed(client: PoolClient): Promise<void> {
    await client.query('BEGIN');
    try {
      await setOperatorActorContext(client, 'system', 'dev-bootstrap:rbac-seed');
      // 1. Permissions
      let newPerms = 0;
      for (const key of PERMISSIONS) {
        const res = await client.query(
          `INSERT INTO permissions (id, key) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
          [randomUUID(), key],
        );
        if (res.rowCount && res.rowCount > 0) newPerms++;
      }

      // 2. Roles
      let newRoles = 0;
      for (const role of ROLES) {
        const res = await client.query(
          `INSERT INTO roles (id, key, name) VALUES ($1, $2, $3) ON CONFLICT (key) DO NOTHING`,
          [randomUUID(), role.key, role.name],
        );
        if (res.rowCount && res.rowCount > 0) newRoles++;
      }

      // 3. Resolve IDs for role-permission mappings
      const rolesRes = await client.query(`SELECT id, key FROM roles`);
      const roleById = new Map<string, string>();
      for (const row of rolesRes.rows) roleById.set(row.key, row.id);

      const permsRes = await client.query(`SELECT id, key FROM permissions`);
      const permById = new Map<string, string>();
      for (const row of permsRes.rows) permById.set(row.key, row.id);

      // 4. Role-permission mappings
      let newMappings = 0;
      for (const role of ROLES) {
        const roleId = roleById.get(role.key);
        if (!roleId) continue;
        for (const permKey of role.permissions) {
          const permId = permById.get(permKey);
          if (!permId) continue;
          const res = await client.query(
            `INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
            [roleId, permId],
          );
          if (res.rowCount && res.rowCount > 0) newMappings++;
        }
      }

      // Finance retains refund read access but must not receive mutation rights:
      // the refund service's privileged-role boundary excludes FINANCE.
      const financeRoleId = roleById.get('FINANCE');
      const refundApprovePermissionId = permById.get('admin:refunds:approve');
      let removedMappings = 0;
      if (financeRoleId && refundApprovePermissionId) {
        const revoked = await client.query(
          `DELETE FROM role_permissions WHERE role_id = $1 AND permission_id = $2`,
          [financeRoleId, refundApprovePermissionId],
        );
        removedMappings = revoked.rowCount ?? 0;
      }

      await client.query('COMMIT');

      if (newPerms > 0 || newRoles > 0 || newMappings > 0 || removedMappings > 0) {
        DatabaseService.logger.log(
          `Seed: ${newPerms} new permission(s), ${newRoles} new role(s), ${newMappings} new mapping(s), ${removedMappings} obsolete mapping(s) revoked.`,
        );
      } else {
        DatabaseService.logger.log('Seed: RBAC data up-to-date.');
      }
    } catch (err: any) {
      try {
        await client.query('ROLLBACK');
      } catch {
        /* ignore */
      }
      DatabaseService.logger.error(`Seed failed: ${err.message}`);
    }
  }
}

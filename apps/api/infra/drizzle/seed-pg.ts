/**
 * Guarded platform RBAC seed — idempotent.
 *
 * Ensures the system-level RBAC configuration (permissions, roles, and their
 * mappings) exist in the database using the canonical runtime definitions. Existing
 * rows are preserved and duplicate mappings avoided, except the legacy Finance
 * refund-approval grant is revoked because mutations are platform-admin only.
 *
 * Target safety (enforced before seed writes):
 *   SCS_ENVIRONMENT       — explicitly development, test, or staging
 *   DATABASE_URL          — required; exact database target is checked
 *   Target-specific database/role confirmation and approval variables
 *   PGSSLROOTCERT         — mandatory CA-verified TLS for staging
 *   Connected database and session/effective role are checked before writes
 *
 * Usage:
 *   pnpm --filter @scs/api db:seed
 *
 * Requires: DATABASE_URL
 */

import { Pool, PoolClient } from 'pg';
import { setOperatorActorContext } from './operator-actor-context';
import { PERMISSIONS, ROLES } from '../../src/common/database/rbac-seed.data';
import { randomUUID } from 'node:crypto';
import {
  assertConnectedDatabaseCliTarget,
  databaseCliPoolOptions,
  resolveDatabaseCliTarget,
} from './cli-target-guard';

// Permission and role definitions are shared with the runtime seeder.

// ─── Core seed logic (exported for testing) ──────────────────────────────────

export interface SeedResult {
  permissionsTotal: number;
  newPermissions: number;
  rolesTotal: number;
  newRoles: number;
  mappingsTotal: number;
  newMappings: number;
  removedMappings: number;
}

/**
 * Ensure platform RBAC seed data exists.  Runs inside a single transaction so
 * partial seeds are rolled back on failure.  Idempotent — safe to call
 * repeatedly; existing rows are never duplicated or deleted.
 */
export async function seedPlatformRbac(client: PoolClient): Promise<SeedResult> {
  await client.query('BEGIN');
  try {
    await setOperatorActorContext(client, 'system', 'seed-cli:platform-rbac');
    // 1. Permissions ───────────────────────────────────────────────────────
    let newPerms = 0;
    for (const key of PERMISSIONS) {
      const res = await client.query(
        `INSERT INTO permissions (id, key) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
        [randomUUID(), key],
      );
      if (res.rowCount && res.rowCount > 0) newPerms++;
    }

    // 2. Roles ─────────────────────────────────────────────────────────────
    let newRoles = 0;
    for (const role of ROLES) {
      const res = await client.query(
        `INSERT INTO roles (id, key, name) VALUES ($1, $2, $3) ON CONFLICT (key) DO NOTHING`,
        [randomUUID(), role.key, role.name],
      );
      if (res.rowCount && res.rowCount > 0) newRoles++;
    }

    // 3. Resolve IDs for role-permission mappings ──────────────────────────
    const rolesRes = await client.query(`SELECT id, key FROM roles`);
    const roleById = new Map<string, string>();
    for (const row of rolesRes.rows) roleById.set(row.key, row.id);

    const permsRes = await client.query(`SELECT id, key FROM permissions`);
    const permById = new Map<string, string>();
    for (const row of permsRes.rows) permById.set(row.key, row.id);

    // 4. Role-permission mappings ──────────────────────────────────────────
    let newMappings = 0;
    for (const role of ROLES) {
      const roleId = roleById.get(role.key);
      if (!roleId) throw new Error(`Role ${role.key} not found after insert`);

      for (const permKey of role.permissions) {
        const permId = permById.get(permKey);
        if (!permId) throw new Error(`Permission ${permKey} not found after insert`);

        const res = await client.query(
          `INSERT INTO role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [roleId, permId],
        );
        if (res.rowCount && res.rowCount > 0) newMappings++;
      }
    }

    // Revoke the legacy Finance refund-approval grant. Finance keeps read access;
    // approval/completion remain restricted by the service to platform staff.
    let removedMappings = 0;
    const financeRoleId = roleById.get('FINANCE');
    const refundApprovePermissionId = permById.get('admin:refunds:approve');
    if (financeRoleId && refundApprovePermissionId) {
      const revoked = await client.query(
        `DELETE FROM role_permissions WHERE role_id = $1 AND permission_id = $2`,
        [financeRoleId, refundApprovePermissionId],
      );
      removedMappings = revoked.rowCount ?? 0;
    }

    const mappingsTotal = await countExistingMappings(client);
    await client.query('COMMIT');

    return {
      permissionsTotal: PERMISSIONS.length,
      newPermissions: newPerms,
      rolesTotal: ROLES.length,
      newRoles: newRoles,
      mappingsTotal,
      newMappings,
      removedMappings,
    };
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }
}

async function countExistingMappings(client: PoolClient): Promise<number> {
  const res = await client.query(`SELECT COUNT(*)::int AS cnt FROM role_permissions`);
  return res.rows[0]?.cnt ?? 0;
}

// ─── CLI entry point ─────────────────────────────────────────────────────────

async function cli(): Promise<void> {
  const connectionString = process.env['DATABASE_URL'];
  if (!connectionString) {
    console.error('❌ DATABASE_URL is required for the platform seed.');
    console.error('   Set it to your PostgreSQL connection string before running db:seed.');
    process.exit(1);
  }

  const target = resolveDatabaseCliTarget('rbac-seed', connectionString);

  console.log('🌱 Platform database seed starting...\n');

  const pool = new Pool(databaseCliPoolOptions(connectionString, target));

  const client = await pool.connect();
  try {
    await assertConnectedDatabaseCliTarget(client, target);
    await client.query('SELECT 1');
    console.log('✓ Database connection established\n');

    const result = await seedPlatformRbac(client);

    if (result.newPermissions > 0) {
      console.log(`✓ Permissions ensured: ${result.permissionsTotal} (${result.newPermissions} new)`);
    } else {
      console.log(`✓ Existing permissions preserved (${result.permissionsTotal})`);
    }

    if (result.newRoles > 0) {
      console.log(`✓ Roles ensured: ${result.rolesTotal} (${result.newRoles} new)`);
    } else {
      console.log(`✓ Existing roles preserved (${result.rolesTotal})`);
    }

    if (result.removedMappings > 0) {
      console.log(`✓ Revoked ${result.removedMappings} obsolete role-permission mapping(s)`);
    }

    if (result.newMappings > 0) {
      console.log(`✓ Role permissions ensured (${result.newMappings} new mappings)`);
    } else {
      console.log(`✓ Existing role permissions preserved`);
    }

    console.log('\n🌱 Platform database seed complete.\n');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`\n❌ Platform seed FAILED: ${message}\n`);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

// Only run CLI when executed directly (not imported for testing).
const isDirectRun =
  typeof require !== 'undefined'
    ? require.main === module
    : process.argv[1]?.endsWith('seed-pg.ts') || process.argv[1]?.endsWith('seed-pg');

if (isDirectRun) {
  cli().catch((err) => {
    console.error('Fatal error:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}

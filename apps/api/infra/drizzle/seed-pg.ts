/**
 * Guarded platform RBAC seed — idempotent.
 *
 * Ensures the system-level RBAC configuration (permissions, roles, and their
 * mappings) exist in the database. Existing rows are preserved and duplicate
 * mappings are avoided, except the legacy Finance refund-approval grant is revoked
 * because refund mutations are restricted to platform administrators.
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
import { randomUUID } from 'node:crypto';
import {
  assertConnectedDatabaseCliTarget,
  databaseCliPoolOptions,
  resolveDatabaseCliTarget,
} from './cli-target-guard';

// ─── Platform permissions ────────────────────────────────────────────────────
// The canonical list.  Controller @RequirePermission() decorators must match
// these keys exactly; mismatches cause 403 even for SUPER_ADMIN.

const PERMISSIONS: string[] = [
  // Identity
  'identity:users:read',
  'identity:users:write',
  'identity:users:delete',
  'identity:roles:read',
  'identity:roles:write',
  // Merchant
  'merchant:stores:read',
  'merchant:stores:write',
  'merchant:stores:verify',
  'merchant:stores:reject',
  'merchant:verification:review',
  'merchant:products:write',
  'merchant:orders:write',
  'merchant:promotions:write',
  // Inventory & Pricing (RBAC audit GAP-1, GAP-2)
  'merchant:inventory:read',
  'merchant:inventory:write',
  'merchant:pricing:read',
  'merchant:pricing:write',
  // Catalog
  'catalog:products:read',
  'catalog:products:write',
  'catalog:products:delete',
  'catalog:categories:read',
  'catalog:categories:write',
  'catalog:brands:manage',
  // Catalog governance — attributes & product types (Phase 2)
  'catalog:attributes:manage',
  'catalog:product-types:manage',
  // Catalog governance — merchant offers (Phase 4)
  'catalog:offers:write',
  'catalog:offers:govern',
  // Catalog governance — merchant catalog requests (P1 remediation)
  'catalog:requests:manage',
  // Catalog import center (admin Excel imports)
  'catalog:imports:manage',
  // Orders
  'orders:read',
  'orders:write',
  'orders:cancel',
  'orders:refund',
  // Payments
  'payments:read',
  'payments:refund',
  // Analytics
  'analytics:read',
  'analytics:track',
  // Audit
  'audit:read',
  // Support
  'support:tickets:read',
  'support:tickets:write',
  'support:tickets:escalate',
  'support:disputes:resolve',
  'support:disputes:write',
  // Identity — org management (RBAC audit GAP-8)
  'identity:organizations:create',
  'identity:organizations:write',
  // Ads
  'ads:campaigns:read',
  'ads:campaigns:write',
  'ads:campaigns:approve',
  // Admin (platform operations)
  'admin:orders:read',
  'admin:merchants:read',
  'admin:kpis:read',
  'admin:audit:read',
  'admin:users:read',
  'admin:users:write',
  // Fulfillment / Shipments (M7.1)
  'fulfillment:shipments:read',
  'fulfillment:shipments:assign',
  'fulfillment:shipments:pickup',
  'fulfillment:shipments:deliver',
  'fulfillment:shipments:write',
  // M7.3-C: inventory return-to-stock (RTS physical return) — distinct write
  // permission; must NOT be inferred from fulfillment:shipments:read/write.
  'fulfillment:shipments:return',
  // Shipping & Delivery (M7.2)
  'merchant:shipping:read',
  'merchant:shipping:write',
  'fulfillment:labels:read',
  'fulfillment:labels:write',
  'fulfillment:proof:read',
  'fulfillment:proof:write',
  'fulfillment:drivers:read',
  'fulfillment:drivers:write',
  // Carrier integration (M7.2.3-A)
  'admin:carrier:read',
  'admin:carrier:write',
  // Carrier recovery (M7.2.3-C)
  'admin:shipping:recovery',
  // P12: Payment domain permissions
  'admin:payments:verify',
  'admin:payments:read',
  'admin:refunds:read',
  'admin:refunds:approve',
  'admin:settlements:write',
  'admin:settlements:read',
  // P13: Return oversight permissions
  'admin:returns:read',
  'admin:returns:write',
  // P13 Phase 3: Financial correctness permissions
  'admin:commission:read',
  'admin:commission:write',
  'admin:adjustments:approve',
  'admin:adjustments:read',
  'admin:adjustments:write',
  'admin:reconciliation:read',
  'admin:reconciliation:write',
  'finance:approvals:read',
  'finance:approvals:write',
  'merchant:orders:read',
];

// ─── Platform roles ──────────────────────────────────────────────────────────

interface RoleDef {
  key: string;
  name: string;
  permissions: string[];
}

const ROLES: RoleDef[] = [
  {
    key: 'SUPER_ADMIN',
    name: 'Super Admin',
    permissions: PERMISSIONS, // all permissions
  },
  {
    key: 'ADMIN',
    name: 'Platform Admin',
    permissions: [
      'identity:users:read',
      'identity:roles:read',
      'merchant:stores:read',
      'merchant:stores:write',
      'merchant:stores:verify',
      'merchant:stores:reject',
      'merchant:verification:review',
      'catalog:products:read',
      'orders:read',
      'orders:cancel',
      'orders:refund',
      'payments:read',
      'payments:refund',
      'analytics:read',
      'analytics:track',
      'audit:read',
      'support:tickets:read',
      'support:tickets:write',
      'support:tickets:escalate',
      'support:disputes:resolve',
      'support:disputes:write',
      // RBAC audit: inventory + pricing oversight
      'merchant:inventory:read',
      'merchant:inventory:write',
      'merchant:pricing:read',
      'merchant:pricing:write',
      'identity:organizations:create',
      'identity:organizations:write',
      // Catalog governance (attributes & product types)
      'catalog:attributes:manage',
      'catalog:product-types:manage',
      // Catalog governance (merchant offers)
      'catalog:offers:write',
      'catalog:offers:govern',
      // Catalog governance (merchant requests)
      'catalog:requests:manage',
      // Catalog import center
      'catalog:imports:manage',
      // Admin platform operations
      'admin:orders:read',
      'admin:merchants:read',
      'admin:kpis:read',
      'admin:audit:read',
      'admin:users:read',
      'admin:users:write',
      // M7.2 shipping oversight (read-only)
      'merchant:shipping:read',
      'fulfillment:labels:read',
      'fulfillment:proof:read',
      'fulfillment:drivers:read',
      // M7.2.3-A carrier admin read access
      'admin:carrier:read',
      'fulfillment:shipments:write',
      // M7.3-B.6: Ship-Ops console needs to enumerate/read shipments
      // (list + detail read model), not just mutate them.
      'fulfillment:shipments:read',
      // M7.3-C: record RTS physical return-to-stock (any store, admin scope).
      'fulfillment:shipments:return',
      // M7.2.3-C carrier recovery
      'admin:shipping:recovery',
      // P12: Payment verification, refund approval, settlement oversight
      'admin:payments:verify',
      'admin:payments:read',
      'admin:refunds:read',
      'admin:refunds:approve',
      'admin:settlements:write',
      'admin:settlements:read',
      // P13: Return oversight
      'admin:returns:read',
      'admin:returns:write',
      // P13 Phase 3: Financial correctness
      'admin:commission:read',
      'admin:commission:write',
      'admin:adjustments:approve',
      'admin:adjustments:read',
      'admin:adjustments:write',
      'admin:reconciliation:read',
      'admin:reconciliation:write',
    ],
  },
  {
    key: 'MODERATOR',
    name: 'Moderator',
    permissions: [
      'catalog:products:read',
      'catalog:products:write',
      'catalog:products:delete',
      'catalog:categories:read',
      'catalog:categories:write',
      // Moderators curate the platform catalog taxonomy (attributes & types).
      'catalog:attributes:manage',
      'catalog:product-types:manage',
      // Moderators curate merchant offers on canonical products.
      'catalog:offers:write',
      'catalog:offers:govern',
      // Moderators manage merchant catalog requests.
      'catalog:requests:manage',
      // Moderators curate the platform catalog, so they retain product writes
      // now that product endpoints require merchant:products:write (API-B6).
      'merchant:products:write',
      // GAP-4: allow moderators to view the Admin Products/Merchants pages
      // (both gated on admin:merchants:read).
      'admin:merchants:read',
      'support:tickets:read',
      'support:tickets:write',
      'support:tickets:escalate',
      'orders:read',
      'merchant:verification:review',
      // RBAC audit: moderator read-oversight for inventory/pricing + disputes
      'merchant:inventory:read',
      'merchant:pricing:read',
      'support:disputes:write',
      'analytics:track',
      // M7.3-C: platform staff may record RTS physical returns across stores.
      'fulfillment:shipments:read',
      'fulfillment:shipments:return',
    ],
  },
  {
    key: 'FINANCE',
    name: 'Finance Approver',
    permissions: [
      // P13 Phase 3: Finance-specific approval permissions
      'finance:approvals:read',
      'finance:approvals:write',
      'admin:adjustments:approve',
      'admin:adjustments:read',
      'admin:commission:read',
      'admin:settlements:read',
      'admin:refunds:read',
      'admin:reconciliation:read',
      'admin:reconciliation:write',
      'admin:payments:read',
      'admin:audit:read',
      'orders:read',
      'payments:read',
    ],
  },
  {
    key: 'MERCHANT_OWNER',
    name: 'Merchant Owner',
    permissions: [
      'catalog:products:read',
      'catalog:products:write',
      'catalog:products:delete',
      'catalog:categories:read',
      'catalog:categories:write',
      'orders:read',
      'orders:write',
      'merchant:stores:read',
      'merchant:stores:write',
      // Merchant-scoped write permissions (API-B6).
      'merchant:products:write',
      'merchant:orders:write',
      'merchant:promotions:write',
      // Catalog requests — merchants submit new categories/brands/attributes.
      'catalog:offers:write',
      // RBAC audit: inventory + pricing management
      'merchant:inventory:read',
      'merchant:inventory:write',
      'merchant:pricing:read',
      'merchant:pricing:write',
      'identity:organizations:create',
      'identity:organizations:write',
      // M7.1 fulfillment — merchant can assign drivers
      'fulfillment:shipments:read',
      'fulfillment:shipments:assign',
      // M7.2 shipping management
      'merchant:shipping:read',
      'merchant:shipping:write',
      'fulfillment:labels:read',
      'fulfillment:labels:write',
      'fulfillment:proof:read',
      'fulfillment:proof:write',
      'fulfillment:drivers:read',
      'fulfillment:drivers:write',
      // M7.2.3-A carrier shipment operations
      'fulfillment:shipments:write',
      // M7.3-C: record RTS physical return-to-stock (own store only).
      'fulfillment:shipments:return',
      'admin:carrier:read',
      'analytics:track',
      // P12: Merchant settlement & payment read access
      'merchant:orders:read',
      'admin:settlements:read',
    ],
  },
  {
    key: 'MERCHANT_STAFF',
    name: 'Merchant Staff',
    permissions: [
      'catalog:products:read',
      'catalog:products:write',
      'catalog:categories:read',
      'catalog:categories:write',
      'orders:read',
      'orders:write',
      // Staff manage day-to-day catalog, orders and promotions, but not store
      // settings/creation (merchant:stores:write is owner-only).
      'merchant:products:write',
      'merchant:orders:write',
      'merchant:promotions:write',
      // Catalog requests — staff submit new categories/brands/attributes.
      'catalog:offers:write',
      // RBAC audit: inventory + pricing management
      'merchant:inventory:read',
      'merchant:inventory:write',
      'merchant:pricing:read',
      'merchant:pricing:write',
      // M7.1 fulfillment — staff can assign drivers
      'fulfillment:shipments:read',
      'fulfillment:shipments:assign',
      // M7.2 shipping operations
      'merchant:shipping:read',
      'merchant:shipping:write',
      'fulfillment:labels:read',
      'fulfillment:labels:write',
      'fulfillment:proof:read',
      'fulfillment:proof:write',
      'analytics:track',
      // M7.2.3-A carrier shipment operations
      'fulfillment:shipments:write',
      // M7.3-C: record RTS physical return-to-stock (own store only).
      'fulfillment:shipments:return',
      'admin:carrier:read',
      // P12: Merchant staff settlement read access
      'merchant:orders:read',
      'admin:settlements:read',
    ],
  },
  {
    key: 'BUYER',
    name: 'Buyer',
    permissions: [
      'identity:organizations:create',
      'catalog:products:read',
      'orders:read',
      'orders:write',
      'orders:cancel',
      'merchant:stores:read',
      'analytics:track',
    ],
  },
  {
    key: 'DRIVER',
    name: 'Driver',
    permissions: [
      'orders:read',
      'fulfillment:shipments:read',
      'fulfillment:shipments:pickup',
      'fulfillment:shipments:deliver',
      // M7.2 delivery proof
      'fulfillment:proof:read',
      'fulfillment:proof:write',
    ],
  },
];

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

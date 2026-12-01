import { Pool, type PoolClient } from 'pg';
import {
  assertStagingReadOnlyAuditTarget,
  resolveStagingReadOnlyAuditTarget,
  setStagingReadOnlyAuditActorContext,
} from './scripts/staging-read-only-audit-safety';

const AUDIT_NAME = 'check-merchant-rbac';

async function main(): Promise<void> {
  const connectionString = process.env['DATABASE_URL'];
  const caFile = process.env['PGSSLROOTCERT'];

  if (!connectionString) {
    throw new Error('DATABASE_URL is required; the value is never printed.');
  }
  if (!caFile) {
    throw new Error('PGSSLROOTCERT is required; verified TLS is mandatory.');
  }

  const target = resolveStagingReadOnlyAuditTarget(connectionString, caFile);

  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 10_000,
    application_name: AUDIT_NAME,
    ssl: {
      ca: target.ca,
      rejectUnauthorized: true,
    },
  });
  let client: PoolClient | undefined;
  let transactionStarted = false;

  try {
    client = await pool.connect();
    await assertStagingReadOnlyAuditTarget(client, AUDIT_NAME);
    await client.query('BEGIN READ ONLY');
    transactionStarted = true;
    await setStagingReadOnlyAuditActorContext(client, AUDIT_NAME);

    const roles = await client.query(`
      SELECT
        r.id,
        r.key,
        r.name,
        COUNT(rp.permission_id)::int AS permission_count
      FROM roles r
      LEFT JOIN role_permissions rp ON rp.role_id = r.id
      WHERE r.key IN ('MERCHANT_OWNER', 'MERCHANT_STAFF')
      GROUP BY r.id, r.key, r.name
      ORDER BY r.key;
    `);

    console.table(roles.rows);

    const permissions = await client.query(`
      SELECT
        p.id,
        p.key
      FROM permissions p
      WHERE p.key = 'merchant:products:write';
    `);

    console.table(permissions.rows);
    await client.query('COMMIT');
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted && client) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original diagnostic failure.
      }
    }
    throw error;
  } finally {
    client?.release();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown merchant RBAC audit failure';
  console.error(`Merchant RBAC read-only audit failed: ${message}`);
  process.exitCode = 1;
});

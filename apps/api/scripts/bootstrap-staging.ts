import { spawnSync } from 'node:child_process';

const BOOTSTRAP_SCRIPTS = [
  'bootstrap-staging-platform.ts',
  'bootstrap-staging-merchant.ts',
  'bootstrap-staging-store.ts',
  'bootstrap-staging-staff.ts',
];

function runTsx(script: string, env: NodeJS.ProcessEnv): void {
  const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
  const result = spawnSync(command, ['exec', 'tsx', script], {
    cwd: process.cwd(),
    env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(script + ' failed with exit status ' + String(result.status));
  }
}

/**
 * Run the one-time staging bootstrap with separate database principals:
 * - bootstrap URL for target preflight and the initial platform/merchant/store/staff rows
 * - dedicated RBAC seed URL for the narrow permissions/roles/mappings write
 *
 * This script only orchestrates the existing guarded CLIs; it does not open a
 * database connection itself.
 */
function main(): void {
  const bootstrapDatabaseUrl = process.env['DATABASE_URL'];
  const rbacSeedDatabaseUrl = process.env['STAGING_RBAC_SEED_DATABASE_URL'];
  if (!bootstrapDatabaseUrl) throw new Error('DATABASE_URL is required for staging bootstrap operations.');
  if (!rbacSeedDatabaseUrl) {
    throw new Error('STAGING_RBAC_SEED_DATABASE_URL is required for the dedicated RBAC seed principal.');
  }
  if (bootstrapDatabaseUrl === rbacSeedDatabaseUrl) {
    throw new Error('Staging bootstrap and RBAC seed must use separate database credentials.');
  }
  if (!process.env['PGSSLROOTCERT']) throw new Error('PGSSLROOTCERT is required for staging bootstrap operations.');

  const bootstrapEnv = { ...process.env, DATABASE_URL: bootstrapDatabaseUrl };
  const seedEnv = { ...process.env, DATABASE_URL: rbacSeedDatabaseUrl };

  runTsx('scripts/verify-staging-bootstrap-target.ts', bootstrapEnv);
  runTsx('infra/drizzle/seed-pg.ts', seedEnv);
  for (const script of BOOTSTRAP_SCRIPTS) runTsx(script, bootstrapEnv);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error('Staging bootstrap sequence failed: ' + message);
  process.exitCode = 1;
}

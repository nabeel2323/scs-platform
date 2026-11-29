/**
 * Retired legacy seed entrypoint.
 *
 * This historical script used `docker exec psql` directly and bypassed the
 * current seed runner's explicit database identity and transaction controls.
 * The supported RBAC seed command is:
 *
 *   pnpm --filter @scs/api db:seed
 *
 * That command runs infra/drizzle/seed-pg.ts. Keep this file as a fail-closed
 * compatibility stub so stale invocations cannot silently seed an arbitrary
 * Docker context or database.
 */
function main(): never {
  throw new Error(
    'This legacy seed entrypoint is disabled. Use "pnpm --filter @scs/api db:seed" instead.',
  );
}

main();

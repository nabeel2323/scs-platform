/**
 * Retired legacy migration verification harness.
 *
 * This root-level duplicate connected directly to localhost:15432 and dropped
 * the mig_fresh and mig_existing databases without an explicit environment or
 * disposable-target confirmation. The guarded replacement is
 * apps/api/b1-migration-test.js, which requires SCS_ENVIRONMENT=development|test
 * and SCS_UAT_CONFIRM=true.
 *
 * This compatibility stub intentionally performs no database or Docker work.
 */
throw new Error(
  'This unguarded legacy harness is disabled. Use the guarded apps/api/b1-migration-test.js only for disposable local UAT.',
);

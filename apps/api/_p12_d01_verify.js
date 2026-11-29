/**
 * Retired one-off P12 live IDOR verification harness.
 *
 * This historical script wrote test rows through a hard-coded localhost
 * PostgreSQL endpoint and called a running API with a hard-coded development
 * JWT secret. The maintained regression is:
 *
 *   pnpm --filter @scs/api test:integration -- p12-independent-runtime-verification
 *
 * This compatibility stub intentionally performs no HTTP or database work.
 */
throw new Error(
  'Retired unsafe P12 harness. Run the maintained p12-independent-runtime-verification integration test instead.',
);

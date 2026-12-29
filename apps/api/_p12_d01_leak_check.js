/**
 * Retired one-off P12 IDOR leakage probe.
 *
 * This historical script inserted and deleted rows through a hard-coded
 * localhost PostgreSQL endpoint without an explicit disposable-target guard.
 * The maintained regression is:
 *
 *   pnpm --filter @scs/api test:integration -- p12-defect-01-idor-remediation
 *
 * This compatibility stub intentionally performs no HTTP or database work.
 */
throw new Error(
  'Retired unsafe P12 probe. Run the maintained p12-defect-01-idor-remediation integration test instead.',
);

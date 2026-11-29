/**
 * Retired P12 release-closure HTTP/IDOR script.
 *
 * This historical script hard-coded local PostgreSQL credentials and wrote
 * test organizations, users, orders, payments, events and refunds before
 * calling a local API. It is intentionally disabled: it bypasses the
 * repository's current disposable-database and local-target safeguards.
 *
 * Use the maintained Vitest unit/integration suites and guarded UAT harnesses.
 */
function main() {
  throw new Error(
    'This legacy P12 database probe is disabled. Use the maintained test:unit/test:integration suites or a guarded UAT harness.',
  );
}

main();

# Staging release checkpoint after PR merges — 2 January 2027

## Verified repository state

- PR #439 merged into develop: merge commit 5d9eaf09fcbdc00d1794cd4d01754712e88787b3. DEF-B03 buyer variant matrix fix and regression test are included.
- PR #440 merged into develop: merge commit c7e400ef59907690a1d3d847b637dbea06be3267. Security audit and staging preflight documentation are included.
- develop now points to c7e400ef59907690a1d3d847b637dbea06be3267.
- main remains unchanged at ca62eef7d32ffef24ac80b209818350032ab82e0.
- Integrated develop push CI run #53299312545 was created for the exact develop SHA. At checkpoint it was pending and no jobs had yet been returned. Verify its terminal result before the staging release.

## Staging release trigger

- User authorized the one-time complete staging release, including migration, RBAC seed, runtime-role rotation, PostgreSQL grants/default privileges, Render DATABASE_URL update, exact-SHA deployment, readiness verification and retirement of old runtime roles.
- The supported pipeline is manual workflow_dispatch of .github/workflows/ci.yml on develop with release_staging=true. This reruns mandatory CI gates, then invokes release.yml with the exact SHA.
- Ordinary push/merge does not activate staging. The integrated push CI run #53299312545 is not the staging release.
- The connected GitHub actions integration exposes run inspection and rerun tools but no workflow_dispatch action; the GitHub fetch capability is GET-only. Therefore this session could not dispatch the staging workflow. Do not substitute a direct Render deploy or manual DB operations: that would bypass the coordinated migration/seed/role-rotation/deploy sequence.
- To trigger the release, use the GitHub Actions UI: https://github.com/nabeel2323/scs-platform/actions/workflows/ci.yml ; choose branch develop and set release_staging=true. Satisfy the staging environment approval if prompted.

## Staging preflight already completed

- Supabase migration ledger: 86 applied through 0086; one pending migration 0087_product_level_offer_checkout.sql.
- cart_items and order_items were empty; no missing/orphaned variant references were found.
- Migration 0087 passed the isolated full-apply migration gate in CI run #53282920598.
- Render service scs-api-staging remains on older commit 7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6; auto-deploy is disabled. A plain Render deploy does not run migrations.
- No staging migration, seed, runtime role/grant/default-ACL mutation, Render environment update, deployment, restart, worker activation, provider call or staging write was performed during this merge continuation.

## Exact next action

1. Verify integrated develop CI run #53299312545 succeeds on c7e400ef59907690a1d3d847b637dbea06be3267.
2. Dispatch CI workflow_dispatch on develop with release_staging=true and approve the staging environment.
3. Verify migration ledger includes 0087, new runtime role/grants and previous-role retirement, Render deploy SHA equals c7e400ef59907690a1d3d847b637dbea06be3267, and /v1/readyz succeeds.
4. Keep main unchanged; do not clean staging data or activate optional workers outside the release scope.

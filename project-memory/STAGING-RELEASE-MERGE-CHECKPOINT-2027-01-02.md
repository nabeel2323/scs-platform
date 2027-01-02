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


## Status correction — 2 January 2027 (post-merge verification)

The earlier “Exact next action” above is superseded by this verified state:

- PR #439 merged at `5d9eaf09fcbdc00d1794cd4d01754712e88787b3`; PR #440 merged at `c7e400ef59907690a1d3d847b637dbea06be3267`. `develop` is c7e400; `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- PR #441 is open, documentation-only, head `f0bcd8d0f0a35d7c431e3db0cac19566789f81bc`. Actions run #53299481632 passed all 10 mandatory jobs. Vercel Admin and Web checks failed due the external free-plan deployment-rate-limit response; do not bypass them.
- Develop push CI #53299312545 for exact SHA c7e400 is cancelled with no jobs. The earlier successful run #53282920598 is for prior SHA 9299d204 and does not satisfy the release workflow's exact-SHA manual validator.
- The complete one-time staging release is explicitly authorized in PR #440. The remaining blocker is a successful CI run for exact SHA c7e400.
- **Correct dispatch sequence:** first dispatch `.github/workflows/ci.yml` on develop with `release_staging=false` explicitly (the input defaults to true); wait for all mandatory jobs to succeed on c7e400. Then dispatch `.github/workflows/release.yml` on develop with `commit_sha=c7e400ef59907690a1d3d847b637dbea06be3267` and satisfy staging environment approval. The release workflow's manual path requires a completed successful CI run on develop for that exact SHA. Do not set `release_staging=true` until such a successful run already exists.
- The connected GitHub integration has no workflow-dispatch action. Do not substitute direct Render deployment or manual SQL; use the GitHub Actions UI or another authorized workflow-dispatch interface.
- Updated read-only preflight: Supabase remains at 86 migrations through 0086; 0087 pending; cart_items/order_items are empty and have no orphaned variant references. Render remains live on 7d95b63, auto-deploy disabled. No migration, seed, role/grant/default-ACL change, Render update, deployment, restart or staging write has occurred.
- Current security nuance: 119/119 public tables have RLS disabled; anon/authenticated have no effective CRUD on existing tables, but supabase_admin default ACLs grant broad privileges on future public objects. Runtime role scs_rt_52284610195_1 has CRUD on 117 tables and is non-superuser/non-BYPASSRLS. Do not change RLS or supabase_admin defaults without a separately reviewed table-classified design.
- OTP redaction source is present on the live commit and current develop; a redaction-aware 30-day Render log search found no six-digit/“verification code is” matches. The historical plaintext-log observation remains unresolved; no OTP test was run.


## Latest branch and CI correction — 2 January 2027

- A subsequent direct GitHub commit advanced `develop` to `ad37237b0fea3dcd9c955786a81d881851476bbf` (`Update ci.yml`). It changes only the `ci.yml` workflow-dispatch input default from `release_staging=false` to `true` and adds a final newline. `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- Exact develop push CI run #53299899472 for `ad37237b0fea3dcd9c955786a81d881851476bbf` completed successfully. All 10 mandatory jobs passed, including Migration Full Apply, Integration Tests, Unit Tests + Coverage, Web & Admin App Tests, Container Build & Smoke and Build. `Trigger Staging Release` was skipped by design because this was a push, not a manual dispatch. This is now the successful exact-SHA CI run required by the manual release validator.
- The workflow file on develop now defaults `release_staging` to true; main's copy still defaults false. Select `true` explicitly in the Actions UI rather than relying on the UI's displayed default.
- **Current exact next action:** manually dispatch `.github/workflows/ci.yml` on branch `develop` with `release_staging=true` explicitly. The reusable release workflow's manual validation will find prior successful develop CI run #53299899472 for the exact SHA `ad37237b0fea3dcd9c955786a81d881851476bbf`. Satisfy the GitHub `staging` environment approval. This will rerun the mandatory CI gates and then execute the coordinated staging release. Do not use c7e400; it is no longer the current develop head.
- The earlier two-stage recommendation to first run CI with `release_staging=false` and then dispatch `release.yml` directly is superseded because a successful push CI run now exists for the exact current develop SHA.
- PR #441 remains open and documentation-only. At the last check its latest PR CI run #53304515728 was in progress; Vercel Admin/Web checks still reported the external free-plan deployment-rate-limit failure. Do not merge or bypass those statuses. The PR branch is not the release target; current `develop` is ad37237.
- No staging migration, RBAC seed, runtime-role rotation, grant/default-ACL mutation, Render DATABASE_URL update, deploy, restart, worker activation or staging write has occurred in this session.

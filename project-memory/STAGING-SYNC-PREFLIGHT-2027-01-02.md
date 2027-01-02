# Staging synchronization preflight — 2 January 2027

## Current staging/database state

- Render workspace: My Workspace.
- Render service: scs-api-staging, service ID srv-daklr78ae00c73bstr50.
- Current live deployment: commit 7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6, deployed 28 December 2026.
- Render branch: develop; auto-deploy is disabled. Start command: pnpm --filter @scs/api start:prod. A deploy alone does not migrate the database.
- Supabase project: wplsxxevoevzqbgtpctw. Read-only identity: database postgres, session/current role postgres.
- Migration ledger: 86 applied files, latest 0086_users_locale_default_arabic.sql.
- Current develop migration directory: 87 SQL files. Exactly one pending file: 0087_product_level_offer_checkout.sql.

## Pending migration 0087 review

The migration:
1. Adds product_id to cart_items and order_items.
2. Backfills each from the referenced product variant.
3. Makes product_id NOT NULL and adds foreign keys to products.
4. Makes variant_id nullable.
5. Adds a trigger to derive product_id for legacy variant-only SQL writers.
6. Adds a partial unique index for product-level offer cart items and checks requiring either a variant or an offer.

Read-only data preflight:
- cart_items: 0 rows, 0 null variant IDs, 0 missing variant references.
- order_items: 0 rows, 0 null variant IDs, 0 missing variant references.
- variant_id is currently NOT NULL in both tables; product_id is absent in both.
- Therefore there are no existing rows to backfill and no existing rows that would violate the new product/variant-or-offer constraints. This is still a schema mutation and requires the guarded release path.

The integrated develop CI run #53282920598 passed the migration full-apply gate against isolated CI PostgreSQL. That is not a live staging apply.

## Correct one-time release path

Current .github/workflows/ci.yml makes staging release opt-in:
- Dispatch the CI workflow on branch develop.
- Set boolean input release_staging=true.
- The workflow runs all mandatory CI gates, then calls .github/workflows/release.yml with the exact successful commit SHA.
- Ordinary PR merges and normal pushes do not automatically trigger staging.
- The reusable release workflow then migrates the staging DB, runs RBAC seed, verifies the migration ledger, provisions a per-release runtime role and grants, updates Render DATABASE_URL, deploys the exact SHA, checks deployed SHA and readiness, and retires prior runtime roles after health succeeds.
- The GitHub staging environment is the human approval surface. The dispatch is a real mutation; there is no dry-run/preview path.

## Separate authorization boundary

The full workflow includes PostgreSQL role/grant/default-ACL changes:
- Creates a new scs_rt_<run>_<attempt> login with NOINHERIT/NOBYPASSRLS/no elevated role flags.
- Grants CONNECT, public/extensions USAGE, application CRUD on public tables, sequence USAGE/SELECT and execute on qualifying public helper functions.
- Adds default privileges for future postgres-owned public tables/sequences.
- Updates Render DATABASE_URL to the new runtime role.
- After health passes, sets previous scs_rt_* logins to NOLOGIN and revokes their table/sequence/function/schema/database and default privileges.
- RBAC seed ensures permissions/roles/mappings and removes the legacy Finance admin:refunds:approve mapping if present.

These are separate role/grant/default-ACL changes, not merely schema migration. Existing project restrictions require explicit authorization for them. The user's request for one-time staging synchronization is recorded, but do not run the full release until the role/grant effects are explicitly approved.

## Recovery constraints

- The release workflow has no backup/restore step; backup/restore testing remains deferred by prior user direction for this development cycle.
- Migration files are applied one at a time in transactions under a session advisory lock. If a migration fails, the current file rolls back; earlier successfully committed migrations remain applied.
- No automatic down migration exists. If migration succeeds but deployment fails, preserve the forward schema and use a compatible application rollback or a reviewed forward-fix; never delete ledger rows or edit applied migrations.
- No staging migration, seed, role/grant change, Render environment update, deployment, restart or staging write occurred during this preflight.

## Next action

Wait for PR #439 and #440 required exact-head checks to pass and merge into develop. Then obtain explicit authorization for the complete release workflow's role/grant/default-ACL and RBAC-seed effects before dispatching CI with release_staging=true.

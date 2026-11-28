# PR #138 reconciliation checkpoint — 28 November 2026 (full-tree and migration review)

## Verified refs

- Repository: `nabeel2323/scs-platform`.
- PR #138 remains OPEN / DRAFT / UNMERGED, base `develop`, mergeable=false.
- PR source branch `remediation/phase-0-1-tenant-security`: `dade839b0daf49c92910fc9060bcc48acf881222`.
- Preservation branch `preservation/pr138-remediation-2026-11-25`: verified identical to source at `dade839b0daf49c92910fc9060bcc48acf881222`.
- `develop`: `fc5e077e8043926db65732f3f6f1bcf204a5997e` (PR #181 merge).
- The source/preservation equality and current develop ref were checked live. No branch was changed during this review.

## Complete recursive tree reconciliation

The earlier 165-path estimate is superseded. The complete Git Trees API response was non-truncated for both exact refs:

- PR #138 source tree: 2,158 entries.
- Current develop tree: 3,758 entries.
- Raw non-scratch/non-token blob differences: 202 paths, grouped as:
  - 39 API source/config/script paths
  - 121 API test paths
  - 8 Web paths
  - 2 Admin test paths
  - 8 migration/CI infrastructure paths
  - 11 remediation documentation paths
  - 12 project-memory paths
  - 1 workflow path

This is a path/blob-difference inventory, not a list of PR-only additions and not a merge manifest. It includes both changed and one-sided paths. Do not interpret it as 202 unique features to extract. PR #138's 1,943 changed-file count remains its historical PR diff count and includes substantial scratch/generated/history content.

## Migration review — source-only copies must not be promoted

Exact source/develop blob checks establish:

- `0072_carrier_webhook_credential_scoping.sql`: byte-identical to develop.
- `0073_ops_alert_delivery_claim.sql`: byte-identical to develop.
- `0075_payment_proof_upload_intents.sql`: byte-identical to develop.
- `0071_auto_complete_claim_leases.sql`: differs only in comments; DDL/index definition is the same. Keep develop's canonical copy.
- `0074_reconciliation_tenant_version_integrity.sql`: PR #138 copy is weaker. Current develop adds fail-closed preflight checks for dangling references, cross-period/currency/org links, non-increasing versions, multiple successors, cycles and duplicate versions before rewriting financial history. Keep develop's hardened copy; do not replace it with the PR version.
- PR #138 `0070_public_access_and_function_search_path_hardening.sql` collides numerically with current develop `0070_normalize_arabic_search_path.sql`. Develop also has separate `0076_public_api_role_privilege_hardening.sql` and `0077_carrier_webhook_legacy_manual_review.sql`. Keep the current develop migration sequence; do not copy the PR's alternate 0070 or reorder/reapply migrations.
- No migration was applied or executed against staging or production. No migration DDL, grant, default ACL, RLS, or shared-database change was made.

## Runtime/source findings

- PR #138's `OutboxDispatcher` reintroduces generic polling and marks rows DISPATCHED after a local dispatch/logging path. Current develop deliberately disables generic polling in the absence of a real delivery adapter and keeps events PENDING; carrier events remain owned by ShippingCarrierWorker. Preserve develop.
- Current develop `tenant-scope.ts` requires ACTIVE organization membership and an active organization. The PR version is older and does not include the complete current active-organization checks. Preserve develop.
- Earlier source review remains valid: keep develop's newer DatabaseService packaging boundary, tenant interceptor, IdentityService active-membership/active-org checks, OrdersService actor-context protections, pino/log-redaction bootstrap, and carrier worker/credential scoping.
- Exact source/develop file checks also show current develop contains the payment-proof cleanup worker and its tests; these are not present at the corresponding PR #138 source paths. Do not infer that the PR branch contains this newer implementation.
- The current develop tree contains the newer focused regression tests for migration 0074, active tenant scope, order completion atomicity, payment-proof cleanup, and carrier shipment tenant context. These are develop-side paths and must not be reimplemented from the older PR branch.

## Decision and next actions

1. No source implementation or migration from PR #138 is approved for extraction based on this pass.
2. Preserve PR #138 and its source history; never merge the branch wholesale or rebase/force-push it.
3. Continue reviewing the remaining API test/source differences in small groups against current develop, retaining only a demonstrably missing behavior with no newer equivalent.
4. Keep scratch paths, token-named artifacts, generated artifacts, and stale duplicate implementations excluded.
5. If a real extraction is justified, create a clean branch from current develop, port only the reviewed behavior, run focused tests, then one consolidated mandatory CI campaign for the bounded workstream.
6. No CI run was triggered for this documentation-only review. No DB connection/script execution, database write, migration, seed/reset/bootstrap, provider call, worker activation, Render change, deployment, restart, or release occurred.



## Directional reconciliation — refreshed after this checkpoint commit

A second complete, non-truncated tree comparison was run after adding this checkpoint file, using source `181c8a7826f1e797c60c8081db00702796d66dee` and develop `fc5e077e8043926db65732f3f6f1bcf204a5997e`. It reports 203 non-scratch/non-token path differences:

- 13 source-only paths.
- 42 develop-only paths.
- 148 paths present on both refs but with different blob content.

The 13 source-only paths are especially important: the only non-memory paths are the obsolete `apps/api/infra/drizzle/migration-lock.ts` helper (develop has the compiled helper under `apps/api/src/common/database/migration-lock.ts`) and PR #138's alternate `0070_public_access_and_function_search_path_hardening.sql` (develop's corresponding privilege hardening is represented by the separate canonical 0076 after develop's 0070 G-020 migration). The other 11 source-only paths are project-memory documents. Thus this directional inventory identifies no unique source-only application implementation to extract.

The 42 develop-only paths include the current compiled migration helpers, read-only migration/bootstrap safety guards, hardened 0074/0077 migration regression tests, active-organization and interceptor tests, payment-proof cleanup implementation/tests, carrier tenant-context implementation/tests, and the current reconciliation/operator/security evidence documents. These are already on develop and must not be reimplemented.

**Decision:** there is no currently demonstrated missing source-only runtime feature or migration in PR #138 that should be copied into develop. The remaining 148 shared-but-different paths need not be treated as extraction candidates: retain develop's newer versions unless a narrowly scoped behavior review proves otherwise. PR #138 remains preserved as historical evidence and recovery material. Keep it draft/unmerged; no wholesale merge.

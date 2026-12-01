# G-002 direct PostgreSQL entrypoint audit — 28 November 2026

**Reviewed ref:** `develop` at `5356cd182cb41fc8f2266a0b75eb60056c43675d`  
**Audit branch:** `docs/g002-postgres-entrypoint-audit-20261128`  
**Scope:** source-level review of identified API PostgreSQL connection entrypoints and their immediate identity/actor helpers. No database connection was opened and no script was executed.

## Executive result

The API runtime pool has a stronger production identity/TLS startup gate than several standalone CLI entrypoints. The five staging bootstrap scripts share a fail-closed target/role/TLS guard and establish a bootstrap actor. By contrast, the standalone platform and catalog seeders accept an optional CA file and do not show the same staging target/role guard at their CLI boundary. The migration runner also treats its identity query as diagnostic/non-fatal and configures TLS only when a CA file is supplied.

These are **source-level hardening gaps / assurance differences**, not proof that a particular connection is currently insecure: the effective TLS behavior can also depend on the PostgreSQL connection URL and runtime environment. No credentials, connection strings, or database state were inspected.

## Entrypoint matrix

| Entrypoint | Connection / scope | Target and identity controls | TLS behavior | Actor context / disposition |
|---|---|---|---|---|
| `DatabaseService.onModuleInit` | Runtime `Pool` used by API | Resolves runtime URL and runs `logRuntimeDatabaseIdentity`; production-like identity failures are fatal | Verified TLS required for deployed/production-like runtime; mounted CA is verified | Runtime pool; reference implementation for production identity assurance |
| `DatabaseService.runDevMigrationsAndSeed` | Separate bootstrap `Pool` + `PoolClient` | Development/test bootstrap path; inspect environment gate before treating as a deployed entrypoint | Uses configured CA when supplied | Establishes system actor before RBAC seed; separate from API request pool |
| `infra/drizzle/migrate-pg.ts` | Standalone `Pool` + session `PoolClient`; advisory lock held over ledger/apply sequence | Reads migration identity via `readMigrationDatabaseIdentity`, but catches diagnostic failures and continues with identity unverified | CA-based verified TLS only when `PGSSLROOTCERT` is supplied | Migration operations are privileged DDL; no tenant actor context is established by the reviewed runner |
| `infra/drizzle/seed-pg.ts` | Standalone `Pool` + client | Requires `DATABASE_URL`; no equivalent exact-environment/database/role preflight found at CLI entrypoint | `PGSSLROOTCERT` optional; if present, CA verification enabled | Sets operator system actor for seed transaction; target restrictions are not equivalent to staging bootstrap guard |
| `infra/drizzle/seed-catalog.ts` | Standalone `Pool` + client | Requires `DATABASE_URL`; no equivalent exact-environment/database/role preflight found at CLI entrypoint | `PGSSLROOTCERT` optional; if present, CA verification enabled | Sets operator system actor for seed transaction; profile defaults to production data profile |
| `infra/drizzle/reset-pg.ts` | Destructive standalone `Client` | Requires explicit environment, exact database, exact destructive confirmation; staging has a second separate approval; dev/test restricted to local hosts | Requires `PGSSLROOTCERT` and verifies CA | Destructive path with strong explicit target guard; never execute as part of this audit |
| `bootstrap-staging-platform.ts` | Standalone `Client` | Shared staging preflight verifies exact database, staging approval, non-privileged/non-owning role and matching session/effective user | Requires CA and verifies TLS | Establishes bootstrap actor |
| `bootstrap-staging-rbac.ts` | Standalone `Pool` + client | Same shared staging preflight; actor is re-established for verification scope | Requires CA and verifies TLS | Establishes bootstrap actor; no execution performed |
| `bootstrap-staging-merchant.ts` | Standalone `Pool` + client | Same shared staging preflight | Requires CA and verifies TLS | Establishes bootstrap actor |
| `bootstrap-staging-staff.ts` | Standalone `Pool` + client | Same shared staging preflight | Requires CA and verifies TLS | Establishes bootstrap actor |
| `bootstrap-staging-store.ts` | Standalone `Pool` + client | Same shared staging preflight | Requires CA and verifies TLS | Establishes bootstrap actor |
| `scripts/audit-db-access.ts` | Read-only transaction through standalone `Pool` | Requires `DATABASE_URL`; reports effective/login role and privilege inventory | CA verification when `PGSSLROOTCERT` supplied; absent CA does not itself force verified TLS in this script | Begins `READ ONLY`, sets audit actor; does not read application rows |
| `scripts/create-admin-user.ts` | Standalone `Pool` + client | Explicit development/test environment and local database restrictions in helper; must retain local-only boundary | Reviewed CLI pool does not configure CA | Establishes bootstrap actor; local-only utility, not a staging bootstrap |
| `src/scripts/bootstrap-issue-token.ts` | Source file uses bootstrap token workflow; direct PostgreSQL client/pool ownership must be confirmed from imports and delegated service path | Not classified as a direct pool until helper/import chain is traced | Not classified | Follow-up item; avoid double-counting indirect use of DatabaseService |

## Shared staging bootstrap guard

`scripts/staging-bootstrap-safety.ts` requires:
- `SCS_ENVIRONMENT=staging`;
- `SCS_STAGING_BOOTSTRAP_CONFIRM=true`;
- an exact `SCS_STAGING_BOOTSTRAP_DATABASE`;
- `SCS_STAGING_BOOTSTRAP_APPROVAL=I_APPROVE_STAGING_BOOTSTRAP:<database>`;
- connected database equality with the named target;
- session and effective user equality;
- neither role is superuser, BYPASSRLS, CREATEROLE or CREATEDB;
- the effective role owns neither public tables nor the public schema;
- verified TLS as reported by `pg_stat_ssl`.

The five staging bootstrap scripts call this preflight before writes and establish a dedicated bootstrap actor. This is materially stronger than the standalone seed CLI preflight found in the reviewed source.

## Confirmed follow-up findings

1. **Migration identity is currently advisory.** `migrate-pg.ts` catches failures from `readMigrationDatabaseIdentity`, logs that identity remains unverified, then continues to acquire the migration lock and apply pending SQL. A separate migration credential can therefore proceed without successful identity diagnostics. The runner's CA configuration is conditional on `PGSSLROOTCERT`; the API runtime's production-like TLS gate is stronger.
2. **Seed CLIs lack the staging target guard.** `seed-pg.ts` and `seed-catalog.ts` require only `DATABASE_URL` at the CLI boundary, make the CA optional, and proceed to connect and seed. Both set an operator actor for their seed operations, which is useful audit attribution but is not a substitute for target/role/TLS validation.
3. **The audit CLI has a similar optional-CA posture.** Its transaction is read-only and actor-attributed, but the script itself does not force verified TLS when no CA path is configured.
4. **Do not homogenize all tools blindly.** The reset utility, staging bootstrap utilities, local admin utility, development bootstrap and production migration runner have different intended authority and target restrictions. Hardening should use explicit purpose-specific policies, not a single permissive shared bypass.
5. **Entrypoint inventory still needs a repository-wide import/call-graph pass.** In particular, trace `bootstrap-issue-token.ts`, all `pg.Client`/`pg.Pool` constructions outside the listed paths, scripts under alternate packages, and test-only helpers before declaring exhaustiveness.

## Outbox caller audit status

The current `OutboxDispatcher` is a transactional writer only. It intentionally has no poller and does not mark generic events `DISPATCHED`; non-carrier events remain pending until a real consumer exists. Carrier events remain owned by `ShippingCarrierWorker`.

A source scan identified publisher callsites in orders, returns, commission reversal, settlement adjustments, payments, disputes/reviews, inventory, merchant/store membership and catalog. The presence of `publish()` alone does not prove the active actor context or transaction nesting. In particular, inspect the enclosing controller/service call chain and the exact use of `DatabaseService.withActorContext` for inventory stock adjustments/transfers and low-stock publication, merchant verification submission, review creation, and commission reversal. Confirm whether each operation passes its transaction client or relies on an already active actor transaction. Do not add context wrappers based only on this partial scan.

No generic notification consumer should be introduced as part of this audit: event ownership, payload contracts, tenant/recipient resolution, idempotency, durable leases, retries and dead-letter behavior must be designed and tested first.

## Next work

1. Finish the repository-wide direct `Client`/`Pool` and helper/import inventory, including all bootstrap scripts and the API bootstrap token utility.
2. Trace every production `OutboxDispatcher.publish()` call through its caller chain and classify: exact actor kind/org, active transaction reuse, explicit transaction-client propagation, and tenant/store attribution.
3. Reconcile the result with migration 0001–0077 object ownership, FK/tenant predicates, functions, triggers, partitions, grants and default ACL inventory.
4. Prepare one bounded source/test PR for proven gaps only. Prefer tests that prove the policy and fail-closed behavior; do not execute seed/migration/reset/bootstrap scripts against any shared database.
5. Run one consolidated exact-head CI for the completed source/test batch. Keep staging release, DB writes, migrations, grant/default-ACL/RLS changes, Render mutations, deployments, provider calls, credential changes and worker activation on hold.

## Safety and evidence boundary

This is a read-only source audit. No database connection was opened. No migration, seed, reset, bootstrap or audit script was run. No staging/shared database, Render service, provider, credential, grant, default ACL, RLS policy, worker, deployment or release was changed. CI success is not authorization for any of those operations.


## Additional verified entrypoints (follow-up pass)

The wider tree review found three more direct PostgreSQL tools that must be included in the operational inventory:

- `src/scripts/bootstrap-issue-token.ts` creates a direct `pg.Client`. It requires an explicit `SCS_ENVIRONMENT`, never infers the environment from the URL, requires `--confirm-production` for production, enforces verified TLS for production-like environments (system trust store or supplied CA), checks session/effective role equality, rejects superuser/BYPASSRLS/CREATEROLE/CREATEDB and public-table/schema ownership, and sets a bootstrap actor in its transaction. This is materially stronger than the seed CLI boundary; retain its separate one-time bootstrap purpose and do not treat the existence of the token flow as routine application runtime.
- `check-staging-merchant-bootstrap.ts` creates a direct `pg.Pool`, requires a CA file, invokes the same staging target/role/ownership/TLS preflight, then runs a `READ ONLY` transaction under bootstrap actor context. Classify it as a guarded staging verification tool, not one of the five mutating staging bootstrap scripts.
- `scripts/verify-migration-ledger.mjs` creates a direct `pg.Pool`, requires `DATABASE_URL`, and makes CA verification conditional on `PGSSLROOTCERT`. It reads migration ledger state but has no explicit environment/target identity preflight or operator actor context in the reviewed file. Its release-pipeline caller/environment must be checked before assigning a final risk classification.

The direct-connection source set also includes `create-admin-user.ts` (development/test-only, local-target restriction; no TLS option on its pool) and `audit-db-access.ts` (read-only transaction, audit actor, optional CA). Do not count helper files that accept a `PoolClient`—for example `migration-lock.ts` and `migration-identity.ts`—as new connection constructors.

**Inventory status remains provisional:** the repository tree contains 648 API source files; this pass inspected known database/bootstrap/migration/seed scripts and targeted connection constructors, but has not yet exhaustively searched every source blob for dynamic imports or indirect connection factories. The report must not be represented as a complete proof until that scan and the outbox caller-chain review finish.


## Outbox caller-chain spot checks — verified controller actor scopes

A follow-up caller-chain inspection resolved several candidates from the initial publisher scan. These are **not confirmed actor-context gaps**:

- `InventoryController` has class-level `@UseInterceptors(TenantDatabaseContextInterceptor)`. Its stock adjust, transfer, and low-stock endpoints therefore execute within the authenticated user actor transaction. `InventoryService.adjustStock` and `transferStock` use the context-bound `DatabaseService.db`; their nested Drizzle transactions remain under the active request actor context, and post-inner-transaction outbox writes still occur before the outer interceptor transaction commits.
- `MerchantController.submitVerification` explicitly applies `TenantDatabaseContextInterceptor` to the endpoint (along with permission and active-org guards). The verification insert/update and outbox publish therefore inherit the authenticated user context.
- `ReviewsController` has class-level `TenantDatabaseContextInterceptor`; review persistence, trust recomputation and `review.created` publish execute under the request actor scope.
- `ReturnsController` has class-level `TenantDatabaseContextInterceptor`. Its settlement-adjustment admin endpoint and return lifecycle handlers inherit the authenticated actor scope. In the refund-finalization path, `processCommissionReversal` is called with the caller's transaction client, and the subsequent `return.refunded` outbox event uses the same transaction client. `SettlementAdjustmentService.createAdjustment` likewise passes its transaction client to `outbox.publish`.

The interceptor implementation explicitly wraps the full awaited HTTP handler in `DatabaseService.withActorContext`, and the `DatabaseService.db` getter resolves to that transaction-bound Drizzle handle while the async actor scope is active. Nested calls with the same actor reuse the active transaction; actor switching fails closed.

This spot check closes these specific candidate callsites only. It does **not** establish that every production publisher is safe: remaining publishers must be traced to their controller/interceptor or explicit worker/system context, with special attention to scheduled jobs, event listeners, callbacks detached from request lifetime, and direct service invocations that bypass HTTP controllers.


## Migration crosswalk continuity check — 28 November 2026

The existing `docs/remediation/G-002-MIGRATION-OBJECT-CROSSWALK.md` already contains a source review of the complete numbered migration set. I compared the Git tree blob identities for every numbered SQL migration at that document's recorded baseline (`c37c4d94f728b2806e7efb59d0380adb24472597`) with current `develop` (`5356cd182cb41fc8f2266a0b75eb60056c43675d`):

- Both refs contain exactly 77 numbered migration files, `0001` through `0077`, with no numbering gaps.
- No numbered migration file was added, removed or changed between those two refs (77 matching paths and blob SHAs).
- Therefore the existing 77-migration source crosswalk remains applicable to the current `develop` migration files. This does not validate live database state, migration ledger state, physical object ownership, or runtime grants/ACLs; those remain separate live-catalog questions and were not queried.
- Do not repeat the full 77-file static review unless a migration changes. Focus follow-up effort on reconciling the existing object/FK map with the source-level operation predicates and the direct entrypoint findings above.


## Payment refund endpoint actor-context gap — 28 November 2026

A focused pass over the payment publisher paths found two direct HTTP routes that were not covered by the tenant database interceptor and whose service methods do not establish an equivalent actor scope themselves:

- `POST /v1/payments/:id/refund` in `apps/api/src/modules/payments/payments.controller.ts` called `PaymentsService.requestRefund` without `TenantDatabaseContextInterceptor`. The service reads the payment/order, opens or reuses a transaction, inserts the refund and payment event, and writes `payment.refund_requested` through `OutboxDispatcher.publish`; it does not call `runWithUserActor` or `withActorContext` on this direct route.
- `POST /v1/admin/refunds/:id/approve` likewise lacked the interceptor. `PaymentsService.approveRefund` checks the caller's privileged role and atomically updates refund/payment/order state, inserts the payment event and writes `payment.refund_succeeded`, but does not establish its own actor context.

The fact that these methods pass a transaction client to `OutboxDispatcher.publish` preserves write atomicity; it does not establish PostgreSQL transaction-local actor settings. The correction is to apply the existing `TenantDatabaseContextInterceptor` at both controller methods, so the full awaited handler—including service reads, nested transaction work and outbox insertion—runs under the authenticated user actor. This is consistent with the adjacent payment verification/settlement routes.

Existing internal call paths remain compatible: merchant-rejection refund creation from `OrdersService.rejectOrder` already runs inside `runAsCaller`, and return-driven refund creation is invoked through `ReturnsController`'s class-level interceptor. `DatabaseService.withActorContext` reuses an identical nested actor and rejects actor switching, so the added route scope does not require a second actor transaction in those paths.

A focused controller metadata regression test is included with the source correction. This finding is an actor-attribution/context gap; it is not presented as proof of a cross-tenant exploit. Other non-HTTP payment paths (including the un-routed `expirePayment` method) remain subject to caller-graph verification; no worker or scheduler is activated by this audit.


## Additional direct PostgreSQL entrypoints found by path-targeted follow-up — 28 November 2026

The follow-up enumerated the current API tree (648 source files) and inspected additional operational scripts whose names indicate database, migration, bootstrap, check or UAT responsibilities. This is a targeted path/content pass, not an exhaustive blob scan of every source file.

| Entrypoint | Connection and target boundary | Operation / actor finding |
|---|---|---|
| `b1-migration-test.js` | Three `pg.Pool` instances; fixed `localhost:15432`; requires `SCS_ENVIRONMENT=development|test` and `SCS_UAT_CONFIRM=true` | Destructive disposable migration harness: drops/creates local test databases and applies migrations. It is not a staging tool; do not run during audit |
| `p311-migration-verify.js` | `pg.Pool`; fixed `localhost:25433` and `scs_p311_verify`; same development/test + UAT confirmation gate | Applies migration chain and verifies constraints/idempotency on its dedicated local verification database; no staging target |
| `scripts/m5-uat-run.ts`, `m5-uat-verification.ts` | Direct `pg.Pool`; `assertLocalUatExecution` checks development/test, explicit confirmation, and local DB/API hosts | Manual API UAT flows with direct DB inspection; do not run outside disposable local/test environment |
| `scripts/m6-uat-run.ts` | Direct `pg.Pool`; hard-coded localhost DB/API/Redis targets; same local UAT confirmation helper | Mutating multi-merchant UAT flow; local-only guard is present; not run |
| `check-merchant-rbac.ts` | Direct `pg.Pool`; requires `DATABASE_URL` and CA file, configures certificate verification; no explicit environment/database/role preflight | SELECT-only role/permission diagnostic; no transaction actor context. Avoid pointing it at shared or production-like targets without an explicit operational gate |
| `check-staging-users.ts` | Direct `pg.Pool`; requires `DATABASE_URL` and CA file, configures certificate verification; no explicit staging/database/role preflight | SELECT-only but returns user phone, email and full name to console; no actor context. This is a sensitive manual diagnostic and should receive a read-only exact-staging target guard and output minimization before any shared staging use |
| `scripts/verify-staging-bootstrap-target.ts` | Direct `pg.Client`; requires `DATABASE_URL` and CA file; calls the shared fail-closed staging bootstrap target guard | Read-only preflight; exact staging/database/role/ownership/TLS validation is inherited from the helper; no writes |

These additions correct the earlier operational-entrypoint list, but they do not close the repository-wide inventory. The API tree has 648 source files; a full scan of every source blob and indirect/dynamic connection factory remains outstanding. The two ad hoc check scripts above are not evidence of an application runtime bypass: they are standalone manual diagnostics. The staging-user diagnostic is nevertheless too permissive for sensitive PII output and is recorded as a follow-up hardening candidate; no script was executed.


## Outbox publisher caller-chain pass — 28 November 2026

A further source pass traced the current `OutboxDispatcher.publish` callsites in catalog/product governance, inventory, merchant/store membership, returns/financial helpers, reviews and disputes to their controller or nested-service boundaries:

| Publisher area | Verified caller boundary | Finding |
|---|---|---|
| `CatalogService` product publication | Catalog publish/update handlers apply `TenantDatabaseContextInterceptor`; selected service paths additionally call `withUserActorContext` explicitly | Reviewed publication writes are actor-scoped; no missing scope found in these paths |
| `ProductGovernanceService` | Submit/withdraw/publish/unpublish/moderation handlers in `CatalogController` apply the tenant interceptor; service publishes with the supplied transaction client | Actor context comes from the awaited controller scope and event write is transaction-bound |
| `InventoryService` | `InventoryController` has class-level tenant interceptor, including the low-stock notification route | Reviewed adjust/transfer/low-stock publishes run inside the authenticated request actor context; no scheduler caller was established in this pass |
| `MerchantService` | Store creation and verification routes in `MerchantController` apply the tenant interceptor | Store creation passes the transaction client; verification uses the context-bound DatabaseService handle |
| `StoreMembershipService` | `StoreMembershipController` has class-level tenant interceptor | Membership events pass the transaction client where transactionally coupled; request actor scope covers the service |
| `ReturnsService`, `CommissionReversalService`, `SettlementAdjustmentService` | `ReturnsController` has class-level tenant interceptor; commission reversal and settlement adjustment helpers are invoked within the return workflow's active actor scope | Reviewed return/financial events retain the caller context; transaction-client propagation is used on the inspected transition paths |
| `ReviewsService` and `DisputesService` | Both controllers have class-level tenant interceptor | Reviewed event writes are request actor-scoped |
| `PaymentsService` refund paths | The buyer refund-request and admin refund-approval endpoints are corrected on PR #181; both now apply the tenant interceptor | Focused metadata tests included; exact source/test head passed CI #1753 |

This remains a bounded callsite review, not a claim that every `publish` call across all 648 API files has been exhaustively enumerated. The dispatcher itself remains intentionally non-polling: `publish` creates PENDING intent only; no generic consumer/ack/retry adapter was introduced. Continue checking direct service invocations, detached callbacks and worker/scheduled paths before closing the inventory. Do not add a generic consumer as part of this audit.


## Read-only staging user diagnostic hardening — 28 November 2026

The manual `apps/api/check-staging-users.ts` diagnostic has now been hardened in this audit branch:

- Added a purpose-specific `staging-read-only-audit-safety.ts` guard. It requires `SCS_ENVIRONMENT=staging`, an exact `SCS_STAGING_READ_ONLY_AUDIT_DATABASE`, and matching `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL=I_APPROVE_STAGING_READ_ONLY_AUDIT:<database>`.
- Before reading application rows, it verifies the connected database, equality of session/effective roles, rejects superuser/BYPASSRLS/CREATEROLE/CREATEDB and public table/schema ownership, and requires `pg_stat_ssl.ssl = true`. The script separately requires `PGSSLROOTCERT` and uses `rejectUnauthorized: true`.
- The diagnostic now starts an explicit `BEGIN READ ONLY` transaction and sets a transaction-local `audit` actor. Output is aggregate user counts by status and role only; phone, email, full name, organization names and individual user rows are no longer selected or printed.
- Added focused guard tests for environment/approval/target mismatch, privileged roles, ownership, TLS, successful restricted identity and audit actor attribution.

The change is source-only. No database connection or diagnostic execution was performed. The new tests are authored but have not yet been executed; exact-head validation remains pending. The separate bootstrap safety contract was not weakened or reused for read-only auditing.


## Exact-head source checkpoint — 28 November 2026, 21:22 UTC

- PR #181 current head after the staging diagnostic hardening batch: `803ce6fe9f5a13c31e62429297b5b89a52e15a9c`; base `develop` remains `5356cd182cb41fc8f2266a0b75eb60056c43675d`. Exact compare: 38 commits ahead, 0 behind, nine changed paths. PR #181 remains open, non-draft, and GitHub reports mergeable=true; it is not merged.
- New source files: `apps/api/scripts/staging-read-only-audit-safety.ts` and `.spec.ts`. Updated `apps/api/check-staging-users.ts` to use the purpose-specific exact-target guard, verified CA TLS, restricted role identity, explicit `BEGIN READ ONLY`, transaction-local audit actor context and aggregate-only output. Connection cleanup and rollback are guarded if pool connection acquisition fails.
- The guard tests cover non-staging environment, exact database/approval, wrong target, role switching, privileged roles, ownership, TLS, successful restricted identity and audit actor setup. These tests have **not** been executed. No exact-head GitHub Actions run is associated with `803ce6f`; do not treat CI #1753 as validation of these later additions.
- CI #1753 / run `46163157475` remains successful for all 10 mandatory jobs on earlier source/test head `f6be9ca18157c391842b55168616975c10f3b67e`; k6 and staging-release jobs were skipped. The latest source head reports only the two external Vercel free-plan preview rate-limit failures. Do not retry previews or start duplicate CI runs.
- PR description now records the new scope and explicitly marks exact-head validation pending. Keep PR #181 unmerged until the new source/test batch has one consolidated exact-head CI and the separate staging-release authorization gate is resolved. No reviewers requested.
- PR #138 remains open/draft/unmerged and untouched at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its preservation branch remains protected. PR #175 remains separate.
- No database connection or script execution, staging/shared DB write, migration, seed/reset/bootstrap, grants/default ACL/RLS change, Render mutation, deployment, provider call, credential change, worker activation or release occurred.


## CI #1758 completion — 28 November 2026

- Rechecked workflow run `46175778823` against the source/test head `803ce6fe9f5a13c31e62429297b5b89a52e15a9c`: completed SUCCESS. All 10 mandatory jobs passed, including `pnpm --filter @scs/api test:coverage`, integration tests, lint/typecheck/format, migration full apply on disposable CI PostgreSQL, boundary lint, web/admin tests, container smoke, contract/codegen and build. k6 Smoke and Trigger Staging Release were skipped.
- This run validates the new read-only audit safety spec and updated diagnostic on that source/test head. It does not prove a live staging target or authorize a release. No database connection or staging script execution occurred.
- PR #181 latest fetched metadata: head `ab21cdd8fca01e6e5bb29a0f8a61f71863fb3587`, 43 commits, nine changed files, open/non-draft/unmerged, mergeable=true. Base remains `develop` at `5356cd182cb41fc8f2266a0b75eb60056c43675d`. Keep merge gated by the separate staging-release authorization.
- PR #138 remains protected and untouched. Direct PostgreSQL constructor inventory and OutboxDispatcher caller graph remain provisional; continue targeted source review without repeated CI.


## Non-HTTP worker caller-chain follow-up — 28 November 2026

- Reviewed `OutboxDispatcher` implementation and its delivery-boundary unit tests: `publish()` is a writer only, persists `PENDING`, accepts optional transaction client, and does not poll, ack, retry or dispatch generic events. The carrier worker remains the separately owned consumer for `shipping.carrier.*` only.
- Reviewed `AutoCompleteWorker`: order claim and completion are both run inside `DatabaseService.withActorContext({ actorKind: 'worker', workerId })`; the claim-release call is nested in the same awaited completion scope. No unscoped write gap was confirmed in this path.
- Reviewed `PaymentProofCleanupWorker` → `PaymentsService.cleanupStaleProofUploads`: worker activation is explicitly opt-in; DB claim and each state transition use the dedicated `runWithProofCleanupActor` scope. Provider object head/delete calls occur outside DB actor transactions; no DB actor context is required for those external calls.
- Reviewed `ReturnExpirationWorker`: lease operations, pause checks, claim, per-item processing and escalation are enclosed in worker actor context and fenced by the P13 lease epoch. No new actor-context gap confirmed in this sample.
- Reviewed `WorkerLeaseService`: lease writes and reads use worker actor context; `forceExpire` uses explicit system actor context. These are platform worker/lease operations, not tenant business writes.
- This is a bounded worker sample, not a complete all-source caller graph. Continue tracing every outbox publisher and indirect DB connection factory before calling the audit exhaustive. No worker was enabled or run; no database/provider call occurred.


## PR #138 extraction reconciliation — 28 November 2026

- Verified PR #170 merged on 27 November 2026 (merge commit `d078fe0124ac04fb0da3fc26f3ff02306c45a33f`) and is an ancestor of current `develop` `5356cd182cb41fc8f2266a0b75eb60056c43675d`. PR #170's exact code head passed CI #1707: all 10 mandatory jobs passed; k6 and staging release were skipped. PRs #157, #158 and #169 are also merged. Do not reimplement their actor-context, identity or worker foundations.
- Current PR #138 remains OPEN/DRAFT/UNMERGED, source head `81f30f5c30654b233ef373c15fd3f2cb867aba01`, and GitHub reports mergeable=false. Preserve the source and preservation refs; never merge this broad PR wholesale.
- Reconciled the current 1,943 changed paths against PRs #170/#157/#158/#169: 622 paths overlap those already merged. The residual 1,321 paths include 1,280 scratch paths; 41 non-scratch paths remain in the bounded path-set review. Those 41 consist of 19 API/workflow paths, 11 migration/verifier paths, nine historical project-memory files and one token-named artifact.
- Within the 19 API/workflow paths, the workflow file and 14 API/test files are blob-identical to current `develop`. The remaining four differences are not candidates for blind extraction: the PR #138 OutboxDispatcher reintroduces generic polling/false DISPATCHED acknowledgement (keep develop's safe writer-only implementation); its bootstrap-token issuer is weaker than develop's current runtime identity/TLS/role guard (keep develop); its orders schema differs only by a one-character normalized formatting/token delta with no additional schema field identified; and its catalog-governance integration test differs only in fixture construction (review as a test-only reconciliation, not a new feature).
- The two remaining SQL migrations are superseded: PR #138's 0070 combines G-020 function search-path hardening with broad client-role revocations, while current develop has the canonical narrow `0070_normalize_arabic_search_path.sql` plus `0076_public_api_role_privilege_hardening.sql`; PR #138's 0071 lease DDL is duplicated by canonical develop `0071_auto_complete_claim_leases.sql`. Current develop also contains migrations 0072–0076. Do not import duplicate/colliding 0070/0071 files.
- Extracted the remaining nine verification-script safety/runner paths into this G-002 branch: `assert-verification-target.sh`, `_p12_verify_runner.sh`, `a2_apply_migrations.sh`, `a2_verify_all.sh`, `a2_verify_part2.sh`, `run_all.sh`, `verify_aggregation.sh`, `verify_m73a.sh`, and `verify_m73a_v2.sh`. They now require `SCS_ENVIRONMENT=test`, exact `SCS_MIGRATION_VERIFY_CONFIRM`, local host/server address and exact connected database/user. The legacy `run_all.sh` delegates to the guarded atomic runner; the P12 runner wraps each migration transactionally and removes its temporary file on failure.
- Added a fake-psql regression suite that proves wrong environment, missing/wrong confirmation, remote routing, wrong database/user/server are rejected before real DB access and a confirmed local disposable target is accepted. It never opens a real DB. CI #1769 is the consolidated exact-head run for these changes; wait for its result.
- Historical project-memory files on PR #138 are not copied because their snapshots are stale and conflict with the current `project-memory/START-HERE.md` handoff. The token-named artifact and all scratch paths remain excluded. No database/script execution or staging operation occurred.

## Follow-up refresh after PR #182 — 29 November 2026

### Current standalone seed/migration CLI boundary

Re-read the current `develop` source after PR #182 merged. The earlier findings remain valid and are now recorded with exact CLI behavior:

- `infra/drizzle/seed-pg.ts`: direct `pg.Pool`; CLI requires only `DATABASE_URL`; `PGSSLROOTCERT` is optional; it opens a connection and runs `seedPlatformRbac` without its own environment/database/role/TLS preflight. The `db:bootstrap:staging` package script runs `verify-staging-bootstrap-target.ts` first, but the standalone `db:seed` command can bypass that wrapper.
- `infra/drizzle/seed-catalog.ts`: direct `pg.Pool`; CLI requires only `DATABASE_URL`; CA is optional; catalog profile defaults to `production`, with `demo` explicitly selecting demo merchant offers. No exact target/database/role guard is present at the CLI boundary.
- `infra/drizzle/migrate-pg.ts`: direct `pg.Pool` and session client; `PGSSLROOTCERT` remains optional. `readMigrationDatabaseIdentity` is caught as diagnostic-only in the runner; identity failure does not stop migration application. Advisory lock and per-migration transaction/ledger behavior are preserved.
- `scripts/audit-db-access.ts`: read-only transaction and audit actor are present, but CA TLS remains conditional on `PGSSLROOTCERT`; it does not use the purpose-specific exact-target staging read-only guard used by `check-staging-users.ts`.
- `reset-pg.ts` remains materially stronger: exact environment/database/confirmation, separate staging approval and required verified CA TLS. Do not weaken or unify its target policy with the seed tools.

These are source-level target/identity/TLS assurance gaps, not proof that any particular invocation has reached the wrong database. Do not add a generic guard without first defining the intended dev/test/staging/production policy and confirming the migration/seed principals' required capabilities. No script was executed and no database was connected.

### Outbox publisher review refresh

- The current source review traced producer-bearing services in ProductGovernance, Orders, Payments, Returns, SettlementAdjustment, Disputes, StoreMembership, Merchant, Inventory, Catalog, Pricing, Reviews and CommissionReversal.
- In the reviewed callsites, outbox writes either receive the exact transaction client or inherit a verified active actor/request transaction. `TenantDatabaseContextInterceptor` awaits the full HTTP handler inside `DatabaseService.withActorContext`, so ambient `DatabaseService.db` resolves to the transaction-bound handle; nested stock transactions remain within that outer request transaction.
- No confirmed state/outbox atomicity or actor-context gap was found in this bounded sample. This does not close the repository-wide dynamic/import/callback caller inventory. Generic outbox polling remains disabled; no non-carrier event is marked DISPATCHED.

### PR #182 integration result

- PR #182 was squash-merged to `develop` at `b6a575033f870259efd52e509449a0a0463bdf75`. Its source/test head passed CI #1810 / run `46243674066` with all 10 mandatory jobs green; the later commits were documentation-only. No Actions run was associated with the squash merge commit at the time checked.
- PR #138 remains protected and unmerged. Current source and preservation refs were verified synchronized at `1eab3800d59c07f3c99605ea7c80601d4ffb4129`. Current tree reconciliation found no branch-only test files and no unique safe application source slice; its branch-only migration 0070 conflicts with current develop's split 0070/0076, while its 0074 is weaker than develop's fail-closed migration.

**Next:** complete the all-source direct `pg.Client`/`pg.Pool` constructor scan and operation-to-table tenant predicate matrix. Then prepare one bounded source/test PR only for confirmed target/identity gaps, after defining explicit CLI policy. No DB access, migration, staging write, role/grant/default-ACL/RLS change, worker activation, deployment or release.


## Targeted direct PostgreSQL constructor reconciliation — 29 November 2026

Revalidated the live `develop` tree at `bbe3dcf092a3a0c1ae2bcc723897f7b0a67b8f39` and inspected the operational API entrypoint candidates, package scripts, shared DatabaseService initialization, local UAT scripts and operator CLIs. This is a targeted reconciliation, not an exhaustive source-blob scan: the recursive tree contains 3,144 blobs overall and 308 non-scratch API JS/TS source files outside tests; the constructor search and call-graph pass has not inspected every one of those files. GitHub code-search returned no usable matches, so do not treat it as a negative inventory.

### Confirmed direct connection and policy classes

| Entry point | Direct connection / behavior | Source-level boundary |
|---|---|---|
| `src/common/database/database.service.ts` | Runtime Pool plus a second dev/test bootstrap Pool | Production-like runtime requires verified TLS (system trust or explicit CA), and fails closed on unavailable/unsafe runtime identity. Development/test startup applies migrations and RBAC seed using the development connection and migration lock; the optional CA path is only enabled when configured. |
| `infra/drizzle/migrate-pg.ts` | Pool plus session PoolClient; applies DDL and ledger writes | Requires DATABASE_URL; CA remains optional. Runtime database identity is diagnostic-only (caught failure does not block migration). Advisory lock and per-migration transaction/ledger remain. No purpose-specific environment/database/role approval gate. |
| `infra/drizzle/seed-pg.ts` | PoolClient; RBAC seed writes | Requires DATABASE_URL only; optional CA; system actor is set inside the seed transaction. Standalone `db:seed` bypasses the staging wrapper. |
| `infra/drizzle/seed-catalog.ts` | PoolClient; catalog/product/offer seed writes | Requires DATABASE_URL only; optional CA; system actor and one transaction. Catalog profile defaults to `production`; no exact-target or role gate at this CLI boundary. |
| `infra/drizzle/reset-pg.ts` | Single Client; destructive DROP/pg_partman operations | Strongest boundary: explicit development/test/staging environment, exact database confirmation, separate staging approval, required CA with certificate verification, identity check and transaction. Do not weaken. |
| `src/scripts/bootstrap-issue-token.ts` | Single Client; bootstrap token and audit writes | Explicit environment/operator, production flag, advisory lock and transaction-local bootstrap actor; production-like target requires verified TLS and non-privileged/non-owning identity on the issuing connection. Preserve this purpose-specific contract. |
| `scripts/create-admin-user.ts` | Pool; local admin creation writes | Explicit development/test only, exact local-host allowlist and explicit confirmation; no CA because remote hosts are refused. |
| `scripts/m5-uat-run.ts`, `scripts/m6-uat-run.ts`, `scripts/m6-clean.ts`, `scripts/m6-fix-cart-constraint.ts`, `scripts/m6-restore-admin.ts` | Direct Pool; some UAT/cleanup scripts mutate rows or DDL | Shared `assertLocalUatExecution` requires development/test, explicit `SCS_UAT_CONFIRM=true`, and local DB/API/Redis hosts where supplied. Keep this guard and verify any additional M5/M6 script callsites before broadening claims. |
| `src/scripts/demo-data.ts` | Docker exec to local psql; demo data writes | Explicit development/test plus `SCS_DEMO_SEED_CONFIRM=true`; hard-coded local container/user/database and production-like URL refusal. This is a subprocess connection path, not a node-postgres constructor. |
| `scripts/audit-db-access.ts` | Pool; catalog reads in BEGIN READ ONLY | Audit actor and read-only transaction exist; CA is conditional and no exact-target/role preflight is used. Do not execute against a shared target without the separate approved read-only target guard. |
| `scripts/verify-migration-ledger.mjs` | Pool; SELECT-only ledger check | DATABASE_URL required, CA optional; no exact target/environment/role guard. It is diagnostic/read-only, but should not be treated as target-authenticated. |
| `check-merchant-rbac.ts` | Pool; SELECT-only RBAC diagnostics | CA required, but no explicit environment/database/role preflight or actor context. Manual diagnostic only. |
| `check-staging-users.ts` | Pool; aggregate SELECT-only diagnostics | Purpose-specific exact staging read-only target, role/ownership/TLS checks, BEGIN READ ONLY, audit actor and aggregate-only output are already implemented. |
| `check-staging-merchant-bootstrap.ts` and `verify-staging-bootstrap-target.ts` | Pool/Client; read-only preflight | Reuse the exact staging bootstrap target guard and verified CA TLS. |

### Decisions and safe next step

1. Do not add a single generic guard to all CLI commands. Migration, platform RBAC seed, catalog seed, local reset, bootstrap-token issuance, read-only audit and manual UAT have different legitimate environment and privilege requirements.
2. Before changing `migrate-pg.ts`, define supported invocation modes for local development/test, disposable CI, staging and production; specify which exact target confirmation, migration principal capabilities and TLS policy are mandatory for each. The current package scripts include `db:migrate`, `db:migrate:ci`, standalone `db:seed`, `db:seed:catalog`, `db:seed:catalog:demo`, `db:bootstrap:staging`, `db:reset` and `db:audit-access`; wrappers must not be mistaken for guarantees on the standalone commands.
3. Keep the standalone seed/migration findings classified as assurance gaps, not proof of an unsafe live connection. No DB connection or script was executed.
4. Continue the remaining non-test API source scan for indirect factories, `pg.Client`/`pg.Pool` aliases, `psql`/Docker subprocesses and dynamic connection creation. Current direct-callsite list is a verified sample, not an exhaustive inventory.
5. The table/operation/tenant-predicate matrix remains a separate unfinished workstream. Existing domain classifications and the 53-file candidate set are not proof that every query predicate, transaction boundary and nested caller has been reconciled.
6. PR #138 remains OPEN/DRAFT/UNMERGED and preserved. Do not merge wholesale or reimplement code already on develop. No database, staging, migration, seed, reset, grant/default-ACL/RLS, deployment, provider or worker action was performed.


## Tenant query / actor-context review — bounded controller and service pass, 29 November 2026

### Confirmed gap fixed in this change set

The route `POST /shipments/:id/rts` in `ShipmentOperationsController` has no class-wide tenant interceptor. Its privileged LOST-special-case branch previously performed a direct `shipments.findFirst({ id })` using `DatabaseService.db` before entering any caller actor context and before verifying the shipment → store → order relationship. The later OrdersService transition had its own authorization, but that did not make the preliminary controller query safe or actor-scoped.

The lookup now runs inside `withCallerDatabaseContext(user, ...)`, and calls `assertShipmentAccessible(current, caller)` before the LOST discriminator can select the atomic admin transition. A missing shipment returns 404; a broken/cross-store relationship or tenant authorization failure prevents the special transition. Regression tests assert the user actor and active organization are bound and that a failed ownership assertion prevents the privileged transition.

### Controller/service scope map reviewed

| Surface | Actor boundary observed | Data/transaction boundary notes |
|---|---|---|
| Admin | Method-level tenant interceptor on normal admin data routes; exceptional routes `reviewOrgUpdateRequest`, `productMediaPreviews`, and admin product updates use explicit service/CatalogService user actor scopes | Platform-wide reads are intentional only behind admin permission gates. Service-specific contexts must remain in place where external notifications or object storage occur after DB work. |
| Analytics | Controller-level tenant interceptor | User/event analytics writes and reads inherit the request actor scope. |
| Catalog and taxonomy | Explicit method interceptors for normal CRUD; product detail/update/delete routes create explicit user scopes around ownership checks and service writes | Product → variant → store ownership is derived from persisted relationships; public/global catalog rows use explicit null-store/global semantics. |
| Catalog offers and catalog requests | Controller-level tenant interceptor | Store/product/offer ownership assertions are layered with the request actor scope. |
| Catalog imports | Read endpoints use method-level interceptor; upload/execute/retry service paths explicitly use user and audit actors | Preview cache is non-DB; execute phases split DB scopes around planner/executor and audit work. |
| Identity organizations | Controller-level tenant interceptor | Org membership and role operations inherit caller scope. |
| Identity profile | Method-level interceptors on profile/device/favorites/supplier/session data routes; credential setup/change routes are separate identity operations | Authentication/account-linking routes use identity-specific auth context, not a generic tenant interceptor. Full identity-service method inventory remains outside this bounded matrix. |
| Inventory | Controller-level tenant interceptor | Store/org/member checks derive store ownership; warehouse/variant/inventory relationships are validated before writes; stock row locks and movement rows share transaction clients. |
| Merchant and store membership | Merchant routes use method-level interceptors; document presign service methods create short user scopes; store membership controller uses controller-level interceptor | Store → org and membership are checked; object-storage URL generation stays outside DB actor transactions. |
| Notifications | Controller-level tenant interceptor | User-owned notifications/preferences/device tokens are scoped by request actor. |
| Operations controls | No blanket interceptor; OpsControl/Pilot services create user, audit, policy-system or worker scopes per operation | Worker lease/monitor paths are distinct from human admin paths. |
| Cart and orders | Cart controller uses controller-level interceptor. Orders routes use method-level interceptor where present; checkout/reject/cancel and several transition paths establish user actor scopes in OrdersService | Cart ownership is by authenticated buyer; order access derives buyer/store/order relationships. Checkout writes order, items, financials, payment/outbox and cart conversion in one transaction. Carrier/provider work is outside DB transaction. |
| Payments | Method-level interceptor on payment routes plus PaymentsService user/worker actor helpers | Payment/refund/proof intents are linked through payment → order; provider/object-storage I/O is separated from short actor transactions; transaction clients are passed to atomic event/outbox writes. |
| Pricing and promotions | Controller-level tenant interceptor | Price lists/tiers and promotions derive store ownership and require store membership; shared/global promotion resolution is a distinct read path. |
| Returns and reconciliation | Returns controller-level tenant interceptor | Return request ownership derives from buyer/order; return/payment/inventory/financial writes are transaction-bound. Settlement adjustment org scope is derived from sub-order → store → org, with caller org treated only as an assertion. |
| Reviews and disputes | Controller-level tenant interceptor | Order ownership/store membership is checked for merchant-sensitive review reads; disputes/conversations derive participants from persisted order/dispute relationships. |
| Carrier admin | No controller interceptor; credential/configuration services create user actor scopes, and recovery controller methods create explicit user scopes | Credentials and configurations are org-owned; configuration → credential and optional store → org are cross-checked. |
| Carrier webhook | No user interceptor; credential resolution and event processing use dedicated worker actor contexts bound to the credential organization | Unscoped credential resolution is limited to the named webhook system/worker identity; tenant credential reads require org-bound worker context. |
| Shipment operations | Mixed: create/labels/list use method interceptor; cancel/tracking/detail use explicit caller helper; all eight exception/retry/RTS/return service routes now wrap the full OrdersService DB operation in explicit caller actor context | LOST lookup and privileged transition share one scope; merchant active membership is checked in the OrdersService shipment ownership helper. Shipment and order store IDs must match before tenant bypass; shipment/outbox creation and label queue writes share transactions. |
| Shipping methods/zones | Controller-level tenant interceptor | Store ownership is checked against active organization and store membership before writes. |
| Bootstrap | Dedicated bootstrap workflow/actor, not user tenant interceptor | Must retain its purpose-specific authorization and identity rules. |

### Operation-to-table ownership matrix (reviewed domains)

| Data family | Authoritative ownership chain / predicate | Mutation transaction expectations |
|---|---|---|
| Organizations and memberships | `organization_members.user_id + org_id + status=ACTIVE`; active org claim is an assertion, not a substitute for membership | Membership and role mutations use caller actor scope and atomic membership/role writes. |
| Stores, warehouses, store members | `stores.id → stores.org_id`; warehouse `store_id → stores.id`; store membership `store_id + user_id + ACTIVE` | Store creation + initial owner membership + outbox event are atomic; warehouse/store changes must remain actor-scoped. |
| Catalog products and variants | Product `store_id` (or explicit NULL for global catalog); variant → product → store; offers must agree on product/store/variant | Product/variant governance and attribute writes use scoped actor context; bulk import writes use transaction-aware executor and actor context. |
| Inventory | Inventory item → warehouse → store and variant → product → store; both sides must resolve to the same store for transfer | Quantity changes, row locks and stock movement ledger writes share one transaction; do not split inventory update from movement insert. |
| Cart and checkout | Cart `user_id` must equal authenticated buyer; cart line variant/product/store/offer relationships are resolved server-side | Checkout transaction includes master/sub-orders, items, financial snapshots, payment records/events, status history, outbox and cart conversion. |
| Orders and fulfillment | Order buyer ownership or order → store → org membership; shipment → store and shipment → order must point to the same store | Status compare-and-set, stock settlement, history and outbox writes share transaction clients; provider HTTP calls are outside the DB scope. |
| Payments, refunds and settlements | Payment → order; refund → payment record → order; settlement adjustment org derived from sub-order → store → org | Payment state/event/outbox writes and refund state changes are transaction-bound; provider execution remains gated and separate. |
| Returns, disputes and reviews | Return → sub-order; dispute/conversation participants → persisted order/dispute; review access → order/store membership | State transitions and event/financial/inventory effects are transactional; no client-supplied org/store ID is authoritative. |
| Shipping credentials/configuration | Credential `org_id`; config `org_id` must match credential and optional store `org_id` | Config writes and credential ownership checks remain in the same org-scoped user context. |
| Platform-global/reference data | Explicitly global rows use `store_id IS NULL` or platform role permissions; global admin operations require explicit permission | Global catalog/reference reads must not accidentally broaden merchant write authority. |

This is a bounded source review of the principal HTTP/controller and service paths above, not a claim that every SQL statement, dynamic query, raw SQL fragment, worker callsite, migration policy or direct PostgreSQL constructor in all 3,144 repository blobs has been exhaustively proven safe. The remaining follow-up is a machine-assisted full query/caller inventory with per-operation test evidence; do not infer that every row-level predicate has been formally verified solely from this table.

### Validation and release boundary

- Added unit coverage for the previously unscoped LOST RTS discriminator query and cross-tenant fail-closed behavior.
- The source change is isolated on `fix/shipment-rts-actor-scope` and will be validated by one PR CI run; no staging-release workflow is requested or authorized.
- No database was connected to; no migrations, seeds, resets, role/grant/default-ACL/RLS changes, deployment, provider calls or worker activation occurred.
- PR #138 remains OPEN/DRAFT/UNMERGED and preserved; do not merge it wholesale.


## Shipment state-route actor-scope completion — 29 November 2026

A deeper pass through the delegated `OrdersService` methods found that the gap was broader than the LOST discriminator read: the shipment operations controller has no class-wide interceptor, and the following controller routes delegated to DB-backed service methods without establishing a request actor scope:

- `POST /shipments/:id/exception` → `reportShipmentException`
- `POST /shipments/:id/retry` → `authorizeShipmentRetry`
- `POST /shipments/:id/rts` → `requestRTS` and the privileged LOST `requestAndApproveLostRTS` path
- `POST /shipments/:id/rts/approve` → `approveRTS`
- `POST /shipments/:id/rts/reject` → `rejectRTS`
- `POST /shipments/:id/rts/complete` → `completeRTS`
- `GET /shipments/:id/return-eligibility` → `getReturnEligibility`
- `POST /shipments/:id/return` → `recordReturn`

All eight routes now execute their complete DB-only OrdersService operation inside `withCallerDatabaseContext(user, ...)`. The LOST pre-read and the follow-on privileged transition share the same actor scope. The OrdersService shipment authorization helper now additionally calls `assertActiveOrgMembership` for merchant callers after verifying store ownership, while preserving the assigned-driver check and platform-role bypass. This ensures a stale `activeOrg` JWT claim alone cannot authorize a merchant shipment operation. The other shipment operations paths already used method-level tenant interceptors or explicit caller scopes, with external carrier/object-storage calls deliberately kept outside DB actor transactions.

Regression coverage now includes: explicit caller actor binding; incomplete caller rejection; LOST lookup and transition under the same actor scope; cross-tenant rejection before the privileged LOST transition; actor-scope wrapping for all seven other delegated route paths; and fail-closed merchant membership validation in the OrdersService ownership helper.

This remains a bounded remediation of the shipment operations surface. The larger repository-wide SQL/worker/call-graph inventory is still not proven exhaustive, and no live DB or staging operation was performed.


## Shipment state-route actor-scope completion — 29 November 2026

A deeper pass through the delegated `OrdersService` methods found that the gap was broader than the LOST discriminator read: the shipment operations controller has no class-wide interceptor, and the following controller routes delegated to DB-backed service methods without establishing a request actor scope:

- `POST /shipments/:id/exception` → `reportShipmentException`
- `POST /shipments/:id/retry` → `authorizeShipmentRetry`
- `POST /shipments/:id/rts` → `requestRTS` and the privileged LOST `requestAndApproveLostRTS` path
- `POST /shipments/:id/rts/approve` → `approveRTS`
- `POST /shipments/:id/rts/reject` → `rejectRTS`
- `POST /shipments/:id/rts/complete` → `completeRTS`
- `GET /shipments/:id/return-eligibility` → `getReturnEligibility`
- `POST /shipments/:id/return` → `recordReturn`

All eight routes now execute their complete DB-only OrdersService operation inside `withCallerDatabaseContext(user, ...)`. The LOST pre-read and the follow-on privileged transition share the same actor scope. The OrdersService shipment authorization helper now additionally calls `assertActiveOrgMembership` for merchant callers after verifying store ownership, while preserving the assigned-driver check and platform-role bypass. This ensures a stale `activeOrg` JWT claim alone cannot authorize a merchant shipment operation. The other shipment operations paths already used method-level tenant interceptors or explicit caller scopes, with external carrier/object-storage calls deliberately kept outside DB actor transactions.

Regression coverage includes explicit caller actor binding; incomplete caller rejection; LOST lookup and transition under the same actor scope; cross-tenant rejection before the privileged LOST transition; actor-scope wrapping for all seven other delegated route paths; and fail-closed merchant membership validation in the OrdersService ownership helper.

This remains a bounded remediation of the shipment operations surface. The larger repository-wide SQL/worker/call-graph inventory is still not proven exhaustive, and no live DB or staging operation was performed.


## Legacy Docker/psql seed entrypoint disposition — 29 November 2026

The remaining API scripts pass found `apps/api/src/scripts/seed.ts`, a legacy role/permission seeder that executed `docker exec scs-postgres psql` directly. It was no longer the package's supported `db:seed` entrypoint (which maps to `infra/drizzle/seed-pg.ts`), and it had no explicit environment/confirmation guard or protection against an externally selected Docker context. The legacy file is now a fail-closed compatibility stub that tells operators to use `pnpm --filter @scs/api db:seed`; it cannot invoke Docker or write to a database. The current supported seed CLI remains separately classified with its target/role/TLS policy gap, and no database or seed command was executed.


## Legacy migration harness and staging release contract — 29 November 2026

- Found root-level `b1-migration-test.js`: an unguarded duplicate harness that connects to localhost:15432 and drops/recreates `mig_fresh` and `mig_existing`. It had no explicit environment or disposable-target confirmation and was not a package-script entrypoint. Retired it as a fail-closed stub. The maintained `apps/api/b1-migration-test.js` and `apps/api/p311-migration-verify.js` both require `SCS_ENVIRONMENT=development|test` and `SCS_UAT_CONFIRM=true`; their connections are hard-coded to localhost test ports.
- `apps/api/infra/pg-proxy.ts` is a development TCP bridge, not a node-postgres client. It binds only to `127.0.0.1` and tunnels to the named Docker container through `docker exec`; do not expose or bind it to non-loopback interfaces.
- Reviewed `.github/workflows/release.yml`: the staging DB step passes `NODE_ENV=staging`, `DATABASE_URL`, and a temporary `PGSSLROOTCERT`, then runs `db:migrate`, `db:seed`, and the read-only ledger verifier. It does not currently pass the purpose-specific `SCS_ENVIRONMENT`, exact expected staging database name, or explicit CLI approval variables used by the dedicated bootstrap/read-only guards. The reusable staging release job remains disabled by the existing `false && ...` safety hold. Do not retrofit a generic guard into migration/seed CLIs until the release workflow contract and intended migration principal capabilities are defined together.
- Therefore, standalone `migrate-pg.ts`, `seed-pg.ts`, and `seed-catalog.ts` remain policy/target assurance gaps. No DB connection or release was run; no live database was changed.


## Final PR #183 remediation and verification — 29 November 2026

The bounded shipment controller review initially isolated the LOST RTS branch, but the subsequent full call-chain pass established that the defect affected all eight shipment exception/retry/RTS/return routes: this controller has no class-level tenant interceptor, and those handlers delegated database-backed OrdersService work without establishing the caller actor context. The final PR correction supersedes the earlier narrower note above.

- Wrapped the complete database-backed service call for all eight routes in `withCallerDatabaseContext(user, ...)`: report exception, authorize retry, request RTS (including LOST discriminator and privileged transition in the same scope), approve RTS, reject RTS, complete RTS, return eligibility, and record return.
- Hardened `OrdersService.assertShipmentAccessibleForException` so merchant access requires both persisted shipment/order/store same-store lineage and an active membership in the store's organization. A JWT `activeOrg` claim alone is not membership proof. Driver assignment remains separately enforced; privileged platform roles retain the intended explicit bypass.
- Regression coverage now asserts actor context across delegated routes, fail-closed LOST cross-tenant handling, and denial for missing/inactive merchant membership. The existing inventory-return test fixture was updated for the membership lookup.
- Retired two unsafe legacy utilities as fail-closed compatibility stubs: `apps/api/src/scripts/seed.ts` (old direct `docker exec psql` RBAC seed, distinct from supported `db:seed`) and root `b1-migration-test.js` (unguarded local migration harness that dropped named databases). No Docker, psql, seed, or migration command was run.

**Merged:** PR #183, `fix(security): scope shipment routes and retire legacy seeder`, merged 2026-11-29 10:54:29Z into `develop`. Merge commit: `7a72353d54ecde8affd9edb1d68c8db64e749357`. PR changed 8 files (+352/-439).

**CI evidence:** PR-head run [46253300000](https://github.com/nabeel2323/scs-platform/actions/runs/46253300000) completed SUCCESS for head `29725d3963fad45da4119f49672c0470d6c76c20`; all 10 mandatory jobs passed. The post-merge develop run [46254596601](https://github.com/nabeel2323/scs-platform/actions/runs/46254596601) completed SUCCESS on the exact merge commit `7a72353d54ecde8affd9edb1d68c8db64e749357`; all 10 mandatory jobs passed. k6 smoke and Trigger Staging Release were SKIPPED in both runs, not passed or executed.

The audit's operation-to-table matrix is a bounded architecture/ownership crosswalk, not a formally exhaustive per-query predicate proof. Continue the repository-wide raw query/caller inventory and direct PostgreSQL factory/subprocess scan. Do not treat green CI as staging authorization. No database connection, migration, seed, reset, release, deployment, provider call or worker activation occurred in this work.


## Additional direct/subprocess target finding — demo-data Docker context, 29 November 2026

The repository-wide targeted entrypoint pass found `apps/api/src/scripts/demo-data.ts`, invoked by package script `db:demo`. It performs many writes through `docker exec scs-postgres psql`. Its previous gate required a development/test label and `SCS_DEMO_SEED_CONFIRM=true`, and blocked a short list of production-like URL substrings; however, the script did not use `DATABASE_URL` for the actual connection and did not constrain the active Docker daemon/context. A remote Docker context could therefore target a remote container despite the nominal local environment label.

The script now calls the shared local UAT guard and resolves the active Docker endpoint without connecting to the daemon: explicit `DOCKER_CONTEXT` is inspected when set (it takes precedence over `DOCKER_HOST`); otherwise `DOCKER_HOST` overrides the selected context endpoint. Only local Unix sockets, Windows named pipes, and loopback TCP endpoints are accepted. It also requires both `SCS_UAT_CONFIRM=true` and the existing `SCS_DEMO_SEED_CONFIRM=true`. Remote SSH/TCP contexts, unsupported protocols and malformed endpoints fail closed. Unit tests cover local endpoint forms and remote/unsupported endpoints. No Docker or psql command was executed.

The targeted non-test CLI inventory now classifies these remaining policies:
- Purpose-guarded staging bootstrap utilities and staging read-only preflight: exact environment/database/approval/role/TLS checks; keep their separate policies.
- `reset-pg.ts`: exact database and destructive confirmation, separate staging approval, required verified CA; do not weaken.
- `create-admin-user.ts`, M5/M6 UAT and migration verification harnesses: explicit development/test and confirmation gates; local host restrictions where the shared local UAT helper is used.
- `migrate-pg.ts`, `seed-pg.ts`, `seed-catalog.ts`, `audit-db-access.ts`, and `verify-migration-ledger.mjs`: remain distinct policy/target assurance gaps (migration identity diagnostics non-fatal; seed target guard absent; audit/ledger checks read-only but no exact target gate and CA optional). Do not change these until supported local/CI/staging/production invocation policy and migration principal capabilities are designed together.
- Legacy `apps/api/src/scripts/seed.ts` and root `b1-migration-test.js` have already been retired as fail-closed stubs in PR #183. The separate API `b1-migration-test.js` and `p311-migration-verify.js` are explicitly limited to confirmed development/test harness use.

This is a targeted CLI/subprocess entrypoint pass, not yet a formally exhaustive static call graph for every indirect database factory or raw SQL query in all packages. Continue inventorying imports/aliases and runtime database callsites; do not connect to any database to validate this source-only audit.


## Additional legacy Docker entrypoint hardening — reset, migrate and proxy, 29 November 2026

The package manifest confirms `db:reset` invokes `infra/drizzle/reset.ts`, not the separate `reset-pg.ts` whose target/TLS guard was described in the earlier entrypoint matrix. The Docker reset script previously dropped all public tables and enum types without an environment label, local Docker target check, or destructive confirmation. This was a concrete guard bypass in the package's actual reset command.

The current `db:reset` path now requires `SCS_ENVIRONMENT=development|test`, `SCS_UAT_CONFIRM=true`, an active local Docker endpoint, and the exact destructive token `SCS_DB_RESET_CONFIRM=DROP:<environment>:scs_platform`. It fails before the first `docker exec` if any check fails. The separate `reset-pg.ts` policy remains intact and is not weakened.

Two additional legacy local Docker paths were guarded in the same grouped change:
- `infra/drizzle/migrate.ts` (not the package's current `db:migrate` mapping, which is `migrate-pg.ts`) now requires the local development/test UAT guard, local Docker endpoint, and exact `SCS_LOCAL_MIGRATION_CONFIRM=APPLY:<environment>:scs_platform` before its first Docker/psql operation.
- `infra/pg-proxy.ts` (`dev:proxy`) now requires explicit development/test UAT confirmation and a local Docker endpoint before binding its loopback TCP listener.

The shared `getActiveDockerEndpoint()` inspects Docker context metadata without connecting to the daemon, honors Docker CLI precedence (`DOCKER_CONTEXT` over `DOCKER_HOST`), and feeds the same strict local endpoint validator. `db:demo` uses this shared resolver and requires both UAT and demo-specific confirmations. Tests exercise accepted local Unix socket/npipe/loopback TCP endpoint forms and reject remote or malformed endpoint values.

No Docker daemon, psql, PostgreSQL connection, migration, seed, reset or proxy was executed during this audit. The guard code is source-only and will be checked by one consolidated PR CI run.


## Additional manual RBAC and P12 probes — target policy closure, 29 November 2026

- `apps/api/check-merchant-rbac.ts` was a direct PostgreSQL read-only diagnostic requiring a CA but without exact staging target authorization or a read-only transaction. It now uses the same purpose-specific `assertStagingReadOnlyAuditTarget` and audit actor helper as the staging aggregate audit, runs its role/permission queries inside `BEGIN READ ONLY`, and commits/rolls back safely. It is a staging-only diagnostic now; the exact staging database and approval variables are required before the connection is allowed to query.
- `apps/api/_p12_d01_leak_check.js` and `_p12_d01_verify.js` were obsolete one-off probes with hard-coded localhost PostgreSQL endpoints; they performed inserts/deletes and HTTP requests without a disposable-target confirmation. They are retired as fail-closed stubs and point to the maintained P12 integration tests `p12-defect-01-idor-remediation.postgres.spec.ts` and `p12-independent-runtime-verification.postgres.spec.ts`. No test database was touched.

### Remaining direct PostgreSQL assurance differences

- `migrate-pg.ts`: identity query failures are still advisory/non-fatal and TLS CA remains optional. This is not changed until the supported local/CI/staging/production migration principal policy is explicit.
- `seed-pg.ts` and `seed-catalog.ts`: direct seed CLIs still lack the exact target/role preflight and allow optional CA; their operator actor context does not authenticate the target. Keep distinct seed-purpose policy design pending.
- `audit-db-access.ts` and `verify-migration-ledger.mjs`: read-only operations but no exact target/role approval gate; CA optional. The release workflow currently invokes the ledger verifier in staging without supplying the dedicated read-only target variables, so changing it blindly would break the existing (disabled) release contract.
- `check-staging-users.ts`, `check-staging-merchant-bootstrap.ts`, `verify-staging-bootstrap-target.ts`, and staging bootstrap CLIs use purpose-specific target/TLS guards.
- `bootstrap-issue-token.ts` has explicit environment, production confirmation, TLS and database-role checks.

These remaining gaps are policy/target assurance differences; no connection was made to confirm any live target. No migrations, seed/reset, role grants/default ACL/RLS, staging release, provider or worker action was performed.


## PR #184 final merge and validation — 29 November 2026

- PR #184 `fix(db): guard local Docker database tools` merged to develop at 2026-11-29 11:44:21Z; squash merge commit `18ea04dfee43d69f33a86db7004c04676b70ce6e`.
- Final PR CI run [46257142187](https://github.com/nabeel2323/scs-platform/actions/runs/46257142187) completed SUCCESS on exact PR head `becef48b63db94403a8fcb24c93f1550b46956e4`. All 10 mandatory jobs passed: lint/typecheck, mobile, boundary lint, integration, unit/coverage, web/admin, migration full apply, contract/codegen, build, and container build/smoke. k6 smoke and Trigger Staging Release were SKIPPED.
- Post-merge develop run [46258717324](https://github.com/nabeel2323/scs-platform/actions/runs/46258717324) was queued on exact merge commit at the time of this checkpoint; confirm its final status before claiming merge-commit CI success.
- GitHub PR preview deploy comments from Vercel reported deployment rate-limit failures (`api-deployments-free-per-day`, over 100 daily deployments) for the web/admin preview projects. These were failed preview attempts, not staging or production deployments; no release job ran.
- PR #138 remains OPEN/DRAFT/UNMERGED at `1eab3800d59c07f3c99605ea7c80601d4ffb4129`; preservation ref remains synchronized at the same SHA. Do not merge it wholesale.
- All source-level local Docker protections and P12 retirement are merged. Remaining purpose-policy gaps for `migrate-pg.ts`, `seed-pg.ts`, `seed-catalog.ts`, `audit-db-access.ts`, and `verify-migration-ledger.mjs` remain documented and must be designed against release workflow and migration/seed principal capabilities before implementation.
- No database connection, Docker daemon, psql, migration, seed, reset, role/grant/default-ACL/RLS change, deployment, provider call or worker activation was performed.


## Full API direct-connection source scan and P12 legacy retirement — 29 November 2026

### Scan coverage

- Enumerated the current `develop` tree at `d2c447ea23c5a9d515190b7a5b23b4ad8d7a4f5d` and inspected all **305** non-scratch, non-test `apps/api` JavaScript/TypeScript source files (`.ts/.js/.mjs/.cjs`). Every blob fetch in the 305-file pass succeeded.
- Scanned for direct `pg` imports/requires, `new Pool`/`new Client` construction, psql subprocesses and child-process execution. This is a source-pattern inventory, not an AST proof: indirect factories, dynamic imports, package internals, generated files and non-API workspaces are outside this pass.

### Direct connection and subprocess inventory

| Entry point family | Files / observed contract | Disposition |
|---|---|---|
| Runtime API | `src/common/database/database.service.ts` (runtime pool and dev/test bootstrap pool) | Retain runtime identity/TLS safeguards; dev/test bootstrap path is separate. |
| Migration / seed | `infra/drizzle/migrate-pg.ts`, `seed-pg.ts`, `seed-catalog.ts` | Open policy-dependent assurance gaps remain. No generic guard added; require environment-specific target, approval, TLS and purpose-specific principal policy before changes. |
| Local Docker migration/reset | `infra/drizzle/migrate.ts`, `reset.ts` | Local-only Docker endpoint, explicit development/test and confirmation guards are present; reset requires exact destructive token. |
| Staging bootstrap | `bootstrap-staging-{platform,merchant,rbac,staff,store}.ts` | Dedicated exact staging target, approval, verified CA TLS and bootstrap actor helper; preserve separate bootstrap contract. |
| Staging diagnostics | `check-staging-users.ts`, `check-staging-merchant-bootstrap.ts`, `verify-staging-bootstrap-target.ts` | Purpose-specific read-only or bootstrap preflight helpers present. |
| Read-only audit | `scripts/audit-db-access.ts`, `scripts/verify-migration-ledger.mjs` | Remain open: audit is transaction READ ONLY but lacks exact target/approval and mandatory CA; ledger verifier remains SELECT-only but lacks exact target/approval and mandatory CA. Release workflow contract must be changed with verifier, not script alone. |
| RBAC diagnostic | `check-merchant-rbac.ts` | Updated by PR #184 to use the staging read-only target/role/TLS policy; retain. |
| Local admin / bootstrap token | `scripts/create-admin-user.ts`, `src/scripts/bootstrap-issue-token.ts` | Local admin creation has development/test and local-host confirmation; bootstrap-token issuance has its own explicit environment, TLS and role checks, with exact staging DB approval still a separate policy follow-up. |
| M5/M6 UAT and diagnostic tools | `scripts/m5-roundtrip-check.ts`, `m5-uat-run.ts`, `m5-uat-verification.ts`, `m6-clean.ts`, `m6-diag.ts`, `m6-fix-cart-constraint.ts`, `m6-get-otp.ts`, `m6-restore-admin.ts`, `m6-uat-run.ts`, `m6.1-inventory-concurrency.ts`, `m6.1-security-regression.ts` | Each direct Pool entrypoint inspected uses `assertLocalUatExecution` with explicit development/test and local target checks. Do not execute these during source audit. |
| Disposable migration tests | `b1-migration-test.js`, `p311-migration-verify.js` | Explicit development/test and `SCS_UAT_CONFIRM=true`; fixed localhost endpoints and named disposable DBs. They can drop only their named local disposable DBs after confirmation. |
| Demo data | `src/scripts/demo-data.ts` | Docker/psql path is restricted to local development/test, local Docker context and explicit demo confirmation. |
| Historical P12 probes | `_p12_d01_rv.js`, `_p12_rc_http.js` | Newly retired as fail-closed stubs in this change set. They hard-coded local DB connection details and seeded organizations/users/orders/payments/refunds without the current UAT target guard. No package scripts referenced them; no test execution is needed or authorized. |
| Other legacy probes | `_p12_d01_leak_check.js`, `_p12_d01_verify.js`, `seed.ts` | Already retired/guarded by PR #184 / PR #183; keep compatibility stubs rather than reactivating them. |

### Result and remaining boundary

- The 305-file API source-pattern scan found no additional direct `pg.Pool`/`pg.Client` constructor families beyond the paths listed above; the remaining matches in domain source were regex false positives such as `RegExp.exec` and `pg` timestamp parser names.
- Two previously overlooked historical P12 database probes were unsafe to invoke directly despite being absent from package scripts. They are replaced with fail-closed compatibility stubs in this branch; their hard-coded DB connection and data-seeding logic is removed from the active source tree.
- This closes the bounded direct-constructor inventory for non-test API JS/TS source patterns, not all possible dynamic connection creation in every workspace. The purpose-specific migration/seed/audit policy gaps in `G-002-CLI-TARGET-POLICY-2026-11-29.md` remain open by design until exact release principal grants and workflow configuration are available.
- No DB connection, Docker command, psql, migration, seed, reset, staging operation, provider call or worker activation was performed. CI will run once on the grouped PR; no staging-release workflow is dispatched.


## Service-level tenant-context inventory — 53 API module services, 29 November 2026

### Coverage and method

Enumerated and fetched all 53 `apps/api/src/modules/**.service.ts` files in the current API module tree. The pass recorded query/transaction markers, explicit actor-context helpers, ownership helper calls and external-I/O markers, then compared the principal service families with their controllers and the opt-in `TenantDatabaseContextInterceptor`. This is a structural inventory and targeted call-path review; it is not a formal AST-derived proof of every query predicate or every non-HTTP caller.

The interceptor is explicitly **not global**. It must be attached at the reviewed controller or method boundary. It validates JWT identity and revalidates a non-null active organization membership inside the same transaction, then awaits the full handler. Services with no local `withActorContext` call rely on this upstream request scope or on a caller's existing actor scope; that reliance must be preserved when moving service calls to jobs, workers, events or other controllers.

### Service family findings

- Explicit actor-context ownership is present in key service families including Catalog, Catalog Import/Excel Executor, Identity, Merchant, Audit, Orders, Payments, Operations controls/monitor/worker lease, Carrier Configurations/Credentials/Reconciliation, Catalog Search and Bootstrap. These contexts are operation-specific (user, worker, audit, system or bootstrap); do not replace them with a generic system actor.
- Request-scoped service families rely primarily on controller-level interceptors: Analytics, Inventory, Cart, Returns, Reviews/Disputes, Pricing, Promotions, Store Membership, Notifications and the reviewed database-only admin/catalog/shipping routes. Their service methods are not independently actor-safe when called outside those boundaries.
- Catalog import parser/planner/resolver/validator helpers and carrier credential cryptography/webhook helpers include non-database or planning logic. They should remain outside DB actor transactions unless they enter a dedicated executor/credential-resolution scope.
- Transaction-bearing Returns, Settlement Adjustment, Commission Reversal, Reconciliation, Disputes, Inventory, Product Governance and Orders paths rely on an upstream request/actor scope or an explicit caller-supplied transaction client. Their row mutations, ledger movements, status history and outbox inserts must remain in the same transaction; external provider/object-storage/notification work must remain outside the short DB transaction.
- Analytics HTTP tracking derives `userId` and `orgId` from the verified JWT in the controller, not from request-body fields. The arbitrary `properties` object is telemetry payload only and is not used as an authorization predicate.
- Promotions' active/nearby listing paths intentionally expose active offer projections across stores; merchant write/update paths validate store/org/member ownership. Preserve that public/read vs merchant-mutation distinction.
- The Shipment Operations LOST RTS fix is now confirmed on develop: the controller keeps both the discriminator read and the complete delegated OrdersService state transition inside one `withCallerDatabaseContext` scope, and validates shipment → store → order same-store lineage before dispatch. The OrdersService method itself is deliberately not independently wrapped because the controller owns the complete actor scope; do not call it from an unscoped path.

### Required preservation rules

1. Any new HTTP route that uses these services must either attach the reviewed interceptor for the entire DB-only handler or explicitly scope each database phase; do not assume a global interceptor exists.
2. Any worker/event/job caller must supply the dedicated worker/system context and verified tenant ID; never reuse a user context or an unscoped null-org worker.
3. External carrier/provider, object-storage and notification I/O must not be awaited inside a transaction-bound actor scope unless the operation's contract explicitly requires it. Keep database state/outbox writes atomic and perform network work after commit.
4. A service that accepts a caller or tenant identifier must derive authoritative store/org/order ownership from persisted relationships. Client-provided store/org IDs are assertions or filters only, never the sole authorization source.
5. This review did not inspect every method body in all 53 services for every branch or every SQL predicate. It does not close the remaining full query/caller inventory or CLI target policy findings.

### Remaining G-002 closure conditions

The direct API source-pattern inventory is complete for the bounded set of 305 non-test API JS/TS files; the 53 service-family inventory now records actor-scope dependencies. The remaining database CLI policy gaps are still open: `migrate-pg.ts`, `seed-pg.ts`, `seed-catalog.ts`, `audit-db-access.ts`, `verify-migration-ledger.mjs`, and staging exact-target confirmation for bootstrap-token issuance. The release workflow currently supplies only `STAGING_DATABASE_URL` and `STAGING_PGSSLROOTCERT_PEM` for migration/seed/ledger operations; it does not supply the purpose-specific target/approval/role contract. Do not invent the actual Supabase database name, role identities, grants or environment variable values. No live DB role/privilege check or migration/seed was performed.


## Read-only audit CLI policy enforcement — 29 November 2026

- Hardened `apps/api/scripts/audit-db-access.ts`: it now rejects missing/wrong staging environment, exact target database, approval token, DATABASE_URL or CA certificate before opening a connection. CA TLS is mandatory with certificate verification.
- After connect, it invokes the existing tested `assertStagingReadOnlyAuditTarget` preflight, which validates the actual connected database, session/effective identity, role flags, public schema/table ownership and verified TLS. The audit then starts `BEGIN READ ONLY` and establishes the dedicated audit actor context before inspection.
- Updated manual `.github/workflows/db-access-audit.yml` to pass `SCS_STAGING_READ_ONLY_AUDIT_DATABASE` and `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL` from the protected staging environment variables and validate them before invoking the script. Missing/mismatched values stop before any database connection.
- Required staging environment configuration: `SCS_STAGING_READ_ONLY_AUDIT_DATABASE` must equal the actual staging `current_database()`; `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL` must equal `I_APPROVE_STAGING_READ_ONLY_AUDIT:<actual-database-name>`. These values have not been inferred or configured by this change.
- Existing `staging-read-only-audit-safety.spec.ts` covers target, approval, identity, TLS and actor-context behavior. The PR CI run validates integration; no staging workflow was dispatched and no database connection was made.
- Remaining gaps: `migrate-pg.ts`, `seed-pg.ts`, `seed-catalog.ts`, and `verify-migration-ledger.mjs` (which is coupled to the mutating release workflow) remain policy-dependent. Do not harden the ledger verifier alone or enable the release path before the migration/seed principal contracts are established.


## PR #186 merge status — 29 November 2026

PR #186 was squash-merged to `develop` at `bbb41230d5c1722f727cb67214f3a295a7b4da56`. Its CI run `46274133882` passed all 10 mandatory jobs on PR head `7584649a8830bfdf00764b9161027e73de13f8b2`; k6 and staging release were skipped. No post-merge run was returned for the merge commit at the time checked.

The read-only audit CLI and manual workflow now require the exact staging target/approval and mandatory verified CA before opening a connection. The protected staging variables remain unconfigured/unverified; the workflow was not dispatched and no database was connected. This closes only the audit CLI code-path gap, not the remaining migration/seed/ledger/bootstrap policy. PR #138 remains open/draft/unmerged.


## Migration-ledger verifier exact target and transaction-bound read-only scope — 29 November 2026

The current follow-up branch `fix/g002-readonly-ledger-target-guard` hardens `apps/api/scripts/verify-migration-ledger.mjs`:

- Requires explicit `SCS_ENVIRONMENT`; only staging or test is accepted. Production, development, and unspecified environments are denied by this release-only verifier.
- Staging requires the already-established `SCS_STAGING_READ_ONLY_AUDIT_DATABASE`, exact `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL=I_APPROVE_STAGING_READ_ONLY_AUDIT:<database>`, and non-empty `PGSSLROOTCERT` before constructing the Pool.
- The exact connected session is placed in `BEGIN READ ONLY`, then validated for exact database, session/effective role match, non-superuser/non-BYPASSRLS/non-CREATEROLE/non-CREATEDB, no public schema/table ownership, and verified TLS. A transaction-local audit actor is set before querying the ledger.
- All information-schema and `_migration_log` queries use the same checked client; the prior separate connection/release followed by unscoped Pool queries is removed.
- Test mode is restricted to explicitly confirmed, named, loopback disposable Postgres and verifies the connected database name. Existing integration tests now pass explicit test target metadata and add a staging missing-approval/no-connect regression.
- `.github/workflows/release.yml` validates the existing read-only target and approval variables in the pre-mutation validate job, then passes them with `SCS_ENVIRONMENT=staging` to the ledger verifier. No staging secrets/variables were created or inferred.

PR #187 bootstrap-token staging target enforcement was merged at `57be24ebb34733cc5be5c9fe8ee243435e43d651`; PR CI `46279426136` passed all 10 mandatory jobs. Post-merge develop CI `46281792071` was running when this note was authored. The release trigger remains hard-disabled by `false &&` in `ci.yml`. No database connection or staging workflow occurred.

Remaining G-002 items are migration principal/DDL capability policy and standalone RBAC/catalog seed target/role/table privilege policy. Those must be designed from actual migration SQL and verified role contracts; do not guess Supabase DB names, role identities, grants, or secrets.


### Dedicated read-only database credential correction — 29 November 2026

A final workflow cross-check found that the previous release workflow still supplied the migration credential to the ledger verifier, despite the verifier's non-owning/read-only role requirements. This has been corrected in the current branch:

- New protected staging secret `STAGING_READ_ONLY_AUDIT_DATABASE_URL` is required by the release validate job before any database-release work.
- The release ledger verifier explicitly receives that read-only URL, not `STAGING_DATABASE_URL` (the migration credential).
- The manual `db-access-audit.yml` workflow also uses `STAGING_READ_ONLY_AUDIT_DATABASE_URL`.
- The existing exact target/approval variables remain required; the read-only role must match the helper's restrictions after connection.

The new secret is not configured or inferred here. If it is absent, release validation fails before opening a database connection. No staging workflow or DB connection was run.


### Exact read-only role identity added — 29 November 2026

The read-only ledger and manual audit contracts now also require `SCS_STAGING_READ_ONLY_AUDIT_ROLE` as an explicit staging environment variable. The connected `session_user` and `current_user` must both equal that exact role name, in addition to the exact database, approval, TLS, non-privileged flags and non-owning public-schema/table checks. The read-only audit workflow and release validation both require/pass the role variable. The new secret `STAGING_READ_ONLY_AUDIT_DATABASE_URL` is the actual connection credential used by both workflows; it is not the migration URL. Neither the role name nor secret value was guessed or configured. Missing configuration fails before the connection.


## Migration/RBAC/catalog CLI target guard implementation — 29 November 2026

- Added `apps/api/infra/drizzle/cli-target-guard.ts` and applied it to `migrate-pg.ts`, `seed-pg.ts`, and `seed-catalog.ts`.
- The three CLIs now require explicit environment, purpose-specific staging target/role/approval and mandatory verified CA before opening a pool; local/test requires explicit confirmation, exact DB/role and loopback URL. Production/unknown environments are denied.
- Migration preflight checks the connected exact DB/session role/TLS and prerequisite presence for `anon`, `authenticated`, and `pg_partman`. Missing prerequisites require relevant connected role capability plus a second exact elevated-role approval. Do not impose a blanket no-CREATEROLE/no-ownership migration rule because migrations 0013/0076 have real extension/role bootstrap requirements.
- RBAC seed's staging role is restricted to SELECT/INSERT on `permissions`, `roles`, `role_permissions` and rejects superuser/BYPASSRLS/CREATEROLE/CREATEDB/public-schema or table ownership.
- Catalog seed requires an explicit profile, rejects demo on staging, and checks a purpose-specific catalog role, its required `categories` ownership (for index creation), and SELECT/INSERT/UPDATE on the catalog allowlist. Demo profile adds the demo organization/user/store/warehouse/offer table requirements.
- `.github/workflows/ci.yml` declares the migration-gate's disposable `scs_test` database, role `scs`, and explicit test confirmation. `.github/workflows/release.yml` now requires exact migration and RBAC seed target/role/approval variables plus separate `STAGING_RBAC_SEED_DATABASE_URL` before the database-release job; migration, RBAC seed, and read-only ledger verifier each use their purpose-specific connection credentials.
- No protected environment value or secret was created or inferred. The release trigger remains hard-disabled; no DB connection, migration, seed, audit workflow, deployment, provider call or worker activation occurred.
- New unit tests cover missing environment, loopback restriction, exact staging approval, staging demo denial, wrong connected database/role, migration elevated-prerequisite approval, RBAC role flags/table grants, and catalog owner/table grants.

**Remaining:** The grouped implementation was validated on the exact PR #189 head by CI #1866 (`46297475363`), with all 10 mandatory jobs passing; PR #189 was squash-merged to develop at `372343fffa13b91042bf86a4f24a7b4c142e1c8b`. This is disposable-CI/source evidence only. G-002 remains open until protected staging migration/RBAC/catalog role values and grants are independently established; do not run the staging release. Continue the query-to-table AST/callsite matrix and direct PostgreSQL constructor/call-graph inventory, keeping both explicitly provisional until exhaustive. PR #138 remains preserved and unmerged.


## Grant allowlist, local Compose compatibility and bootstrap sequencing — 29 November 2026

- RBAC seed privilege validation now inventories every public table. It permits SELECT/INSERT only on `permissions`, `roles`, and `role_permissions`, rejects write/DDL grants elsewhere and rejects unnecessary mutation privileges on the three allowed tables. Public-table ownership, public-schema ownership, SUPERUSER, BYPASSRLS, CREATEROLE and CREATEDB remain denied.
- Catalog seed validation inventories public table privileges and permits SELECT/INSERT/UPDATE only on the declared catalog tables. It rejects write/DDL grants outside that allowlist, extra destructive privileges, public schema/table ownership and elevated role flags. The seed no longer creates its partial unique index.
- Added migration `0078_platform_category_slug_uniqueness.sql`, moving the global category slug partial unique index into migration-owned DDL. It checks for duplicate global slugs and fails with an actionable reconciliation message before creating the index.
- The staging release preflight now enforces the same target database for migration, RBAC seed and read-only audit, plus three distinct role names and connection credentials.
- Local development still requires explicit confirmation, exact DB and role, and loopback by default; explicitly named Docker service hosts are permitted only through `SCS_LOCAL_DATABASE_HOSTS`. The production-shaped local Compose migration service explicitly allows only its own `postgres` service. This avoids breaking the repository's documented local prod-like Compose migration path while keeping arbitrary remote development URLs denied.
- `db:bootstrap:staging` now orchestrates its existing target preflight, runs the narrow RBAC seed using `STAGING_RBAC_SEED_DATABASE_URL`, then restores the bootstrap URL for the four existing bootstrap scripts. It does not connect itself; every invoked CLI retains its own target/role checks.
- No actual role grants, database names, secrets or variables were configured. No database or staging workflow was accessed. The release trigger remains disabled.


## 0078 execution finding and corrected migration form — 29 November 2026

- The first final-head CI attempt reached migration 0078 after 77 migrations had applied in the disposable CI database, then failed because the migration runner's statement splitter treated the PL/pgSQL dollar-quoted `DO` block as an unterminated string. The dry-run had validated ordering but did not execute SQL.
- Replaced the DO block with a single plain `CREATE UNIQUE INDEX IF NOT EXISTS` statement. Duplicate global slugs now cause PostgreSQL's native duplicate-key error and transaction rollback; no staging database was involved.
- Rechecked the current develop source: both `scripts/audit-db-access.ts` and `check-merchant-rbac.ts` already import `assertStagingReadOnlyAuditTarget`, require verified CA TLS, verify exact database/session/effective role, begin READ ONLY transactions, and set audit actor context. The older earlier note calling these target-unauthenticated is stale and should be treated as superseded by the implemented helper.


## Continuation — 30 November 2026: manual audit workflow and legacy reset boundary

### Default-branch manual read-only audit workflow

The workflow exposed on `main` originally supplied the migration credential `STAGING_DATABASE_URL`, omitted the guarded CLI's explicit `SCS_ENVIRONMENT` / exact database / role / approval contract, and checked out mutable `develop`. This did not satisfy the source-level policy and risked using a credential intended for DDL rather than read-only inspection.

Corrected `.github/workflows/db-access-audit.yml` on `main`:
- Use `STAGING_READ_ONLY_AUDIT_DATABASE_URL`, never the migration URL.
- Supply `SCS_ENVIRONMENT=staging`, exact read-only audit database and role variables, and the database-bound approval token.
- Fail in the workflow shell before invoking the CLI if any required value is missing or the approval token differs.
- Keep the staging protected environment and CA-backed verified TLS.
- Pin the checked-out audit implementation to immutable reviewed commit `91165090639405e4d2aca4b0eb0f4906a2464a31`, rather than following mutable `develop`.

Commits: `bb0d2d6c4a045bfb9298c73c16e39071f0e69b37` and `c483db6d598cda2c7d2d9471c40c00aa31c3b3ae`. The workflow was not dispatched; actual protected environment values were not inspected or inferred; no database was contacted. Validate the corrected workflow through its main-branch CI only; do not dispatch the protected audit as a CI test.

### Reconciled manual diagnostics

- `check-merchant-rbac.ts` already imports the shared staging read-only audit target guard, requires the exact target/approval/role and verified CA, checks the connected session/effective role and TLS, starts `BEGIN READ ONLY`, and establishes an audit actor. It is not an unguarded entrypoint.
- `check-staging-users.ts` now follows the same guard and read-only actor path, and emits aggregate counts only (user status and organization role); it does not print names, emails, or phone numbers. Earlier inventory notes describing this as PII-printing/unguarded are superseded.

### Legacy direct PostgreSQL reset entrypoint

A separate executable `apps/api/infra/drizzle/reset-pg.ts` was still allowing `SCS_ENVIRONMENT=staging` with a database-only approval token and did not verify the exact connected role. It is not the package `db:reset` command (that command uses `reset.ts` with local Docker/UAT guard), but it could still be invoked directly via tsx.

Hardened the legacy entrypoint:
- Only explicit development/test environments are accepted; staging and production are rejected before connection.
- PostgreSQL URL protocol and host are validated; only local/explicit local Compose hosts are allowed.
- URL database path must equal `SCS_DB_RESET_DATABASE`.
- `SCS_DB_RESET_ROLE` and exact `DROP:<environment>:<database>` confirmation are required.
- The connected database, `session_user`, and `current_user` must all match the approved values before any transaction or destructive SQL.
- Extracted the pre-connect policy into `reset-target-safety.ts` and added unit tests for allowed development/test, staging/production rejection, remote host rejection, URL database mismatch, missing role and incorrect confirmation.

No reset was executed. The change was committed in the develop batch ending at `50154d20d2de4cdbbd48e5fac6c9fe15b49653b3`; the newest consolidated CI run must pass before this source/test change is considered validated.


## Continuation — 30 November 2026: local/test bootstrap CLI and local admin target enforcement

A further direct-entrypoint review found two remaining local/test target gaps:

- `apps/api/src/scripts/bootstrap-issue-token.ts` previously performed the staging/production identity preflight but did not constrain development/test `DATABASE_URL` hosts or exact connected database/role. It now uses `resolveDatabaseCliTarget('migration', DATABASE_URL)` and `assertConnectedDatabaseCliTarget` for development/test before issuing a token. This requires explicit `SCS_LOCAL_DATABASE_CONFIRM` / `SCS_LOCAL_DATABASE` / `SCS_LOCAL_DATABASE_ROLE` or the corresponding disposable-test variables. The bootstrap CLI documentation now lists these variables. Integration tests set exact database and role from their disposable Testcontainers URI and restore the environment after the suite.
- `apps/api/scripts/create-admin-user.ts` previously restricted to development/test and local hosts but did not bind the URL path or connected session/effective role to an explicit expected target. It now invokes the shared RBAC-seed target policy before connecting and verifies the same-session database and role before beginning its transaction. It requires the existing `SCS_ADMIN_BOOTSTRAP_CONFIRM=true` plus `SCS_LOCAL_DATABASE_CONFIRM=true`, exact local database and role values.

No token or admin user was issued; no database was connected by these code changes. CI run #1895 is the first consolidated validation of the complete batch; do not mark these source controls validated until it finishes green.


## Continuation — 30 November 2026: exact local/test bootstrap and manual workflow invocation

The bootstrap-token CLI and local admin bootstrap now use the shared exact target policy for local/test:
- `bootstrap-issue-token.ts` calls `resolveDatabaseCliTarget('migration', DATABASE_URL)` and `assertConnectedDatabaseCliTarget` for development/test. Exact DB/role and explicit local/test confirmation are required before token issuance; the staging-specific approval/TLS policy remains separate.
- Its Testcontainers integration suite derives the expected database and role from the disposable connection URI, sets test-only target confirmation, and restores the prior environment after the suite.
- `create-admin-user.ts` retains its local UAT and admin-bootstrap confirmations, and now additionally requires exact `SCS_LOCAL_DATABASE`, `SCS_LOCAL_DATABASE_ROLE`, `SCS_LOCAL_DATABASE_CONFIRM=true`, and verifies the same-session database/role before starting its write transaction.
- No token/admin user was created and no database was connected by these source changes.

The manual audit workflow on both branches now invokes the actual script with `pnpm --filter @scs/api exec tsx scripts/audit-db-access.ts`; no `db:audit-access` package script exists. The workflow was not dispatched.

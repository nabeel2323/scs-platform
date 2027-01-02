# Verified source, runtime and Supabase audit — 30 December 2026

Read-only checks only. No SQL writes, grant/RLS changes, OTP tests, provider calls, business-data writes, log retrieval containing OTP values, Render restarts or deployments were performed.

## OTP logging: deployed source review
- Render's latest listed live deploy is commit `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6` (28 Dec 2026). The deployed revision itself contains `http-log-redaction.ts`, the pino request/response body redaction setup in `main.ts`, and the OTP logging protections in `OtpDeliveryService`, `IdentityService` and the email/SMS/WhatsApp providers.
- The deployed pino configuration redacts `req.body` and `res.body` and sanitizes URLs/query strings and sensitive route parameters. OTP service logs delivery channel/outcome and sanitized error class, not raw OTP or provider response body. Identity logs use masked phone/email values. Provider logs omit OTP values.
- OTP redaction regression tests were already present at the deployed revision, including `otp-delivery-log-redaction.spec.ts` and `otp-redaction.spec.ts`. They were inspected, not run against staging.
- Conclusion: the deployed source contains the intended redaction protections. The historical plaintext OTP log observation is still unresolved because it may predate this revision or originate from an unreviewed logger/path. Correlate its timestamp to deploy history and any other log source without retrieving or copying OTP values. Do not claim runtime remediation solely from source inspection.

## Render startup and database identity
- Render service `srv-daklr78ae00c73bstr50` is the single `scs-api-staging` web service in the inspected workspace, branch `develop`, auto-deploy disabled, one instance, start command `pnpm --filter @scs/api start:prod`. No separate background-worker service was found.
- `start:prod` is `node dist/main`. `DatabaseService` runs migrations/RBAC seed only in development/test; production startup checks runtime database identity and does not automatically apply migrations or seed. No matching migration/seed completion entries were found in the inspected Render app-log window (28–30 Dec). Earlier claims of 63 migrations/seed at startup need correlation to a different revision or manual operation.
- Filtered Render startup logs for “Runtime database identity” show API session/current role `scs_rt_52284610195_1`, TLS verified, not superuser, not BYPASSRLS, no CREATEROLE/CREATEDB, and not owner of public tables/schema. No secret values were read.
- API source uses direct `DATABASE_URL` with node-postgres/Drizzle. Runtime identity logs establish the active role above; no app session was present in the later `pg_stat_activity` snapshot.
- The API role has effective SELECT/INSERT/UPDATE/DELETE on 117 of 119 public tables. All 117 are RLS-disabled. Two tables (`backfill_errors`, `_migration_log`) have no CRUD for this role. Thus row-level authorization/tenant isolation is enforced by the application layer, not database RLS. The role is not BYPASSRLS or table owner, so RLS could apply if policies were later designed and enabled.
- No Render environment values were read. Direct service-level variable names did not list worker flags; linked environment-group values are not exposed by the inspected response, so effective worker activation cannot be inferred.

## Worker and outbox source review
- Worker providers are registered inside API Nest modules and fail closed unless their individual `*_WORKER_ENABLED` flag is literally `true`. Reviewed flags include `AUTO_COMPLETE_WORKER_ENABLED`, `P13_WORKER_ENABLED`, `SHIPPING_CARRIER_WORKER_ENABLED`, `CARRIER_LABEL_CLEANUP_WORKER_ENABLED`, `PAYMENT_EXPIRY_WORKER_ENABLED`, `PAYMENT_PROOF_CLEANUP_WORKER_ENABLED`, `MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED`, and `MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED` plus its rollout selector.
- Generic outbox dispatch is deliberately disabled: no polling/dispatch loop, no generic delivery adapter, and no automatic dispatched-state transition. Pending outbox rows remain pending until an explicitly supported consumer exists.
- Worker code is embedded in the API process; no separate Render worker service was found. Linked environment groups remain unverified.

## Supabase read-only catalog and advisor results
Project: `wplsxxevoevzqbgtpctw`.
- 119 public tables; 0 have RLS enabled.
- Existing-table effective CRUD: `anon` and `authenticated` have no SELECT/INSERT/UPDATE/DELETE on the 119 public tables. `service_role` also has no CRUD, but has REFERENCES/TRIGGER/TRUNCATE/MAINTAIN on the current public tables and BYPASSRLS. Keep service-role credentials server-only.
- The API runtime role `scs_rt_52284610195_1` has CRUD on 117 tables, all with RLS disabled. This is broad server-side access; tenant and permission checks must remain enforced in API services/controllers.
- All 119 public tables are owned by `postgres`. `postgres` has full CRUD; it is not the runtime role.
- 32 public-schema functions; none are SECURITY DEFINER. All are executable by anon/authenticated; inventory shows pg_trgm extension functions plus `normalize_arabic(text)` (immutable, invoker, search_path pg_catalog), not data-access RPCs.
- One public sequence; no effective sequence access for anon/authenticated/service_role. Public schema USAGE is granted, CREATE is not.
- Default privileges need attention in any future reviewed remediation: `supabase_admin` defaults grant full table CRUD to anon/authenticated/service_role for future public tables; `postgres` defaults grant full CRUD to the runtime role `scs_rt_52284610195_1`. These are defaults for future objects, not evidence that anon/authenticated can access current tables.
- Supabase advisor: `pg_trgm` extension in public schema warning; performance advisor reports 61 unindexed foreign keys (earlier inventory's 55 is stale). No changes were made.
- The API runtime role's non-superuser/non-BYPASSRLS identity is a positive control, but RLS-disabled tables mean database row-level isolation is not currently active. Review the full application authorization/tenant-scope model before any RLS design.

## Remaining read-only actions
1. Correlate historical OTP log timestamps with the deployed revision and any unreviewed logging paths; never retrieve/copy OTP values.
2. Identify the ownership/purpose of the `scs_rt_52284610195_1` generated runtime role and the `supabase_admin` default ACLs; confirm future table creation pathways.
3. Complete the API application-level tenant/permission audit because 117 tables are accessible to the runtime role with RLS disabled.
4. Establish whether Render linked environment groups provide worker flags; do not reveal secret values.
5. Document migration/seed/backup/rollback procedure. No RLS/grant changes, OTP tests against staging, worker activation or deployment without separate reviewed authorization.

---
---

# Staging security and deployment audit — 29 December 2026

**Status:** read-only audit snapshot. No SQL, privileges, application code, Render services or business data were changed as part of this audit.

## Database findings

- PostgreSQL confirms row-level security is disabled on **111 of 111 tables**.
- **32** public-schema functions were found; none are marked `SECURITY DEFINER`. This is positive for that specific risk area, not proof that the overall database access model is safe.
- The `anon` and `authenticated` roles do not have `BYPASSRLS`; the privileged `service_role` does. Keep any service-role key server-side.
- Supabase's performance advisor reports **55 foreign-key constraints without covering indexes**. Treat this as a performance follow-up, not a reason to add indexes or change the schema without workload review.
- Direct privilege checks on sampled tables did not show ordinary CRUD grants to `anon` and `authenticated`, but the complete grant inventory and API connection mode still need to be established.

## Application and Render findings

- The earlier Render log investigation found OTP verification codes written to logs in plain text. The source-code cause and remediation are not yet established. Redact verification codes and sensitive identifiers, add regression coverage, and verify the fix before further OTP testing.
- The inspected Render workspace showed one API service and no separate worker service. This does **not** prove whether workers run inside the API process or whether staging configuration enables them. Inspect startup, worker registration, environment flags, schedules, outbox dispatch and financial-job guards.
- The configured API startup command runs migrations and the RBAC seed before starting the API. Logs reported **63 migrations applied** and the seed completed. Establish a safe, repeatable deployment procedure for these startup operations before any restart or deployment.

## Remediation sequence

1. Complete a read-only grant audit across all tables. Classify tables as internal, backend-only or intentionally exposed. Confirm the API's database connection and access pattern before designing least-privilege grants and table-specific RLS policies. Do not enable RLS indiscriminately.
2. Trace OTP verification source code and logger calls. Redact codes and sensitive identifiers and add regression tests. Do not run additional OTP tests until the logging fix is verified.
3. Trace worker registration and activation from source and staging configuration. Do not activate workers as part of the investigation.
4. Document deployment migration/seed behavior, pending-migration checks, recoverable backup/restore options and rollback steps before a service restart or deployment.
5. Re-run security checks and verify staging health. Only then plan controlled end-to-end write tests under a separately authorized procedure.

## Actions explicitly not performed

- No RLS policies, database grants, roles or privileges were changed.
- No SQL remediation from advisor suggestions was applied.
- No OTP test was run and no Render logs were changed.
- No Render service was restarted, redeployed or reconfigured.
- No worker was activated.
- No test accounts, business records or other staging data were created.

## Current project gate

Complete PR #388 shared Admin localization and its develop-to-main promotion first. Then take the OTP logging and database access-model findings as the next security workstream. Staging deployment and write testing remain separately gated.


## Verified continuation checkpoint — 2 January 2027 (PR #439 + staging security audit)

### GitHub state
- Repository `nabeel2323/scs-platform`; `develop` remains `9299d204a769646bd7afb3a0a015764fa3af9d3b`; `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- PR #439 (DEF-B03) remains open against `develop`, latest head `fd7639d1cccdc2e368e4e2175d49abb9b6eeee0f`. All 10 mandatory GitHub Actions jobs passed; k6 Smoke and Trigger Staging Release were skipped. Both Vercel app checks currently fail only with the external message "Deployment rate limited — retry in 24 hours." Do not merge or bypass these statuses; recheck after the rate-limit window.
- Integrated `develop` push run #53282920598 for PR #438 merge commit `9299d204a769646bd7afb3a0a015764fa3af9d3b` completed successfully across all mandatory jobs; k6 and staging release were skipped.
- This checkpoint is being recorded on a separate documentation branch, `docs/staging-security-audit-continuation-20270102`, so the unrelated security audit does not expand the scope of catalog PR #439.

### Supabase read-only verification
- Connected project `wplsxxevoevzqbgtpctw` is ACTIVE_HEALTHY (PostgreSQL 17.6). `list_tables(schemas=[])` enumerated non-system schemas; `public` contains 119 tables, all owned by `postgres`, and 0/119 have RLS enabled.
- Direct effective privilege checks show `anon` and `authenticated` have no SELECT/INSERT/UPDATE/DELETE privileges on any of the 119 current public tables. Both roles have USAGE but not CREATE on the public schema. This contradicts the Supabase advisor's blanket wording that all public tables are currently readable/writable through those roles; treat the advisor as a valid RLS-disabled warning, not as proof of current direct Data API table access.
- The active Supavisor connection snapshot includes runtime role `scs_rt_52284610195_1`. It is a login role, not superuser, not BYPASSRLS, and not a public table owner. It has effective CRUD on 117/119 public tables. This is broad backend access; application-layer tenant and permission enforcement remains essential while RLS is disabled. `service_role` is BYPASSRLS but has no effective CRUD on the current public tables in the direct check.
- Default ACLs are a separate latent concern: defaults for objects created by `postgres` in `public` grant CRUD to the runtime role; defaults for objects created by `supabase_admin` in `public` grant CRUD to `anon`, `authenticated` and `service_role`. Existing app tables are owned by `postgres`; future object-creation pathways and owners must be established before changing defaults.
- Public schema has 32 functions, all executable by `anon`/`authenticated`, but none is SECURITY DEFINER. The inventory consists of pg_trgm functions and `normalize_arabic(text)`; no data-access RPC was found. `pg_trgm` remains installed in `public` and the security advisor reports an extension-in-public warning.
- Supabase security advisor currently reports 122 RLS-disabled tables (119 public plus 3 partman tables). Additional RLS-disabled tables exist in internal schemas (including auth/partman/vault/realtime/extensions); direct checks did not show anon/auth CRUD on public app tables. Storage tables have RLS enabled; no storage buckets were present in the read-only query.
- Performance advisor currently reports 61 unindexed foreign keys. This is a performance follow-up only; do not add indexes without workload and query-plan review.
- No RLS, policy, grant, role, default ACL, schema, data or migration changes were made. All SQL executed was read-only.

### OTP logging source review
- Current `develop` source configures Pino request logging with request/response body redaction, OTP/code/token/password redaction paths, authorization/cookie/webhook secret redaction, URL query removal and sensitive route-param sanitization.
- `IdentityService` logs masked recipient identifiers and generic failure/channel outcomes; `OtpDeliveryService` logs channel/outcome and sanitized error class; Resend, SMTP, Twilio, WhatsApp and mock providers do not log OTP values. Existing regression coverage includes `http-log-redaction.spec.ts`, `otp-delivery-log-redaction.spec.ts` and `otp-redaction.spec.ts`.
- The historical Render observation of plaintext OTP values is still unresolved at runtime: this session did not retrieve raw logs or correlate its timestamp to a deployed revision. Do not claim the deployed runtime is remediated solely from source inspection. Correlate safely without retrieving/copying OTP values and do not run staging OTP tests until this is established.

### Worker, outbox and startup source review
- Worker providers are registered in the API Nest modules (no separate worker process in the source architecture). Business workers fail closed unless their specific flag is the literal string `true`: `AUTO_COMPLETE_WORKER_ENABLED`, `SHIPPING_CARRIER_WORKER_ENABLED`, `CARRIER_TRACKING_POLLER_ENABLED`, `CARRIER_LABEL_CLEANUP_WORKER_ENABLED`, `P13_WORKER_ENABLED`, `PAYMENT_EXPIRY_WORKER_ENABLED`, `PAYMENT_PROOF_CLEANUP_WORKER_ENABLED`, `MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED`, and `MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED` (also requires rollout selector `MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ROLLOUT=IN_APP_V1`).
- Effective staging values, including linked Render environment groups, were not verified in this session. No worker was activated.
- Exception to the business-worker opt-ins: `P13MonitorService` starts a monitoring interval on every API instance; its alert persistence/delivery is deduplicated and atomically claimed. Confirm its configured alert channel and runtime behavior before assuming all background activity is off.
- `OutboxDispatcher` explicitly does not poll or mark events DISPATCHED because no generic delivery adapter exists; generic outbox events remain PENDING. Carrier events have their dedicated carrier worker.
- `apps/api/package.json` defines `start:prod` as `node dist/main`. `DatabaseService.onModuleInit` applies migrations and RBAC seed only in development/test; production-like startup validates runtime DB identity and verified TLS and does not automatically migrate or seed. This source contradicts the uploaded report's claim that current API startup automatically applies 63 migrations and RBAC seed; verify the actual Render deploy command/revision before concluding what is running.

### Render verification boundary
- `list_workspaces` returned one workspace, `My Workspace`; no workspace was selected in the current session. Do not inspect service-specific environment variables, deployments or logs until the user confirms that workspace. Never retrieve or reproduce OTP values.
- The prior 30 December audit's Render service/deployment observations remain historical until rechecked against the confirmed workspace.

### Exact next actions
1. Keep PR #439 open. Recheck Vercel Admin/Web status after the external rate-limit window; merge only when both are successful and all exact-head checks remain green. Verify merge SHA, `develop` and integrated push CI; keep `main` unchanged.
2. Continue the read-only API application-layer tenant/permission audit for the 117 public tables accessible to the runtime role, starting with identity/session, merchant/catalog, orders/payments, shipping/returns and operations. Reuse existing G-002 and UI/API/RBAC findings; do not repeat completed caller audits.
3. Obtain confirmation to use Render workspace `My Workspace`, then verify current service/deploy revision, startup command and worker environment-variable names (never values), and correlate the historical OTP log observation without retrieving codes.
4. Review `supabase_admin` and `postgres` default ACL creation pathways and prepare a table-classified RLS/least-privilege design. Do not change RLS, grants, roles or default ACLs without separate explicit authorization.
5. Document the safe migration/backup/rollback procedure from the verified deployment path. No restart, deploy, OTP/provider test, worker activation, staging write test or data cleanup is authorized by this audit.

No database writes, policy/grant changes, Render mutation, log retrieval, provider calls, worker activation, deployment or staging-data changes occurred in this continuation.


## Read-only API authorization continuation — 2 January 2027

- Architecture review confirms `DatabaseService.withActorContext()` is an opt-in transaction wrapper. It sets transaction-local actor/role/org context, reuses only an identical nested actor and rejects actor switching. It does not enable RLS and is not globally installed.
- `TenantDatabaseContextInterceptor` is deliberately opt-in. It trusts only `request.user` populated by `JwtAuthGuard`, fails closed without actor identity, revalidates active organization membership inside the transaction, and awaits the entire handler observable inside the actor transaction. Its source comment explicitly limits coverage to reviewed controllers/methods; external provider/storage operations must scope their database phases separately.
- `JwtAuthGuard` verifies the JWT, Redis denylist and durable unrevoked/non-expired session row before attaching the user. `PermissionsGuard` enforces handler/class permission metadata; if no permission metadata exists it allows the already-authenticated request, so the route inventory must distinguish intentionally authenticated-only reads from accidentally unannotated routes.
- Sampled controller/service call paths (Orders, Payments, Shipping, Merchant and Admin) show the intended layered pattern: class/route JWT and permission guards, tenant interceptor where safe, plus service-level object checks. Examples: order rejection/cancellation without the interceptor explicitly establish a user actor context and call `assertOrderAccessible`; payment-proof upload is outside the interceptor due to storage I/O but uses short user-actor DB phases; shipping controller has a class-level tenant interceptor and store/org checks; admin routes have class-level JWT/permission guards and per-route permission metadata. This is a preliminary sample, not a complete endpoint or table authorization sign-off; inspect every route and service call chain.
- Important correction to the 1 December UI/API RBAC audit: current `AdminService.updateRolePermissions()` revokes active sessions for all active members of the changed role in the same transaction; `assignRole()` and role-membership removal also revoke the affected user's active sessions in their write transaction. Since `JwtAuthGuard` checks the durable session row on every request, the old statement that a changed role's old access-token permission claims can remain effective until token expiry is superseded for these admin mutation paths. Verify all remaining role/membership mutation paths and regression tests before generalizing this conclusion.
- No confirmed authorization defect was established in the sampled paths. Do not infer safety from this sample. Continue the table-to-route-to-service mapping, especially for any route without the tenant interceptor and any direct `DatabaseService.db` use that is not visibly inside a reviewed actor scope or followed by authoritative object/tenant checks.
- No source code, tests, schema, RLS, policies, grants, roles, default ACLs, staging data, Render settings, logs, providers, workers or deployments were changed during this source review.
- Exact next action: complete the read-only endpoint/service authorization matrix for identity/sessions, merchant/catalog, orders/payments/settlements, shipping/carrier credentials, returns/reconciliation and worker/system paths. For each database operation, record the JWT/permission gate, active membership check, object ownership predicate, actor context and transaction boundary. Only then propose focused tests/code changes for confirmed gaps. Keep RLS/grant changes separately gated.


## Verified continuation checkpoint — 2 January 2027 (API authorization matrix + staging synchronization decision)

- Repository: `nabeel2323/scs-platform`. Verified `develop` remains `9299d204a769646bd7afb3a0a015764fa3af9d3b`; `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0`. No branch promotion or merge was performed.
- PR #439 remains open against `develop`, head `fd7639d1cccdc2e368e4e2175d49abb9b6eeee0f`. GitHub Actions CI run #53283084494 completed successfully. Both Vercel Admin and Web status checks currently fail with the external deployment-rate-limit response; do not merge or bypass these failures.
- PR #440 remains open against `develop`, head `ba1774fb97753fe70e7ad4afa64a329559b4d608`. GitHub Actions CI run #53288510556 completed successfully. Vercel Admin is successful; Vercel Web fails with the same external deployment-rate-limit response. Do not merge until the required Vercel status is successful and exact-head checks remain green.
- Read-only source review was performed against current `develop` at `9299d204a769646bd7afb3a0a015764fa3af9d3b`. The detailed preliminary matrix is in `project-memory/API-AUTHORIZATION-MATRIX-2027-01-02.md`. Reviewed identity/session, merchant/store/document, catalog/product, order/checkout, payment/proof/settlement, shipping/carrier, returns/reconciliation, worker/operations and bootstrap paths. No confirmed authorization vulnerability was established in the sampled call paths; this is not full endpoint/table sign-off.
- Cross-cutting constraint remains: the runtime DB role has CRUD on 117 public tables while RLS is disabled. `withActorContext` is opt-in, not global. Route-level JWT/permission checks, current membership checks, object ownership predicates and bounded DB actor scopes are therefore essential.
- Important route patterns verified: JWT guard checks Redis denylist plus a durable unrevoked/non-expired session row; the tenant interceptor revalidates active organization membership and holds a transaction-bound actor context for reviewed database-only handlers; checkout, order rejection/cancellation, payment-proof upload and shipment provider/storage flows use explicit short actor-scoped DB phases where request-wide interception is intentionally absent. P13 financial endpoints call fail-closed `financialOrgScope`; carrier credential/configuration services validate organization scope; workers use worker actor contexts. `PermissionsGuard` still permits authenticated routes with no permission metadata, so those routes must be explicitly classified as intentional authenticated-only reads.
- Render staging remains on live deploy commit `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6` from 28 December; configured branch is `develop`, auto-deploy is disabled, and start command is `pnpm --filter @scs/api start:prod`. Direct service env-var names did not include reviewed worker flags, but linked environment-group values remain unknown. No raw logs/OTP values were retrieved; historical OTP logging remains uncorrelated at runtime.
- Operator direction recorded: perform **one manual staging synchronization after the relevant PRs are merged into develop**, to align Render with the integrated code. This does not authorize automatic deploys or production changes. Before triggering, verify the exact merged develop SHA, CI, migration plan, backup/restore and rollback path. Current source indicates production startup does not automatically apply migrations, so a Render deploy alone must not be described as database synchronization. No deployment or migration was run in this checkpoint.
- No source implementation, tests, SQL, RLS, policies, grants, roles, default ACLs, Render settings, logs, providers, workers, or staging data were changed. No tests were run as part of the read-only source review.

### Exact next actions
1. Continue the complete route/service authorization matrix for remaining Admin, Inventory, Promotions, Analytics, Reviews, Support, Notifications, Catalog Import and worker/system entry points; record direct DB operations, actor scope, object ownership and permission metadata. Do not infer safety from the sampled paths.
2. Recheck Vercel Admin/Web rate-limit statuses for PRs #439 and #440. Merge only after all required checks pass on their exact heads; verify merge SHA, updated `develop`, and integrated push CI.
3. After those merges, perform the operator-requested one-time staging deploy to the exact verified `develop` SHA. Beforeward, separately verify pending migration set and safe apply/backup/rollback procedure; do not assume `start:prod` runs migrations. Keep production, worker activation, OTP/provider tests and staging-data cleanup out of scope.
4. Continue to keep RLS/grant/role/default-ACL changes separately gated pending the complete authorization design and explicit approval.


## Additional route review — 2 January 2027

- Expanded source review to Admin, Inventory, Promotions, Analytics, Reviews/Disputes, Notifications and Catalog Import. Admin controller is class-protected by JWT + PermissionsGuard and routes declare permission metadata; DB-only routes use the tenant interceptor, while mixed media/service operations are delegated to reviewed service boundaries. Inventory is class-protected by JWT + PermissionsGuard + tenant interceptor and passes authenticated caller context to service methods that enforce store/warehouse/variant membership. Catalog Import is class-protected by JWT + permission + ADMIN/SUPER_ADMIN role; upload/execute/report operations pass caller identity into service-level actor scopes.
- Analytics track endpoints derive userId and orgId from the authenticated JWT, not the request body; analytics event aggregation requires `analytics:read`, which the current seed assigns to platform ADMIN/SUPER_ADMIN, not merchant/buyer roles. User activity is filtered by the authenticated subject.
- Promotion CRUD passes the authenticated caller to service methods that enforce store/org membership. `GET stores/:storeId/promotions/active` intentionally returns active promotion data without caller object checks; `offers/nearby` is documented to return HTTP 501 until its location contract exists.
- Review creation derives reviewerId from JWT and validates the order buyer and purchased subject. Order-review reads validate buyer or store membership. Store/review/trust read endpoints are authenticated-only with no permission metadata; service methods return review/trust read models. Dispute/conversation methods check participant identity, while dispute resolution requires `support:disputes:resolve`. Notification routes derive userId from JWT and all list/update/device-token operations include that userId in their database predicates.
- These additional sampled paths did not establish a confirmed authorization vulnerability. Remaining review should inspect every route/service path and internal worker caller; authenticated-only read routes remain explicitly classified rather than presumed safe.


## Carrier webhook and cleanup-worker review — 2 January 2027

- Carrier webhook routes intentionally do not use JWT. They are throttled, verify an HMAC-SHA256 signature over the raw request body and timestamp, and decrypt an organization-bound webhook secret only for verification. The tenant-token route selects one credential/org; the legacy provider-only route rejects ambiguous multiple active credentials instead of selecting an arbitrary tenant. Payload-supplied storeId/orgId/orderId are not trusted; subsequent event processing resolves the shipment/store/org relationship from server records.
- Merchant document cleanup worker remains disabled unless `MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED=true` and a valid approved retention period is configured. Its cleanup service uses worker actor contexts for database claim/read/finalize phases, fenced leases and server-owned object-key prefixes; object storage deletes happen outside DB transactions and only after checking whether the final key is referenced by a business document.
- Carrier label cleanup and carrier event processing use worker actor contexts and lease fencing. The merchant verification notification worker requires both its enable flag and `IN_APP_V1` rollout selector. Effective Render environment-group values remain unknown; no worker was activated.
- PR #440 latest head at this checkpoint is `f87091bba2667cd26b1191ea3020fd84ed3b42da`. GitHub Actions run #53292367650 is in progress (Mobile and Lint & Typecheck were running at last inspection); both Vercel status checks currently show external free-plan deployment-rate-limit failures. Do not merge until fresh exact-head mandatory CI and Vercel checks pass.

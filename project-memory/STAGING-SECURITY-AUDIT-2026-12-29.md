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

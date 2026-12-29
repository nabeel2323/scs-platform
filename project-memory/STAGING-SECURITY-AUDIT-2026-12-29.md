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

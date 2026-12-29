# Read-only source and Render follow-up — 30 December 2026

This section records source and deployment metadata inspected after PR #397. No OTP tests, provider calls, log retrieval, SQL, environment changes, restarts or deployments were performed.

## OTP logging source review
- `apps/api/src/main.ts` configures pino-http redaction for request/response bodies and authentication/verification fields, including OTP, code, verificationCode, passwords, tokens and secrets. The request serializer also sanitizes URLs, query strings and sensitive route parameters.
- `apps/api/src/modules/notifications/otp-delivery.service.ts` logs channel and delivery outcome only; provider exceptions are reduced to a sanitized error class. It does not log raw provider error messages, recipient or OTP.
- `apps/api/src/modules/identity/identity.service.ts` logs masked phone/email identifiers in OTP request and verification paths; source inspection found no log statement interpolating the OTP itself.
- Resend and SMTP providers log masked recipients and delivery metadata, not OTP values. Twilio/WhatsApp providers log request outcome and sanitized errors; OTP appears only in outbound message payload construction, not log statements.
- The mock provider stores codes in memory for internal test retrieval and has explicit opt-in constraints; source says it does not log code values.
- Existing unit regressions include `otp-delivery-log-redaction.spec.ts`, `otp-redaction.spec.ts` and `otp-security-remediation.spec.ts`. They were inspected but deliberately not executed in this staging audit.
- Conclusion: current `develop` source contains substantial OTP log-redaction protections and regression tests. This does **not** establish that the earlier Render plaintext-log finding is resolved in the deployed service. The currently live Render deploy still points to commit `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6` (28 Dec 2026), which predates the current develop changes. Do not claim runtime remediation until an authorized deployment and post-deploy verification are separately approved.

## Worker registration and staging metadata
- Worker providers are registered inside the API Nest modules; the inspected Render workspace has one `scs-api-staging` web service and no separate `background_worker` service.
- Source worker modules fail closed behind explicit environment flags, including `AUTO_COMPLETE_WORKER_ENABLED`, `P13_WORKER_ENABLED`, `SHIPPING_CARRIER_WORKER_ENABLED`, `CARRIER_LABEL_CLEANUP_WORKER_ENABLED`, `PAYMENT_EXPIRY_WORKER_ENABLED`, `PAYMENT_PROOF_CLEANUP_WORKER_ENABLED`, `MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED`, and `MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED` plus its rollout selector.
- The Render API service-level environment-variable name list did not include those worker flags. The tool omits variables inherited from linked environment groups, so this is not proof of the effective runtime values. No values were read.
- Render service metadata: service `srv-daklr78ae00c73bstr50`, branch `develop`, auto-deploy disabled, start command `pnpm --filter @scs/api start:prod`, single instance. Latest listed live deploy is commit `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`. No service restart or deployment was triggered.
- Conclusion: no separate Render worker exists in the inspected workspace, but worker code is embedded in the API process and may be activated by environment flags. Effective linked-group values and runtime behavior remain unverified.

## Remaining read-only actions
1. Establish whether the Render service uses linked environment groups and obtain an authorized inventory of effective worker flag names/values without exposing secrets; until then, activation remains unknown.
2. Correlate historical plaintext OTP log timestamps with deployed revisions and provider/logging paths, without copying OTP values into notes.
3. Inspect the complete database grants inventory and confirm the API connection/access model before designing any least-privilege remediation. Keep RLS and grants unchanged.
4. Document startup migration/seed behavior and safe backup/rollback prerequisites. Do not restart or deploy.
5. Do not run OTP tests against staging or contact providers until the deployed revision and redaction protections are separately verified.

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

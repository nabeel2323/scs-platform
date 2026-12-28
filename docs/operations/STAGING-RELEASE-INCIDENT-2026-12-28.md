# Staging release incident — 28 December 2026

## Executive summary

Two unintended staging releases were triggered because `.github/workflows/ci.yml` automatically invoked the staging release workflow on successful pushes to `develop`. The release workflow performs database migrations, RBAC seeding, runtime-role rotation/retirement and a Render deployment. These operations were not authorized as part of the Arabic-first localization work.

No production deployment is evidenced by these runs. The available logs show no RLS policy changes, but they do show runtime-role and grant/default-privilege changes. No rollback or privilege restoration has been attempted.

## Confirmed executions

### Run #52277303855

- Triggering develop commit: `7f6bf38ba024b143eb640018407b3d21c8b7010d`.
- Migration runner reported 85 migrations and all 85 already applied at that point.
- RBAC seed reported 91 permissions and 8 roles; existing role permissions were reported preserved.
- Runtime role provisioned: `scs_rt_52277303855_1`.
- Render deployment: `dep-dcp4dvec6qcc73a599bg`; deployment reached LIVE and readiness passed.
- The final runtime-role retirement script disabled older `scs_rt_*` roles and revoked associated table, sequence, function, schema, database-connect and default privileges. This is a database grant/role mutation.

### Run #52284610195

- Triggering develop commit: `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`, integrating PRs #362–#364.
- Migration runner reported the earlier 85 migrations already applied and applied migration `0086_users_locale_default_arabic.sql`.
- RBAC seed ran; the earlier observed state was 91 permissions and 8 roles. Preserve the distinction between seed log output and a complete before/after database diff.
- Runtime role provisioned: `scs_rt_52284610195_1`.
- Render deployment: `dep-dcp5f2btqb8s739r2f2g`; readiness endpoint `/v1/readyz` returned HTTP 200.
- The runtime-role retirement script ran again, disabling older runtime roles and revoking associated grants/default privileges.

## Scope and evidence limits

- These were staging releases; no production deployment is evidenced in the reviewed workflow runs.
- No RLS policy alteration appears in the reviewed job logs. This does not substitute for a complete database audit.
- Runtime role changes and grant/default-privilege revocations are explicitly evidenced. Do not claim that no database writes occurred.
- No rollback, grant restoration, role reactivation or database repair has been attempted. Preserve the current state pending a separately reviewed recovery plan.
- Render staging auto-deploy remains disabled; the deployments above were initiated by the release workflow.

## Corrective control

PR #366, **fix(ci): require explicit opt-in for staging releases**, merged to `develop` as merge commit `940c99eb12726ef9eb09351e44825b328a58147a`.

The workflow now requires all of the following before invoking the staging release:

1. `workflow_dispatch` event.
2. Explicit `release_staging=true` input.
3. `develop` ref.
4. Correct repository identity.

Ordinary pushes and PR merges must not invoke staging release. Exact-head CI run #52297916955 passed all 10 required jobs; its Trigger Staging Release job was skipped. The first subsequent develop push run, #52300760670 on merge commit `a3c5cfc9bdb60f22c5279166dbad3844306ef620`, was still pending when this incident report was prepared. Verify that its release job is skipped before declaring the post-merge push behavior fully observed. Do not manually dispatch the release workflow.

## Separate staging audit findings

The user-supplied audit artifact `Advanced UX Enhancement Prompt.txt` reports these additional findings. They are recorded as reported observations, not as independently re-verified by this incident report:

- RLS disabled on 111 of 111 tables.
- `anon` and `authenticated` reportedly lack `BYPASSRLS`; `service_role` has it, as expected for a privileged backend role.
- A sampled direct-privilege review reportedly found no ordinary CRUD grants to `anon`/`authenticated` on sampled tables but identified excessive privileges requiring a complete audit.
- 32 public-schema functions were reported; none were marked `SECURITY DEFINER`.
- 55 foreign-key constraints were reported without covering indexes (performance follow-up).
- OTP verification codes were observed in application logs in plaintext; the source-code logging path still needs tracing and redaction.
- No separate Render worker service was observed; whether workers run inside the API process and which flags register them still needs source/runtime tracing.
- The release startup path runs migrations and RBAC seed before API startup.

The RLS/grant review remains explicitly deferred by the user. Do not alter RLS, grants, policies or runtime roles as part of localization or incident documentation.

## Required follow-up

1. Keep the manual-only release gate in place; never dispatch it without a separately reviewed release plan.
2. Reconcile and retain the exact run/deployment evidence above.
3. Trace OTP logging in source, add redaction and regression tests, and verify logs without sending real OTPs or calling providers.
4. Trace worker registration, scheduling and financial-job guards without enabling workers.
5. Prepare a controlled migration/deployment procedure; migration 0086 has already been applied to staging by the unintended run, so do not attempt to apply it again.
6. Leave RLS/grant remediation for its separately authorized review.
7. Do not attempt rollback or privilege restoration without a reviewed recovery plan.

## Localization merge checkpoint

- PR #365 authenticated locale-switcher persistence merged to develop as `a3c5cfc9bdb60f22c5279166dbad3844306ef620`; exact-head PR CI run #52285251519 passed all 10 required jobs.
- PR #366 safety gate merged as `940c99eb12726ef9eb09351e44825b328a58147a`; exact-head CI run #52297916955 passed all 10 required jobs.
- Main remains unchanged at `f14a6916c4ff29230838271f294a9012e3010f8f`. Localization is incomplete; do not promote to main.

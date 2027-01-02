# Render staging read-only verification — 2 January 2027

**Scope:** Read-only inspection of Render workspace `My Workspace` after explicit operator confirmation. No service configuration, environment variables, deployment, logs, workers, database or staging data were changed.

## Workspace and service identity

- Workspace: `My Workspace` (`tea-daklf0rm8hqs73f0s2p0`).
- Service: `scs-api-staging` (`srv-daklr78ae00c73bstr50`), type `web_service`.
- Repository: `https://github.com/nabeel2323/scs-platform`.
- Configured branch: `develop`.
- Region: Frankfurt; plan: Free; instance count: 1.
- Service URL: `https://scs-api-staging.onrender.com`.
- Health check: `/v1/readyz`.
- Service is not suspended; maintenance mode is disabled.
- Auto-deploy is disabled (`autoDeploy=no`, `autoDeployTrigger=off`).

## Latest deployment observed

Render returned the following as the latest deployment and marked it `live`:

- Deploy: `dep-dcp5f2btqb8s739r2f2g`.
- Commit: `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`.
- Commit message: merge of PR #364, Flutter Arabic-first localization foundation.
- Deploy started: `2026-12-28T12:35:21Z`.
- Deploy finished: `2026-12-28T12:37:38Z`.

The service's current configured start command is:

```bash
pnpm --filter @scs/api start:prod
```

Build command:

```bash
corepack enable && pnpm install --frozen-lockfile && pnpm --filter @scs/api build
```

The observed start command does not itself contain a migration or RBAC-seed wrapper. This is consistent with the source review that `start:prod` runs `node dist/main` and production-like startup validates DB identity/TLS rather than applying migrations or seeds. This is a source/configuration observation, not proof of every runtime startup event.

**Staleness finding:** the live deployment is still on the 28 December commit above. It therefore does not represent the later 2 January `develop` state reviewed in this project continuation. Auto-deploy is disabled, so later branch updates do not automatically refresh staging. No deploy was triggered.

## Environment-variable name inventory

Render's service-level environment-variable listing returned key names only; no values were requested or read. Relevant direct service keys include:

- OTP/auth: `EMAIL_PROVIDER`, `FLAG_AUTH_EMAIL_OTP`, `OTP_CHANNELS`, `OTP_HMAC_SECRET`.
- Logging: `LOG_LEVEL`.
- Other direct keys include database, Redis, JWT, SMTP/Resend, S3 and bootstrap-owner configuration. Their values were not inspected or copied.

None of the reviewed business-worker opt-in flag names appeared in the direct service-level key list. **This does not establish that those flags are unset**, because Render's service-level listing explicitly excludes variables inherited from linked environment groups. The available service response did not provide the linked-group variable inventory. Effective worker activation therefore remains unverified. Do not infer that workers are off from this partial list.

The workspace contains one web service and no separate background-worker service. The source architecture registers business worker providers inside the API process, so absence of a separate Render worker service does not prove that in-process workers are inactive.

## OTP log finding — runtime correlation remains open

The source review on current `develop` found Pino request/response redaction and OTP-specific redaction tests, plus masked/generic OTP service logging. However, the live Render deployment is the older 28 December commit. The deployment metadata alone cannot establish whether the deployed revision includes the source-level remediation.

No application log contents were retrieved in this verification. This was deliberate: raw log retrieval could expose historical OTP values or recipient identifiers. Consequently, the historical plaintext-OTP observation has **not** been correlated to a timestamp, log event or deployed source revision. Do not claim runtime remediation based only on current source. A safe next investigation must use a redaction-aware procedure that does not retrieve, display, copy or persist OTP values.

## Operational conclusions and boundaries

1. Staging is running an older deployment than current `develop`, and automatic deployment is disabled.
2. The direct service environment-variable names do not show the reviewed worker opt-in flags, but linked environment-group variables remain unknown; worker activation is not established.
3. The configured production start command is `pnpm --filter @scs/api start:prod`; no migration/seed wrapper is visible in the configured command.
4. The historical OTP logging issue remains uncorrelated at runtime. No raw logs or OTP values were retrieved.
5. No deployment, restart, environment change, worker activation, provider/OTP call, database operation, staging write, cleanup or other mutation was performed.

## Exact next actions

1. Continue the read-only API tenant/permission authorization matrix and preserve the separate RLS/grant/role authorization boundary.
2. Determine, through an approved metadata-only path, whether the staging service is attached to environment groups and whether those groups contain worker flag **names**; never inspect or reveal values.
3. Establish the deployed revision's OTP logging behavior without retrieving OTP values. If safe correlation cannot be achieved through metadata or redacted aggregates, record the runtime observation as unresolved rather than exposing raw logs.
4. Keep staging deployment separately gated. If/when deployment is authorized, first document migration/backup/rollback behavior and verify the exact target commit; do not treat this read-only audit as deployment approval.

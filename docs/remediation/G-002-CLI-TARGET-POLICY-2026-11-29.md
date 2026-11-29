# G-002 CLI database target policy — 29 November 2026

**Status:** policy proposal for the remaining direct PostgreSQL CLI assurance gaps  
**Scope:** source-level policy only. No credentials, database connection, staging release, migration, seed, reset, role grant, or production action is authorized or performed by this document.

## 1. Why separate policies are required

The current CLI set has materially different purposes and authority:

- Schema migrations require DDL rights over application objects.
- Platform RBAC seed creates/updates role and permission reference data.
- Catalog seed writes product taxonomy/catalog records and selects a data profile.
- Database access audit and migration-ledger verification are read-only.
- Bootstrap token issuance is a privileged, one-time identity operation.
- Reset is destructive and local-only.
- Staging bootstrap tools have their own explicit target/role/TLS contract.

A single permissive target guard would either leave bypasses or break legitimate least-privilege workflows. Keep policy purpose-specific and make every standalone command enforce its own preflight; a wrapper is not a security boundary for a command that can be invoked directly.

## 2. Environment policy

| Environment | Target rule | Approval | TLS | Default disposition |
|---|---|---|---|---|
| Development | Only loopback or explicitly named local container host; exact database name required | Explicit command-specific confirmation for writes/destructive operations | Verified TLS when configured; local socket/container may use local transport | Allow only local/test data |
| Test / CI | Only disposable test service/DB; exact expected database name; reject production/staging URL patterns as a secondary signal | CI execution context plus test-only confirmation; no manual override to a shared target | Follow test service policy; do not silently downgrade if CA is required | Allow only disposable test data |
| Staging | Exact target DB name supplied separately from DATABASE_URL; compare against current_database() on the connected session | Purpose-specific exact approval token naming the DB | CA required and pg_stat_ssl.ssl must be true | Deny until purpose-specific variables and least-privilege role are configured |
| Production | No standalone CLI invocation | Approved release workflow only, with exact target approval | Verified TLS mandatory | Deny by default; no manual bypass |

SCS_ENVIRONMENT must be explicit. Never infer environment from a URL substring, host name, or NODE_ENV fallback. Host checks are defense-in-depth, not a substitute for querying the identity of the actual connected session.

## 3. Purpose-specific command policy

### 3.1 Migrations (migrate-pg.ts)

- Require explicit environment and expected database name.
- Local/test: restrict to local/disposable targets and require an explicit migration confirmation.
- Staging: require exact staging DB approval, verified TLS, session_user = current_user, and a dedicated migration principal.
- Do not yet hard-code a blanket "no CREATEROLE" migration rule. Migration 0076 conditionally creates `anon` and `authenticated` roles, so a fresh target without those roles needs role-creation authority; it also revokes table/sequence grants and alters default privileges for `current_user`. Migration 0013 creates the `partman` schema and installs `pg_partman`. These are concrete capability requirements that must be reconciled with the actual managed-Postgres/Supabase role contract.
- Preferred least-privilege design to evaluate: pre-provision required extension and API roles through the platform's supported database administration path, then make the migration runner preflight their existence and run with a dedicated migration owner/member role that has only required DDL/ownership privileges. If the managed platform requires elevated capability for extension installation or role creation, isolate that bootstrap operation rather than silently granting a general superuser. Do not infer that the current `postgres` credential has or lacks any particular flag.
- The migration role may legitimately need ownership or membership over objects it alters/drops; do not reuse the staging bootstrap/read-only audit policy that forbids all public object ownership.
- Make connected identity failure fatal before acquiring the advisory lock or applying any SQL, once the required capability contract is proven. Keep advisory lock, transaction-per-migration and ledger semantics.
- Production: only the release workflow may invoke it; keep disabled until the workflow passes the exact target/approval and role checks.

### 3.2 Platform RBAC seed (seed-pg.ts)

- Separate local/test, staging bootstrap, and production policy.
- Local/test: local/disposable target only, explicit environment and seed confirmation.
- Staging: only through the explicit staging bootstrap sequence or an independently guarded standalone invocation; exact target, verified TLS, non-privileged bootstrap/seed role, and an allowlist of RBAC tables.
- Production: deny by default; do not make the standalone seed CLI a general production mutation path.
- Preserve the transaction-scoped operator actor and idempotent seed semantics, but do not treat actor attribution as target authentication.

### 3.3 Catalog seed (seed-catalog.ts)

- Use the same environment/target checks as RBAC seed, but a distinct catalog-seed principal and table allowlist.
- Require CATALOG_SEED_PROFILE explicitly for staging/production; remove the implicit production profile default. Local/test may explicitly choose demo or production catalog fixtures only after a confirmation token names the profile and database.
- Keep db:seed:catalog:demo isolated from real catalog profiles.
- Staging/production catalog changes must be deliberate, exact-target operations; they must not run as a side effect of a generic bootstrap unless explicitly in the release plan.

### 3.4 Read-only audit (audit-db-access.ts)

- Require explicit environment and exact expected DB name.
- Always begin READ ONLY before application/catalog inspection and set an audit actor.
- Staging/production: exact target approval, verified TLS, matching session/effective identity, and reject superuser/BYPASSRLS/CREATEROLE/CREATEDB and schema/table ownership for the audit principal.
- Local/test: only local/disposable DB.
- Never print DATABASE_URL, credentials, or personal/application rows.

### 3.5 Migration-ledger verifier (verify-migration-ledger.mjs)

- Treat as a read-only audit command with the same exact-target, approval and TLS requirements as audit-db-access.ts.
- The current release workflow invokes this verifier in staging but does not pass the dedicated read-only target/approval variables. Do not harden the script alone and leave the release workflow broken; update the workflow contract and secrets/vars together.
- Keep the verifier SELECT-only; fail closed if target identity cannot be proven.

### 3.6 Bootstrap token issuance

- Retain its existing explicit environment, production confirmation, TLS and role identity checks.
- PR #187 now adds the exact staging target/database approval using the existing staging bootstrap guard on the same issuing connection. It is pending its single CI run at this checkpoint; no actual staging target values are configured.
- Keep bootstrap-token authority separate from routine migration/seed authority.

### 3.7 Reset and local Docker tools

Already hardened in PR #184:
- db:reset: development/test only, local Docker endpoint, UAT confirmation, exact destructive token.
- db:demo: development/test only, local Docker endpoint, UAT and demo-seed confirmations.
- legacy local migrate.ts: local Docker endpoint and exact migration confirmation.
- dev:proxy: local Docker endpoint and UAT confirmation before binding.
- obsolete P12 direct DB probes retired; maintained integration tests are the supported regression path.

## 4. Release workflow contract

The staging release workflow must not run migration/seed/audit commands until it can supply purpose-specific, non-empty configuration for:

- expected staging database name;
- migration approval token;
- migration principal identity and DDL grants;
- platform-seed approval and principal;
- catalog-seed profile, approval and principal (if catalog seeding is part of release);
- read-only audit/ledger target approval;
- verified CA path.

Use separate secrets/variables for migration, RBAC seed, catalog seed and read-only audit. Never reuse one generic approval token across different write/read purposes. If any required input is missing, the release job must fail before opening a connection. Do not add a permissive fallback.

## 5. Required tests before implementation is considered complete

1. Missing environment, expected DB, approval, or CA fails before mutation.
2. A URL that points to a remote host is rejected for local/test.
3. Connected current_database() differing from expected DB fails closed.
4. TLS absent/unverified fails staging/production checks.
5. session_user/current_user mismatch and superuser/BYPASSRLS/CREATEROLE/CREATEDB fail.
6. Migration role with required DDL privileges succeeds; migration role with unrelated role/database administration privileges fails.
7. RBAC seed principal can mutate only its allowlisted tables.
8. Catalog seed principal can mutate only catalog allowlisted tables and must name its profile.
9. Audit and ledger verifier run in READ ONLY and cannot mutate.
10. Standalone invocations enforce the same policy as release wrappers.
11. The release workflow is tested with missing secrets and wrong target values; both must fail before any migration or seed.
12. All policy tests use mocked connections or disposable CI databases; never validate by connecting to the user's staging/production database.

## 6. Current open findings and safe next action

| Command | Current gap | Next bounded change |
|---|---|---|
| migrate-pg.ts | Identity diagnostic errors are non-fatal; CA optional | Implement environment-specific migration identity gate after defining migration-owner role grants |
| seed-pg.ts | No standalone exact-target/role preflight; CA optional | Add RBAC-seed purpose guard and allowed-table role policy |
| seed-catalog.ts | No standalone exact-target/role preflight; CA optional; profile defaults to production | Add catalog-seed purpose guard and explicit profile requirement |
| audit-db-access.ts | Read-only, but no exact target/approval gate; CA optional | Add read-only audit target guard and mandatory verified TLS for staging |
| verify-migration-ledger.mjs | Read-only, but no exact target/approval gate; CA optional | Update script and release workflow contract together |
| bootstrap-issue-token.ts | Staging exact DB approval was missing | PR #187 adds exact staging target/approval and same-session role/TLS checks; merge only after CI passes |

**Do not mark G-002 CLI target assurance fully closed until these policy-dependent gaps are implemented and tested.** The PR #183 shipment actor-scope remediation and PR #184 local Docker target hardening are merged, but they do not close the remaining migration/seed/read-only CLI policy findings.


## Implementation checkpoint — read-only audit target enforcement, 29 November 2026

The standalone `scripts/audit-db-access.ts` entrypoint now enforces the read-only staging policy before connecting: explicit `SCS_ENVIRONMENT=staging`, exact `SCS_STAGING_READ_ONLY_AUDIT_DATABASE`, matching `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL`, `DATABASE_URL`, and mandatory verified CA TLS. After connecting, it calls the existing `assertStagingReadOnlyAuditTarget` helper to verify `current_database()`, matching session/effective role, non-superuser/non-BYPASSRLS/non-CREATEROLE/non-CREATEDB, non-owning role, and `pg_stat_ssl.ssl=true`; then begins READ ONLY and establishes the transaction-local audit actor.

The manual `.github/workflows/db-access-audit.yml` now passes the exact database and approval from staging environment variables `SCS_STAGING_READ_ONLY_AUDIT_DATABASE` and `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL`, and shell-validates both before running the CLI. If either variable is absent/mismatched, the workflow stops before invoking the script or opening a database connection. No staging workflow was dispatched. Existing unit tests for the shared helper cover missing/wrong target, wrong environment, unsafe role attributes, database mismatch, TLS and actor setup.

This closes the standalone read-only audit CLI's target/role/TLS assurance gap once those two staging environment variables are configured with the actual database name and exact approval token. The migration, RBAC seed, catalog seed, and migration-ledger release workflow gaps remain open; do not claim all G-002 CLI assurance is closed.


## Bootstrap token CLI exact staging target guard — 29 November 2026

The operator `bootstrap-issue-token.ts` CLI now reuses the existing `assertStagingBootstrapTarget` policy on the exact issuing PostgreSQL client when `SCS_ENVIRONMENT=staging`. Before the token issuance transaction, the helper requires `SCS_STAGING_BOOTSTRAP_CONFIRM=true`, an explicit `SCS_STAGING_BOOTSTRAP_DATABASE`, and exact `SCS_STAGING_BOOTSTRAP_APPROVAL=I_APPROVE_STAGING_BOOTSTRAP:<database>`; after connect it verifies `current_database()`, session/effective role equality, rejects superuser/BYPASSRLS/CREATEROLE/CREATEDB and public schema/table ownership, and requires verified TLS. The CLI cannot issue a staging bootstrap/recovery token against an unapproved or mismatched target.

Added unit coverage for successful approved staging target, missing approval (before identity query), wrong connected database, and unsafe role/TLS. This reuses the existing staging-bootstrap policy and does not introduce a new secret or infer the actual staging database. The required target/approval values are not configured here; no database connection or token issuance was performed. Production continues to use its existing explicit `--confirm-production` and production-like identity checks; no production behavior was broadened.


## Migration privilege contract correction — source evidence, 29 November 2026

A focused review of migrations 0013 and 0076 shows the earlier blanket prohibition on `CREATEROLE` for the migration principal was premature and must not be implemented as written:

- Migration 0013 creates schema `partman` and runs `CREATE EXTENSION IF NOT EXISTS pg_partman WITH SCHEMA partman`. The required managed-Postgres capability for extension installation must be confirmed; do not assume an ordinary schema owner can install it.
- Migration 0076 conditionally creates `anon` and `authenticated` roles when absent. On a fresh target, that requires role-creation authority. It then revokes table/sequence privileges and alters default privileges for `current_user`, so the migration identity needs appropriate ownership/grantor authority for those operations.
- Therefore the migration role contract cannot be reduced to "no CREATEROLE/no ownership" without first pre-provisioning these objects/roles and proving the extension capability path. A dedicated migration owner/member role may need controlled ownership; that is materially different from a read-only audit or bootstrap principal.
- No role or grant changes were made, no live identity was queried, and no database was connected. The exact role contract remains blocked on the actual staging/Supabase capability model. Prefer a preflight that proves extension and role prerequisites exist, then a least-privilege DDL role; do not guess current flags or grants.

This correction supersedes the blanket negative-role recommendation in §3.1 until the prerequisite/role model is validated with disposable CI and actual managed-platform documentation/configuration. It does not authorize a staging migration.


## Follow-up: migration-ledger verifier exact-target enforcement — 29 November 2026

PR #187 is now merged to develop at `57be24ebb34733cc5be5c9fe8ee243435e43d651`; its PR CI run `46279426136` passed all 10 mandatory jobs. The post-merge develop CI run `46281792071` was still running at the time this checkpoint was prepared. Staging release remained disabled by the explicit `false &&` safety hold in `ci.yml`.

A follow-up branch now hardens `verify-migration-ledger.mjs` as a true read-only target-bound verifier:

- Only explicit `SCS_ENVIRONMENT=staging` or `test` is accepted; all other environments are denied.
- Staging requires the same dedicated read-only audit target and exact approval variables as the standalone audit, plus a non-empty CA file before a connection is opened. After connect, the same session is checked for exact `current_database()`, matching session/effective role, no superuser/BYPASSRLS/CREATEROLE/CREATEDB, no public schema/table ownership, and verified TLS.
- Disposable tests require explicit confirmation, an exact database name and loopback PostgreSQL host; connected `current_database()` must match.
- The verifier now holds one connection for the complete operation, begins `READ ONLY`, sets a transaction-local audit actor, and runs every ledger/table query on that same client. It no longer opens and closes one connection before querying through a separate pool session.
- The release workflow validates the existing staging read-only database/approval variables in its read-only validate job before database-release, and passes them to the ledger verifier. Missing or mismatched values fail before a DB connection. This reuses existing audit-purpose variables rather than inventing actual DB/role values.
- Integration coverage was adapted to disposable loopback Postgres and adds a no-connect test for missing staging approval. No staging workflow was run and no database was connected.

This closes the source-level ledger verifier bypass when the protected staging variables are configured. It does not resolve the migration and RBAC/catalog seed principal capability contracts. The migration runner still needs evidence-backed DDL role policy; RBAC seed needs a dedicated role/table privilege contract; catalog seed is not part of the release sequence and must remain explicitly invoked. Do not mark G-002 fully closed yet.


### Dedicated read-only database credential correction — 29 November 2026

A final workflow cross-check found that the previous release workflow still supplied the migration credential to the ledger verifier, despite the verifier's non-owning/read-only role requirements. This has been corrected in the current branch:

- New protected staging secret `STAGING_READ_ONLY_AUDIT_DATABASE_URL` is required by the release validate job before any database-release work.
- The release ledger verifier explicitly receives that read-only URL, not `STAGING_DATABASE_URL` (the migration credential).
- The manual `db-access-audit.yml` workflow also uses `STAGING_READ_ONLY_AUDIT_DATABASE_URL`.
- The existing exact target/approval variables remain required; the read-only role must match the helper's restrictions after connection.

The new secret is not configured or inferred here. If it is absent, release validation fails before opening a database connection. No staging workflow or DB connection was run.


### Exact read-only role identity added — 29 November 2026

The read-only ledger and manual audit contracts now also require `SCS_STAGING_READ_ONLY_AUDIT_ROLE` as an explicit staging environment variable. The connected `session_user` and `current_user` must both equal that exact role name, in addition to the exact database, approval, TLS, non-privileged flags and non-owning public-schema/table checks. The read-only audit workflow and release validation both require/pass the role variable. The new secret `STAGING_READ_ONLY_AUDIT_DATABASE_URL` is the actual connection credential used by both workflows; it is not the migration URL. Neither the role name nor secret value was guessed or configured. Missing configuration fails before the connection.


## Implementation checkpoint — migration and seed CLI target enforcement

The current grouped branch `fix/g002-migration-rbac-catalog-target-guards` adds `apps/api/infra/drizzle/cli-target-guard.ts` and applies it to the three standalone direct PostgreSQL CLIs.

### Implemented source controls

- All three CLIs require explicit `SCS_ENVIRONMENT`; only `staging`, `test`, or `development` is allowed. Production and unknown environments are denied.
- Test/development require an explicit confirmation, exact expected database and role, and a loopback-only PostgreSQL URL. CI's full migration gate now supplies its disposable `scs_test` database, role `scs`, and explicit test confirmation.
- Staging requires a purpose-specific expected database, role and approval token plus a non-empty CA file before pool creation. The connected session must report the exact expected database and both `session_user` and `current_user` must match the exact purpose role; staging TLS must be verified on that same connection.
- Migration runner preflights the existing `anon` and `authenticated` roles and `pg_partman` extension. If prerequisites are missing, the connected role must have the relevant capability and an additional exact elevated-role approval token; no generic prohibition on migration DDL ownership/CREATEROLE is imposed. This is not a claim that every migration privilege has been proven in advance; any remaining DDL permission failure occurs before/within the migration's transaction and remains a release blocker.
- RBAC seed's staging role must not be superuser, BYPASSRLS, CREATEROLE, CREATEDB, public-schema owner, or public-table owner; it must have SELECT/INSERT on only the three seed target tables checked by the helper: `permissions`, `roles`, `role_permissions`.
- Catalog seed requires an explicit `CATALOG_SEED_PROFILE`; demo profile is denied on staging. Its staging role must not be superuser/BYPASSRLS/CREATEROLE/CREATEDB or public-schema owner, must own only `public.categories` (required by its unique-index creation), and must have SELECT/INSERT/UPDATE on the catalog table allowlist. Demo-only org/user/store/warehouse/offer tables are checked only for a non-staging demo profile.
- The release workflow now validates purpose-specific migration and RBAC seed database/role/approval variables and the separate `STAGING_RBAC_SEED_DATABASE_URL` secret in the read-only validate job before the database-release job. Migration continues to use `STAGING_DATABASE_URL`; RBAC seed uses its separate credential; ledger verification continues to use `STAGING_READ_ONLY_AUDIT_DATABASE_URL`. The CI migration gate explicitly identifies its disposable test database and role.

### Required protected staging configuration (not configured by this change)

- Migration variables: `SCS_STAGING_MIGRATION_DATABASE`, `SCS_STAGING_MIGRATION_ROLE`, `SCS_STAGING_MIGRATION_APPROVAL=I_APPROVE_STAGING_MIGRATION:<database>:<role>`; optional elevated approval `I_APPROVE_ELEVATED_STAGING_MIGRATION:<database>:<role>` only if the preflight detects missing role/extension prerequisites and the connected migration role has the required capability.
- RBAC seed variables: `SCS_STAGING_RBAC_SEED_DATABASE`, `SCS_STAGING_RBAC_SEED_ROLE`, `SCS_STAGING_RBAC_SEED_APPROVAL=I_APPROVE_STAGING_RBAC_SEED:<database>:<role>`; secret `STAGING_RBAC_SEED_DATABASE_URL` must connect as that exact role.
- Catalog seed variables for any deliberate standalone staging run: `SCS_STAGING_CATALOG_SEED_DATABASE`, `SCS_STAGING_CATALOG_SEED_ROLE`, `SCS_STAGING_CATALOG_SEED_APPROVAL=I_APPROVE_STAGING_CATALOG_SEED:<database>:<role>`; caller must explicitly set `CATALOG_SEED_PROFILE=production`. No release workflow invokes catalog seeding.
- Existing read-only ledger/audit target/role/approval and separate read-only URL requirements remain unchanged.

These names and policies are source contracts only. No actual Supabase database name, role, password, grant, secret or environment variable value was inferred, created or configured. The staging release path remains hard-disabled in `ci.yml`; no manual release/audit workflow was dispatched and no database was connected. This PR closes the source-level pre-connect and same-session target/role gaps for these CLIs but does not certify actual staging credentials or all migration DDL grants. G-002 must remain open until the protected environment is configured and its contracts are validated through disposable tests and the approved managed-Postgres administration path.


## Implementation correction — migration role approval and exact principal separation

The implementation requires the elevated migration approval whenever the connected migration role has `SUPERUSER` or `CREATEROLE`, not only when prerequisite objects are absent. If `anon`, `authenticated`, or `pg_partman` is missing, the preflight additionally verifies the relevant role capability before allowing the migration sequence to proceed. A missing extension without superuser authority fails closed and must be provisioned through the managed database administration path. The exact token is `I_APPROVE_ELEVATED_STAGING_MIGRATION:<database>:<role>`.

The release validate job also rejects reuse of the same role name or connection credential among migration, RBAC seed, and read-only audit. It requires three distinct role identities and three distinct connection strings, in addition to the exact target/approval variables and separate `STAGING_RBAC_SEED_DATABASE_URL`. This check runs before the database-release job.


## Final compatibility and grant-boundary corrections — 29 November 2026

- The staging migration, RBAC seed and read-only audit target database variables must all name the same exact database. Release validation rejects mismatches before the database-release job. It also rejects reused role names or connection URLs across those three purposes.
- RBAC seed table grants are now checked as an actual public-table privilege inventory: the role must have SELECT/INSERT on `permissions`, `roles`, and `role_permissions`; it must have no write/DDL privileges on any other public table and no unnecessary UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER on the allowed tables. Read-only SELECT on unrelated tables is permitted.
- Catalog seed grants are similarly checked against the production catalog allowlist: SELECT/INSERT/UPDATE on the catalog tables only, no write/DDL privileges outside the allowlist, and no public schema/table ownership or elevated role flags. The catalog role no longer needs to own `categories`.
- Moved `uq_categories_platform_slug` index creation out of the catalog seed transaction into migration `0078_platform_category_slug_uniqueness.sql`. Migration 0078 fails with an actionable message if duplicate global category slugs already exist, then creates the partial unique index. This keeps DDL authority with the migration principal and lets the catalog seed principal remain DML-only.
- Local development supports loopback PostgreSQL by default and an explicitly named local container hostname only via `SCS_LOCAL_DATABASE_HOSTS`. The production-shaped local Compose migration service explicitly identifies its local `postgres` service as the only allowed host. `.env.example` now includes the local database confirmation/target values and uses the dev Compose host port 25433.
- Refactored `db:bootstrap:staging` to run its existing guarded target preflight, invoke RBAC seed with the separate `STAGING_RBAC_SEED_DATABASE_URL`, then invoke the four existing bootstrap writers with the original bootstrap `DATABASE_URL`. This preserves the one-time bootstrap sequence while separating the routine RBAC seed principal.
- Added explicit `db:seed:catalog:production` command; the catalog seed CLI still requires an explicit profile, and staging rejects demo profile.

These are source-level controls only. The actual protected staging database names, roles, credentials, grants and approval values remain unconfigured/unverified. No DB connection, migration, seed, reset, staging workflow, deployment, provider call or worker activation occurred. Staging release remains hard-disabled. The final grouped PR #189 head (`ceb2cbb774ba5056ef063b58d63465d25d86d5b1`) was validated by consolidated CI run #1866 (`46297475363`): all 10 mandatory GitHub Actions jobs passed; k6 and staging release were skipped. PR #189 was squash-merged to develop at `372343fffa13b91042bf86a4f24a7b4c142e1c8b`. This validates the source/test change on disposable CI infrastructure only; it does not verify live staging credentials, grants, database catalog state or authorize a staging release.


## Migration runner compatibility correction — 29 November 2026

The first full-apply CI attempt showed that the current migration SQL statement splitter does not safely execute a PL/pgSQL dollar-quoted `DO` block in migration 0078 (dry-run only validated ordering and did not execute the block). Migration 0078 has therefore been reduced to one plain `CREATE UNIQUE INDEX IF NOT EXISTS` statement. If duplicate global category slugs exist, PostgreSQL's native unique-index build error aborts the migration transaction and reports the duplicate key; operators must reconcile those rows before retrying. No custom preflight message is claimed. This keeps the migration compatible with the existing runner without broadening parser scope in this change.

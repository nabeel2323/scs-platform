## Release promotion update — 29 December 2026

- PR #387 successfully promoted `develop` to `main`.
- Merge commit on main: `493db98644455747dfb7fb727cdfe62263e97c61`.
- Post-merge main CI run #52535520149 completed successfully, including integration, unit/coverage, migration, contract/codegen and container smoke checks.
- Staging release was skipped; no deployment was triggered.
- PR #388 is the next shared Admin management localization change and remains open against develop. Exact-head CI #52541234177 had passed lint/typecheck, Flutter, migration, boundary and Admin/Web tests (including the new Arabic RTL regression) while API coverage and integration checks remained in progress.
- Next release action: complete PR #388 exact-head checks, merge to develop, verify develop CI, then promote develop to main through a PR and verify post-merge CI. Do not deploy staging without separate authorization.

---

# SCS Platform — 11 December 2026 continuation checkpoint

## Release and integration state

- User explicitly deferred the separate RLS review to future work. Do not start RLS investigation, policy inspection, grant review, or RLS remediation in the current workstream. Preserve the existing database security configuration.
- PR #260 stabilized the Admin Data Quality metrics endpoint by replacing seven concurrent transaction-bound queries with one SQL statement. It merged into `main` as commit `177db204de2d84a210def72d20bbe1688ceba475`.
- PR #261 synchronized that verified fix from `main` back into `develop`; it merged successfully with merge commit `8b86d2cdb30f4b6e65eadbb8151f34cdec5119d9`. The PR head was `177db204de2d84a210def72d20bbe1688ceba475`.
- Main push CI run #2387 (`48832713907`) completed successfully on `177db204`.
- Develop push CI run #2389 (`48837388575`) is for exact merge commit `8b86d2c`. All 10 mandatory code/test/build jobs passed: Lint & Typecheck, Mobile, Migration Full Apply, Web & Admin App Tests, Unit Tests + Coverage Gates, Integration Tests, Boundary Lint, Contract Spec & Codegen, Build, and Container Build & Smoke Test. k6 was skipped by workflow design.
- The develop workflow's staging-release pipeline has started. Its `Validate Release Trigger` stage succeeded; the next `Database Migration & Seed` stage was still waiting/in progress at the time of this checkpoint. Do not call the complete develop workflow or staging release successful until all release stages and the final workflow conclusion are confirmed.
- Existing Render staging API service: `srv-daklr78ae00c73bstr50`, URL `https://scs-api-staging.onrender.com`; auto-deploy is disabled. Last confirmed live deployment before this release was commit `290ee7e6f23d56db934343b218f4e14f3fc253f6`, deploy `dep-dcdrjdgu01pc73bftcr0`. Do not trigger a duplicate manual deploy while the configured release workflow is running. After it completes, verify the deployed commit and health check.
- Supabase staging project ID: `wplsxxevoevzqbgtpctw`. Treat it as the testing database. Do not touch production DB/API. The SQL aggregate used to validate the Data Quality metric definitions was read-only and returned: 713 total products, 713 missing images, 0 missing descriptions, 0 missing categories, 0 missing brands, 0 orphaned variants, and 0 incomplete active offers. No rows were modified.
- After the staging release is confirmed, perform an authenticated Admin acceptance check for `GET /v1/admin/data-quality` in the signed-in Admin session if available. The read-only aggregate alone is not proof that the authenticated endpoint/UI works. Do not claim functional acceptance without that check.

## Admin UI audit remediation

- PR #258 (`implementation/admin-ui-audit-20261211`) merged to develop as `290ee7e6f23d56db934343b218f4e14f3fc253f6`; it was promoted to main by PR #259, merge commit `c81551b0c5f41e1fb66709f06531ea9c1f36ee36`.
- PR #258 addressed ADM-001 through ADM-007: missing Data Quality route/service, parent-first catalog category import and safe parent reference resolution, Returns contrast, Audit Log overflow, management-table/action wrapping, user-detail action styling, and Catalog Import execution-issue labeling.
- Main push CI run #2385 (`48818793522`) passed all mandatory jobs. Main Vercel production-target Web and Admin deployments were READY for `c81551b0`; note the previously established frontend environment mapping: production-target frontend bundles point to the staging Render API, so distinguish Vercel target from API/database environment.
- PR #260 is the follow-up Data Quality query stabilization described above. It changed only `apps/api/src/modules/admin/admin.service.ts`; exact-head CI run #2386 (`48828718049`) passed all substantive jobs before merge.

## Remaining acceptance and operating boundaries

- Do not equate source CI, Vercel deployment readiness, Render health checks, or the read-only Supabase aggregate with authenticated end-to-end Admin acceptance.
- Authenticated merchant/Admin acceptance remains open for profile clearing and verified-organization update summaries; onboarding checkpoint resume/file retry; same-metadata/different-content replacement and identical-content retry; scanner clean/EICAR/unavailable/timeout behavior; S3-compatible copy/checksum/delete; and Admin product editor hydration/variants/media/typed attributes.
- ClamAV service configuration remains unconfirmed because service-level environment inspection did not expose inherited environment-group settings. Do not guess scanner host/version, expose ClamAV publicly, or enable cleanup worker without an approved retention policy. Cleanup worker remains disabled.
- REG-009 country × legal-form × business-activity required-document matrix remains a policy hold: document categories stay optional and reviewer assessment remains manual. Do not invent requirements or auto-approve based on document presence.
- REG-019 permission contract remains: canonical Admin verification queue/detail/review routes require `merchant:verification:review`; legacy `/v1/admin/verifications` alias uses `admin:merchants:read`. Do not change permissions without an explicit access matrix.
- Do not make production DB/API changes. No production data repair, import retry, approval, reconciliation, account/security change, or live object-storage operation is authorized by this checkpoint.

## Workflow preferences

- User asked that project memory be kept current whenever work proceeds; update this repository project memory as part of each meaningful completed work batch.
- Batch related source fixes/tests/docs into as few commits and CI runs as practical.
- Complete normal task steps end-to-end without repeatedly asking for routine approvals. Ask only when a genuinely material decision or policy authorization is required.
- User tests from `main`, and expects completed changes to be integrated into `develop`, then promoted to `main`, with staging updated for testing.
- Keep CI and deployment claims tied to exact commit SHAs and completed run/deploy records. Never report queued, waiting, skipped, or older-SHA checks as successful validation of the current head.

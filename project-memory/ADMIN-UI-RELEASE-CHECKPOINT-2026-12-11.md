# Current verified continuation checkpoint — 29 December 2026

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI state

- `develop`: `171e265416090fb374e96b3f2acb58fe218d841e` (PR #390 merge).
- `main`: `5b2b0ffa59cd778e06f260b3b970179b33e870a0` (PR #389 promotion).
- PR #390 (product moderation Arabic/English localization) merged successfully. Exact-head CI run #52557863739 completed successfully across all required jobs. k6 and staging-release jobs were skipped.
- Post-merge `main` CI run #52557003845 completed successfully across all required jobs; k6 and staging-release jobs were skipped.
- Post-merge `develop` push CI run #52567314249 was still in progress at the last check. Lint/typecheck, Flutter, boundary lint, Web/Admin tests and migration full apply passed; unit/coverage and integration tests were still running.
- PR #391 is open against `develop`: [feat(admin): localize entity management actions](https://github.com/nabeel2323/scs-platform/pull/391). Source head before this memory refresh: `4643b7ec9ed1e2eabec2d433f4d725d365ce8b95`; exact-head CI had not yet appeared when checked. The documentation refresh will advance its head and trigger/refresh PR CI.
- PR #391 covers user status actions, organization memberships, dispute resolution templates, category and brand editors, and offer governance controls. It preserves existing RBAC, self-account protection, role assignment/removal guards, API routes/methods/payloads, required rejection reason, and workflow state gates.
- No staging release or production deployment occurred.

## Binding localization decisions

- Arabic is the default locale; supported locales are exactly `ar|en`.
- Scope is all applications: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile.
- Product content remains bilingual. Arabic uses RTL; English uses LTR.
- Preserve explicit URL and saved locale preferences; do not mass-change existing user preferences or overwrite canonical merchant-entered content.
- New visitors/new accounts default to Arabic when no explicit preference exists.

## Exact next action

1. Complete PR #391 exact-head CI. Fix formatting, typecheck, or test failures before merge.
2. Merge PR #391 into `develop` only when every required check is green; verify the merge SHA and post-merge develop CI.
3. Continue Admin product create/edit form localization, including bilingual fields, validation, media labels/alt text and dynamic attribute controls, while preserving existing save contracts and idempotency.
4. After the validated Admin slices, continue Buyer/Merchant/Flutter coverage and plan manual browser acceptance. The user's earlier report that Arabic was not visible in the UI remains unresolved until visually verified.
5. Keep the staging security work read-only until separately authorized: full grants/access-model inventory, OTP plaintext log source tracing/redaction, worker registration tracing and safe migration/seed deployment documentation.

## Security and release restrictions

Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before security/staging work. Preserve the separate 111/111 and 119-relation RLS-disabled snapshots until scope/time are reconciled. Do not enable RLS indiscriminately, change grants/roles/policies, run SQL remediation, expose service-role credentials, trigger OTP/provider/payment/shipping/notification calls, activate workers, restart/redeploy Render, run business-data writes, clean QA records, or dispatch staging release without the separately reviewed authorization. Plain-text OTP logging remains unresolved; do not run OTP tests until a fix is verified.

---

## Release promotion update — 29 December 2026

- PR #388 shared Admin management localization merged into develop.
- PR #389 promoted develop to main; merge commit/current main: `5b2b0ffa59cd778e06f260b3b970179b33e870a0`.
- PR #389 exact-head CI workflows #52550132148 and #52550175110 passed all required checks; staging release and k6 were skipped.
- Post-merge main CI #52557003845 remains in progress at last verification.
- PR #390 is open against develop at `52563cea8e1b17af6fbc29b641eb2c3487711519`, localizing product moderation actions. Exact-head CI #52557378254 is running.
- Next: finish PR #390 CI, merge to develop only when green, then continue remaining Admin entity actions and create/edit forms. Do not deploy staging without separate authorization.

---

# SCS Platform — 11 December 2026 continuation checkpoint# SCS Platform — 11 December 2026 continuation checkpoint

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

# Current handoff — 28 December 2026 (post-merge)

## Git / CI
- Main: `f14a6916c4ff29230838271f294a9012e3010f8f` (unchanged).
- Develop: `a3c5cfc9bdb60f22c5279166dbad3844306ef620`.
- PR #366 manual-only staging release gate merged at `940c99eb12726ef9eb09351e44825b328a58147a`; exact-head CI #52297916955 green, 10/10 required jobs.
- PR #365 authenticated locale switcher persistence merged at `a3c5cfc9bdb60f22c5279166dbad3844306ef620`; exact-head CI #52285251519 green, 10/10 required jobs.
- Develop push run #52300760670 was pending at last check. First verify its final result and that Trigger Staging Release is skipped under the new workflow gate.

## Immediate priority
1. Verify run #52300760670 to terminal status; staging release must be skipped. If any staging release job runs on an ordinary push, stop and investigate before further merges.
2. Open and merge a documentation-only PR recording the two unintended staging releases and correcting all project-memory checkpoints.
3. Continue broad Arabic/English UI localization and RTL remediation in separate feature PRs. Main remains unchanged.

## Localization status
- Shared `@scs/i18n`, web/admin locale routing and direction, API `ar|en` contract and Arabic defaults for new accounts, Flutter localization root, and authenticated switcher profile persistence are integrated to develop.
- PR #365 makes authenticated shell switchers persist locale through `PATCH /v1/me`; guests remain cookie-only. Existing saved locale values are preserved.
- Remaining: complete Buyer/Merchant/Admin catalogs and screen coverage; RTL logical CSS, typography and bidi audit; bilingual catalog editing/import/export and Arabic search; locale-aware notification templates; remaining Flutter screen translations; Arabic/English browser/mobile acceptance.

## Incident and strict boundaries
- Two unintended staging releases occurred: #52277303855 and #52284610195. Run #522846 applied migration 0086 and ran RBAC seed; both runs deployed staging and retired runtime roles, including grant/default-privilege revocations. Full evidence is in `docs/operations/STAGING-RELEASE-INCIDENT-2026-12-28.md`.
- PR #366 changes release invocation to explicit `workflow_dispatch` + `release_staging=true` on `develop` in the correct repository. Never dispatch without a separately reviewed release plan.
- Do not rollback, restore grants, reactivate roles or modify database state without a reviewed recovery plan.
- No further staging migrations/seeds/backfills/business-data writes, provider/OTP/payment/shipping/notification calls, worker activation or production launch.
- RLS/grant/security-policy review remains deferred; do not change RLS, grants or policies.
- Migration 0086 has already been applied to staging by the unintended release. Do not attempt to reapply it.
- Browser acceptance remains NOT ACCEPTED until the local agent provides authenticated buyer, merchant, admin and role/permission evidence.
- Keep `main` unchanged until localization and acceptance are complete.

## Next implementation sequence
1. Finish post-merge CI/release-skip verification and incident documentation.
2. Translate Buyer/Merchant shell and workflows, then Admin shell and workflows; maintain key parity and locale coverage.
3. Complete RTL layout, font and accessibility remediation.
4. Complete bilingual catalog/search and locale-aware notification rendering (no external provider activation).
5. Translate remaining Flutter screens and test persisted locale switching.
6. Run authenticated Arabic/English acceptance across Buyer, Merchant, Admin and Mobile; only then prepare develop-to-main promotion.
# SCS Platform handoff — 28 December 2026

## Immediate state
- Repository: `nabeel2323/scs-platform`.
- Main testing branch: `main` at `f14a6916c4ff29230838271f294a9012e3010f8f`. Do not promote localization to main yet.
- Develop: `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`.
- PR #361 shared `@scs/i18n` foundation is merged; exact-head CI run `52274423601` passed.
- PR #362 web/admin locale routing shell merged at `385bdc4a15648194a1ee8ac2f91bf78a2372e3d0`; exact-head CI `52279281561` passed all 10 mandatory jobs.
- PR #363 API locale allowlist/new-account Arabic defaults merged at `685115c25459cec37d543c1c8a43c81893f13471`; exact-head CI `52279160945` passed all 10 mandatory jobs. Migration `0086_users_locale_default_arabic.sql` is authored and validated only in disposable CI; it has not been applied to staging/production.
- PR #364 Flutter localization foundation merged at `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`; exact-head CI `52279407898` passed all 10 mandatory jobs. App-wide delegates and locale state exist, but most screens remain English.
- PR #365 authenticated locale-switcher persistence is open/draft; branch `feat/persist-locale-switcher-preference-20261228`, current head `4db732cef68f1f75c059814ae393a5e8165ff9c5`. Exact-head CI pending. It persists switcher selection through `PATCH /v1/me` for authenticated Buyer/Merchant and Admin users; guest selection remains cookie-only.

## Current CI
- Consolidated develop push run `52284610195` is pending on the integrated head `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`; record its terminal result before claiming the integrated branch CI-green.
- The PR-level runs for #362, #363 and #364 are terminal SUCCESS, each with 10 mandatory jobs successful. k6 and Trigger Staging Release were skipped.
- No PR-level run was visible yet for PR #365 at this checkpoint.

## Next actions
1. Recheck develop push run `52284610195` and PR #365 exact-head CI. Fix any failures and do not merge #365 until its latest exact head is green.
2. Merge #365 to develop with a merge commit after successful exact-head CI.
3. Implement bilingual UI message catalogs and translation coverage for Buyer/Merchant and Admin shells, then all user-facing screens and workflows. Include validation/errors, empty/loading states, modal/dialog text, tables, navigation and accessible labels.
4. Complete RTL layout audit using logical CSS properties, Arabic-capable font fallback, form/table/dialog/navigation alignment and bidirectional isolation for IDs/SKUs/phone numbers.
5. Audit and finish bilingual product/category/brand/variant/media editing, import/export and buyer/admin display. Add Arabic title search predicates and appropriate index migration; CI-test migrations only.
6. Localize in-app and notification templates for ar/en without activating or calling external providers.
7. Translate remaining Flutter screens and add mobile locale coverage, formatting and RTL tests.
8. Run end-to-end Arabic and English functional, visual, accessibility and authenticated acceptance for Buyer, Merchant, Admin and Mobile. Only then open a develop-to-main promotion PR with exact-head CI.

## Safety and release constraints
- Do not run migration `0086` or any other migration against staging/production until a separately reviewed controlled rollout plan is approved. No backfill of existing locale values.
- No database seeds, resets, backfills, staging business-data writes or production data changes.
- Do not run the release workflow or deploy staging for localization yet; Render staging auto-deploy is disabled.
- Do not send OTPs or call payment, shipping, notification or other external providers.
- Do not enable worker flags; keep all four scheduled worker gates disabled.
- Do not change RLS, grants or security policies; the user deferred that review.
- Do not launch a production API/database.
- Authenticated browser acceptance remains NOT ACCEPTED pending local-agent buyer, merchant, admin and role/permission evidence.
- Keep `main` unchanged until full localization and acceptance are complete.

## Canonical decisions
See `LOCALIZATION-DECISIONS.md` and `docs/architecture/LOCALIZATION-ARABIC-FIRST-RTL.md`.

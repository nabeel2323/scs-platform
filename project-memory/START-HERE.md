# Verified continuation — 1 January 2027 (PR #425 permission-filtered shell tests)

## GitHub state
- Repository `nabeel2323/scs-platform`; PR #425 targets `develop`, branch head `8fa6f76bb3898121e13a4c8abdbed1ea86fc6824` at the start of this correction.
- Exact-head run #53152956772 failed in Mobile tests. The product-code fix for account-only navigation prevented the original NavigationBar assertion. The new failures were test-harness issues: one assertion counted nested Scaffold widgets, and `pumpAndSettle` timed out because the mounted Profile screen contains an indeterminate loading animation. The test now asserts the MerchantShellScreen and pumps a bounded number of frames.
- Lint & Typecheck, Boundary Lint and Migration Full Apply passed in that run; Unit/Coverage, Integration and Web/Admin jobs were still in progress at the last observation. Do not merge before a fresh exact-head CI run has all required jobs green.
- `develop` remains `938df2851507294f47224dbd11393d0604df3460`; `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0`. PR #425 remains unmerged.

## Exact next actions
1. Verify this correction commit on PR #425 and inspect fresh exact-head CI, including Mobile analyzer/tests and all required jobs.
2. Merge PR #425 only after exact-head CI passes; verify merge SHA, develop ref and integrated push CI.
3. Continue DEF-V08 on PR #426, branch `fix/product-studio-attribute-values-20270101`, current source head `1c948705c9a84e2871d284ca5e6465acce26e764`. The fix aligns Product Studio writes to `value`, rejects malformed values and validates all rows before destructive replacement; controller, service and PostgreSQL regressions are added. Exact-head CI has not yet appeared; verify before claiming success.
4. Keep RLS/security policy changes, staging-data cleanup, deployments and real external side effects separately gated.
5. Do not re-file the historical RTL sidebar/content overlap; the acceptance report withdrew it as a measurement error and verified current geometry.

## Verified PR #425 follow-up — 1 January 2027

- PR #425 remains open against `develop`; head `b6b83f4acd8213f45327aa154eced71b6ad040e1`. Exact-head run #53143315424 failed only in Mobile tests; Lint & Typecheck, unit/coverage, boundary lint, integration, web/admin tests, migration apply, container build/smoke, build, and contract/codegen completed successfully. k6 and staging release were skipped.
- The Mobile test failure exposed a real permission-edge crash: Flutter `NavigationBar` asserts at least two destinations, but merchant permission filtering intentionally permits an account-only profile. The shell now omits the navigation bar when exactly one destination is visible, preserving the Account screen and permission model.
- Added regression coverage for account-only shell rendering and bilingual two-destination navigation labels with Arabic RTL / English LTR.
- No backend/database/security policy, external provider, deployment, business data, payment, OTP, or notification changes.
- The highest-priority next backend/data-integrity task remains DEF-V08: Product Studio sends `valueText` while the API expects `value`; the service deletes existing attribute rows before mapping/validating all replacement values. Correct payload mapping and validation before destructive replacement; add HTTP-boundary regression tests.

### Exact next actions
1. Run and inspect fresh exact-head PR CI for the account-only navigation fix. Do not merge until all mandatory jobs pass.
2. Merge PR #425 into `develop` only after exact-head CI passes; verify merge SHA, develop branch and integrated push CI.
3. Implement DEF-V08 on a focused branch: reconcile product and variant attribute value request shapes, reject missing/invalid values, validate all definitions/values before deleting existing rows, and add API transport/integration plus web serialization regression tests.
4. Keep RLS/grants/roles/policies, staging test-data cleanup, production deployment and real external side effects separately gated.
5. Do not re-open the historical sidebar/content overlap; the acceptance report withdrew it as a measurement error and verified current geometry.

## Verified continuation checkpoint — 1 January 2027 (Merchant Shell localization follow-up)

- Repository: `nabeel2323/scs-platform`. PR #425 remains open against `develop`; the branch head at the start of this follow-up was `0d1dc73dfb507bae790fc37806ea921787ed7d32`. `develop` was verified at `938df2851507294f47224dbd11393d0604df3460`; `main` at `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- The exact-head CI run #53142968043 failed in Mobile analysis because `merchantTabDashboard` and `merchantTabAccount` were referenced by `merchant_shell_screen.dart` but missing from both localization catalogs. Other completed checks were not sufficient to merge; PR #425 remains unmerged.
- Corrective implementation in progress: add matching English/Arabic ARB entries for Dashboard and Account and add widget tests for account-only permission-filtered navigation, translated labels and RTL/LTR direction. Existing Orders/Catalog/Inventory localization keys and all permission filtering/navigation logic remain unchanged.
- No backend, database, migration, business data, deployment, provider/OTP, payment/notification, worker, or security-policy changes.

## Exact next actions

1. Verify this correction commit and fresh exact-head CI; inspect Mobile analyze and widget tests plus every required job.
2. Merge PR #425 into `develop` only when all required exact-head checks pass; then verify merge SHA, develop ref and integrated push CI.
3. Start the next P0 remediation from the acceptance report: DEF-V08 attribute-value silent data loss. Read the current API/web technical decisions and source before changing the DTO/service contract; add HTTP-boundary regression tests and preserve existing valid values on rejected input.
4. Keep RLS/grant/role/policy changes, staging test-data cleanup, production deployment and real external side effects separately gated.
5. Do not re-open the historical Admin/Merchant RTL sidebar overlap; the acceptance report withdrew it as a measurement error and verified current geometry.

## Verified continuation checkpoint — 1 January 2027 (local-agent acceptance report received)

- Received and reviewed `SCS-FULL-WORKFLOW-TEST-RESULTS-2026-12-31.zip` (executed 2027-01-01 against dedicated staging; report HEAD `9416651f`). This is the current end-to-end acceptance baseline, not evidence that the latest source branch has fixed these findings.
- Production-readiness verdict: **NOT READY FOR PRODUCTION**. P0 blockers: public published-product read path (DEF-B01/GAP-P0-1); usable purchase path for product-level ACTIVE offers with zero variants (DEF-B02/GAP-P0-2); silent attribute-value data loss (DEF-V08/GAP-P0-3); explicit tenant-isolation/RLS architecture decision and verification (GAP-P0-4, security-sensitive and separately authorized).
- P1 defects include variant create client/API contract mismatch (DEF-V01), stale product detail governance cache (DEF-G01), conflict fields stripped by global exception filter (DEF-G03 is P2 in the defect register but high-leverage), plus broader transport contract-test gap. P2/P3 issues include buyer product-page localization, committed mojibake, Arabic font coverage, RTL skip-link overflow, untranslated skip link, directional icon, catalog localization coverage, raw DB errors and internal UUID leakage. See the supplied archive for detailed evidence and exact source locations.
- Important correction: the historical Arabic sidebar/content-panel overlap in Admin/Merchant Web is **FIXED and verified live** by the local agent using side-aware geometry at 1440×900 in both locales. Earlier initial overlap finding was a measurement error; do not re-file this as an open defect. Screenshots were unavailable, so pixel-level visual acceptance, touch targets, contrast and focus styling remain unverified.
- Positive results: product governance state machine and moderation ledger behaved correctly; offer lifecycle DRAFT→PROPOSED→ACTIVE→suspend→restore passed; optimistic locking rejected stale transitions; offer suspension/restoration propagated correctly.
- Workflow summary in report: 42 PASS, 18 FAIL grouped into 17 defects plus 6 localization findings, 8 BLOCKED, 12 NOT TESTED. Mobile was not tested. Buyer registration, checkout/order lifecycle and several admin modules were not tested. Do not describe these as passed.
- Staging data residue remains: product type `78815eb7-5da8-46a1-a3f7-eac40642863d` is PUBLISHED; product `f20ead91-bf11-44cf-9f30-0d3e246d5cca` is PUBLISHED; offer `b30ca478-d079-4458-930d-c4c528ff5f7a` is ACTIVE; attribute rows are NULL-valued. Cleanup plan in report is **awaiting operator action and was not executed**. Do not mutate or clean staging data without explicit instruction.
- No screenshots exist; evidence is DOM/computed-style and sanitized request/response captures. The agent reports no credentials, OTPs, tokens, cookies or secrets captured and no source, deployment, migration, grants, policies or infrastructure changed.
- PR #425 remains open and unmerged at `4583082db9b203f7b5faa4fdf51cecc886fef403`. Exact-head CI #53140574681 failed only Mobile analyzer; 9 other required jobs passed, k6 and staging-release skipped. Analyzer errors: missing `AppLocalizations.merchantTabDashboard` and `merchantTabAccount`. The prior const correction succeeded, but the two ARB entries and generated localization getters are absent. Do not merge until corrected, widget coverage is present, and exact-head CI passes.
- Verified branch refs at this checkpoint: `develop` = `938df2851507294f47224dbd11393d0604df3460`; `main` = `ca62eef7d32ffef24ac80b209818350032ab82e0`.

## Exact next actions
1. Fix PR #425 properly: add matching English/Arabic ARB keys, regenerate localization output through the repository's prescribed Flutter localization workflow, add real widget tests for translated labels, RTL/LTR and permission-filtered tabs; rerun exact-head CI.
2. In a separate P0 remediation sequence, inspect current source/contracts and fix DEF-V08 silent attribute data loss first (reject mismatched/undefined values; preserve existing values; add HTTP-boundary regression tests).
3. Fix DEF-V01 variant create request contract and add transport-level client/server contract tests.
4. Implement a safe public published-product read projection and correct buyer page HTTP status handling; never expose merchant-only fields.
5. Fix product-level offer purchase selection/CTA and only then run an authenticated buyer cart/checkout/order acceptance journey.
6. Fix DEF-G01 cache invalidation observability and DEF-G03 conflict extension forwarding with regression tests.
7. Complete Arabic coverage/font/skip-link/mojibake remediation. Do not re-open the historical sidebar overlap finding.
8. Resolve RLS/application-only isolation through a separately authorized security design and audit. No policy, grant, worker, secret or deployment changes without explicit authorization.
9. Obtain operator decision before cleaning the identified staging test records. Preserve report evidence until cleanup is approved and verified.
10. Re-run local-agent acceptance after fixes. Keep main unchanged until the required gates and integration are verified.

## Verified continuation checkpoint — 1 January 2027 (Merchant Shell localization CI correction)

- PR #424 is merged into `develop` at `938df2851507294f47224dbd11393d0604df3460`; exact-head CI #53135736532 passed all 10 required jobs (k6 and staging-release skipped).
- PR #425 remains open against `develop`: https://github.com/nabeel2323/scs-platform/pull/425. Current PR head before this correction was `266c500400656b94e3ad2455f8427114a2b7e2ae`; the preceding exact-head CI #53138172108 failed only the Mobile analyzer job. Its five errors were invalid constant values because `NavigationDestination` labels referenced runtime localization getters while the constructors were declared const. All other 9 jobs passed; k6 and staging-release were skipped.
- Corrected the five destination constructors by removing invalid `const` qualifiers while retaining localized labels, icons, permission-filtered destinations and navigation behavior. This is a compile-time correction only.
- A single follow-up commit updates this correction and all five project-memory documents. Re-check the new branch head and exact-head CI before merging PR #425; no merge is authorized by a failed or stale run.
- Current verified base branch before this correction: `develop` at `938df2851507294f47224dbd11393d0604df3460`. `main` last verified at `ca62eef7d32ffef24ac80b209818350032ab82e0`; do not promote it during this localization slice.
- Authenticated full-workflow acceptance and visual verification of the Arabic RTL sidebar/content-panel overlap in Merchant Portal and Admin Web remain outstanding. No local-agent acceptance reports are present.
- No staging/production deployment, provider/OTP call, business-data write, worker activation, database/security remediation or operational environment change was performed.

## Exact next actions
1. Verify the new PR #425 head and its exact-head CI. Inspect Flutter analyzer and full test results; fix and rerun any failure.
2. Merge PR #425 into `develop` only after all required exact-head CI jobs pass; verify merged PR state, merge SHA, updated develop ref and integrated push CI.
3. Continue the highest-priority remaining Flutter merchant localization gaps after auditing current source and localization tests.
4. Complete authenticated Arabic/English end-to-end acceptance and visually verify the RTL sidebar/content-panel layout in Merchant Portal and Admin Web.
5. Keep `main` unchanged pending broader localization and acceptance gates. Keep staging/security remediation read-only and separate unless separately authorized.

# Verified continuation — 31 December 2026 (PR #416 Merchant Registration localization in review)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- PR #415 — Merchant Store Profile localization — merged into `develop` at `7fef93d994c312d805d20321f8b2ae5533c78606`. Exact-head CI #52934859597 passed all required jobs; k6 and staging-release were skipped.
- PR #416 — Merchant Registration wizard localization — open against `develop`: https://github.com/nabeel2323/scs-platform/pull/416.
- PR #416 branch: `feat/flutter-merchant-registration-arabic-20261231`; implementation head before this memory update: `e7fa901d5f43d43b3cb856e325b9b0be20ee7f7d`.
- PR #416 exact-head CI run #52939912572 was pending/queued at this checkpoint. Earlier run #52939896882 was interrupted during runner setup and is not validation. Re-check the latest run against the final branch head after this memory update.
- `main` remains unchanged at `9416651fbaa99d7e18834197789c452e18f7502e`. No main promotion, staging release or production deployment.
- A post-merge integrated develop CI run for PR #415 was not returned by GitHub at the last check; do not claim it passed.
- No provider/OTP calls, business-data writes, worker activation, database/security-policy changes or operational environment changes occurred.

## PR #416 — Merchant Registration wizard
- Localizes the five-step onboarding flow: profile, organization create/join, business details, store and optional warehouse setup, verification documents, review summary, navigation, validation and success/failure feedback.
- Adds matching English and Arabic ARB entries with typed placeholders for dynamic phone, organization, document-count/size and error messages.
- Adds bilingual widget coverage for the profile step.
- Preserves canonical organization/document type values, currency/locale codes, existing API payloads, organization creation permission and `merchant:stores:write` checks.
- No backend/API/database changes or business-data operations.
- Files: `mobile/lib/screens/merchant/merchant_registration_screen.dart`, `mobile/lib/l10n/app_en.arb`, `mobile/lib/l10n/app_ar.arb`, `mobile/test/merchant_registration_localization_test.dart`.

## Recent completed Flutter localization slices
- PR #414 — Merchant Product Editor localization — merged at `c02b116f80072fd1ede44a622af7e74dfb722bfe`; exact-head CI #52864933011 passed.
- PR #415 — Merchant Store Profile localization — merged at `7fef93d994c312d805d20321f8b2ae5533c78606`; exact-head CI #52934859597 passed.

## Exact next actions
1. Verify the latest PR #416 CI run against its final head; inspect actual analyzer, formatter and test logs and fix any failures.
2. Merge PR #416 into `develop` only after all required exact-head CI checks pass; verify the merged PR and merge commit.
3. Verify current `develop` ref and integrated develop CI for PR #415/#416 merge commits; never infer integration success from PR checks.
4. Continue auditing untranslated Flutter merchant workflows, with Offer Create/Offer Detail and remaining shell/onboarding surfaces as known gaps. Preserve permissions, canonical enums and API payloads.
5. Complete authenticated Arabic/English browser and mobile acceptance. Specifically verify the RTL main content panel is not obscured by the sidebar in both apps.
6. Keep `main` unchanged until broader localization and acceptance gates complete. No staging/production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 31 December 2026 (PR #415 Store Profile localization merged)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- PR #415 — Flutter Merchant Store Profile localization — merged into `develop`; merge commit `7fef93d994c312d805d20321f8b2ae5533c78606`.
- PR #415 exact-head CI run #52934859597 passed: Mobile Flutter analysis and full tests, Lint & Typecheck, Web & Admin App Tests, Boundary Lint, Unit Tests + Coverage Gates, Integration Tests, Migration Full Apply, Build, Contract Spec & Codegen, and Container Build & Smoke Test.
- k6 Smoke Test and Trigger Staging Release were skipped; no staging deployment was triggered.
- PR #415 head before merge: `5252c17b506d164ba0be1a2d814116fc0cf71c3c`. PR is verified closed and merged.
- `main` remains at `9416651fbaa99d7e18834197789c452e18f7502e`; no main promotion, staging release or production deployment.
- Merge commit verified. A separate integrated-develop push workflow run/status was not returned at the time of this checkpoint; verify the current `develop` ref and any post-merge CI before treating integration CI as green.
- No provider/OTP calls, business-data writes, worker activation, database/security-policy changes or operational environment changes occurred.

## PR #415 — Merchant Store Profile localization
- Localized Flutter Merchant Store Profile identity/profile fields, currency/locale selectors, timezone and city hints, read-only permission guidance, save feedback, warehouse list/empty state, add-warehouse dialog, refresh/loading/recovery/no-store states.
- Added matching English and Arabic ARB entries, including the warehouse section heading, and typed placeholders.
- Added bilingual widget coverage for read-only profile, no-store state, warehouse empty state and warehouse dialog.
- Corrected three existing store-profile recovery tests to mount Flutter localization delegates. The earlier exact-head CI exposed three failures because those test harnesses lacked delegates; the corrected exact-head run passed.
- Preserved `merchant:stores:write`, organization scoping, canonical currency/locale values, existing API payloads and last-successful-data recovery behavior. No backend/API/database changes.
- Files: `mobile/lib/screens/merchant/store_profile_screen.dart`, `mobile/lib/l10n/app_en.arb`, `mobile/lib/l10n/app_ar.arb`, `mobile/test/store_profile_localization_test.dart`, `mobile/test/store_profile_read_recovery_test.dart`.

## Recent completed Flutter localization slices
- PR #414 — Merchant Product Editor localization — merged at `c02b116f80072fd1ede44a622af7e74dfb722bfe`; exact-head CI #52864933011 passed.
- PR #415 — Merchant Store Profile localization — merged at `7fef93d994c312d805d20321f8b2ae5533c78606`; exact-head CI #52934859597 passed.

## Exact next actions
1. Verify the live `develop` branch head after PR #415 and check for integrated develop CI associated with merge commit `7fef93d994c312d805d20321f8b2ae5533c78606`; do not infer integrated CI success from PR CI.
2. Audit remaining Flutter Merchant screens against `AppLocalizations`, Arabic/English widget tests and recovery tests; identify the highest-priority untranslated workflow rather than assuming the next screen.
3. Continue the next scoped localization slice with matching ARB, bilingual tests and permission/API-payload preservation; open a PR to `develop`, require exact-head CI, then verify merge and integrated CI.
4. Complete authenticated Arabic/English browser and mobile acceptance. The Arabic RTL fixed-sidebar/content-panel correction remains unverified in authenticated visual acceptance; specifically verify that the main content panel is not obscured by the sidebar in both apps.
5. Keep `main` unchanged until broader localization and acceptance gates complete. No staging/production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 31 December 2026 (Merchant Pricing and Quantity Tiers merged)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- PR #412 — Flutter Merchant Category Management localization — merged to `develop` at `b209e4b1a9d1dfd5100d06949070f5fa5b0a3b45`. Exact-head PR CI #52855491351 passed all required checks. Integrated develop CI #52859217443 also completed successfully.
- PR #413 — Flutter Merchant Pricing and Quantity Tiers localization — merged to `develop` at `6245843d2d4a77882085f95f33fcadbcf5825b9d`. Exact-head PR CI #52860500577 passed all required checks: Flutter analysis/full mobile tests, lint/typecheck, API integration, unit/coverage, web/admin tests, migration full apply, boundary lint, build, contract/codegen and container build/smoke. k6 and staging-release jobs were skipped.
- Current `develop` head: `6245843d2d4a77882085f95f33fcadbcf5825b9d`.
- Current `main` head: `9416651fbaa99d7e18834197789c452e18f7502e`; unchanged. No promotion to main, staging release or production deployment.
- Integrated develop push CI for PR #413 merge, run #52862625582, was queued at last check. Verify its terminal result.
- No provider/OTP calls, business-data writes, worker activation, database/security-policy changes or operational environment changes occurred.

## PR #413 — Merchant Pricing and Quantity Tiers
- Localized Merchant Pricing and Price List Detail screens, price-list create/edit forms, active/inactive labels, B2B/B2C display labels, audience/priority metadata, quantity-tier empty and populated states, quantity ranges/counts, delete confirmation, refresh/recovery states and user feedback.
- Added 63 matching non-metadata English/Arabic localization keys (60 in the initial implementation plus `inactive`, `create` and `singleTierCount`); verify current catalog counts directly if further ARB work is planned with typed placeholders and Arabic plural handling.
- Added bilingual tests for pricing empty states, create dialog labels, price-list detail empty states and populated quantity tiers. Updated existing pricing read-recovery tests to load localization delegates and assert singular tier count correctly.
- Preserved `merchant:pricing:write` permission checks and route permissions, canonical API enum values (`B2B`, `B2C`, `PUBLIC`), price-list/tier mutation payloads, quantity validation and independent stale-data recovery behavior.
- Files: `mobile/lib/screens/merchant/merchant_pricing_screen.dart`, `mobile/lib/screens/merchant/price_list_detail_screen.dart`, `mobile/lib/l10n/app_en.arb`, `mobile/lib/l10n/app_ar.arb`, `mobile/test/merchant_pricing_read_recovery_test.dart`, `mobile/test/merchant_pricing_localization_test.dart`.

## Recent completed localization slices
- PR #410 — Merchant Inventory, merged at `e4c08338081cbdd7c2a765985dee13c113af092f`; exact-head CI passed.
- PR #411 — Merchant Customers, merged at `8546510d7f4fd7b518890ee2b6bda70109327324`; exact-head CI passed.
- PR #412 — Merchant Category Management, merged at `b209e4b1a9d1dfd5100d06949070f5fa5b0a3b45`; exact-head and integrated develop CI passed.
- PR #413 — Merchant Pricing and Quantity Tiers, merged at `6245843d2d4a77882085f95f33fcadbcf5825b9d`; exact-head CI passed.

## Exact next actions
1. Verify integrated develop CI run #52862625582 for merge SHA `6245843d2d4a77882085f95f33fcadbcf5825b9d` reaches terminal success.
2. Inspect `mobile/lib/screens/merchant/product_edit_screen.dart` and `mobile/lib/screens/merchant/store_profile_screen.dart`, their providers, existing tests and current localization coverage. Start with Product Edit as the next Flutter localization slice; preserve product canonical bilingual content and mutation permissions/payloads.
3. Add matching English/Arabic ARB entries and bilingual widget/recovery tests. Keep canonical product content and API enum values unchanged.
4. Open a PR against `develop`; merge only after all required exact-head checks pass, then verify merge SHA, develop ref and integrated develop CI.
5. Complete authenticated Arabic/English browser and mobile acceptance. The shared RTL fixed-sidebar correction is implemented but not authenticated-visual-accepted.
6. Keep `main` unchanged until broader localization and acceptance gates complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 31 December 2026 (PR #412 open; Merchant Category Management localization)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- PR #411 (Merchant Customers localization) merged into `develop` at `8546510d7f4fd7b518890ee2b6bda70109327324`. Exact-head CI #52850798011 passed every required check. Integrated develop CI #52854199401 is still running; integration and API unit/coverage jobs are active, while Mobile, lint/typecheck, web/admin, migration and boundary jobs have passed.
- `develop` currently points to `8546510d7f4fd7b518890ee2b6bda70109327324`.
- `main` remains at `9416651fbaa99d7e18834197789c452e18f7502e`; no promotion or deployment.
- PR #412 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/412.
- Branch: `feat/flutter-merchant-categories-arabic-20261231`; exact head before this memory update: `cf3daab48b28fdb6412f5d5da5cfb39ca6b61b23`.
- PR #412 exact-head CI #52854664404: Lint & Typecheck, Mobile (Flutter analysis and full tests), Boundary Lint and Migration Full Apply passed. Web/Admin, Integration Tests and API Unit Tests + Coverage Gates were still running at this checkpoint. This memory update advances the branch head, so verify the new exact-head run before merge.
- No staging release, production deployment, provider/OTP calls, business-data writes, worker activation or database/security-policy changes occurred.

## PR #412 — Merchant Category Management
- Localizes title/refresh, no-store/error/empty states, platform-administrator guidance, create/edit form labels, bilingual category name labels, delete confirmation, and success/failure feedback.
- Adds 17 matching non-metadata translation keys to English and Arabic ARB catalogs, with typed ICU placeholders for delete confirmation and failure feedback.
- Adds Arabic/English empty-state and bilingual category-name widget coverage.
- Preserves `canManageMerchantCategories` permission checks, category API payloads and canonical English/Arabic category names. No backend/API contract or business data changes.
- Files: `mobile/lib/screens/merchant/category_manage_screen.dart`, `mobile/lib/l10n/app_en.arb`, `mobile/lib/l10n/app_ar.arb`, `mobile/test/category_manage_localization_test.dart`.

## Completed recent slices
- PR #410 — Merchant Inventory localization, merged at `e4c08338081cbdd7c2a765985dee13c113af092f`; exact-head CI passed.
- PR #411 — Merchant Customers localization, merged at `8546510d7f4fd7b518890ee2b6bda70109327324`; exact-head CI passed.
- Earlier localization work remains recorded below this checkpoint.

## Exact next actions
1. Verify integrated develop CI #52854199401 reaches terminal success.
2. Verify the new PR #412 exact-head CI after this project-memory commit. Fix any failed check, rerun, and merge PR #412 into `develop` only after all required exact-head checks pass.
3. Verify PR #412 merged state, merge SHA, updated `develop` ref and integrated develop CI.
4. Continue with Merchant Pricing and Price List Detail localization, then Product Edit and Store Profile; audit current localized coverage and recovery tests before each change.
5. Complete authenticated Arabic/English browser and mobile acceptance. The shared RTL fixed-sidebar correction is implemented but not authenticated-visual-accepted; preview rate limits do not count as acceptance.
6. Keep `main` unchanged until broader localization and acceptance gates complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 31 December 2026 (Merchant Customers merged; Merchant Categories localization underway)

**Repository:** `nabeel2323/scs-platform`

## Verified repository and CI state
- PR #411 (Flutter Merchant Customers Arabic/English localization) merged successfully into `develop` at `8546510d7f4fd7b518890ee2b6bda70109327324`.
- PR #411 exact-head CI run #52850798011 completed successfully. Lint/typecheck, Flutter analysis and full mobile tests, API unit tests/coverage, integration tests, boundary lint, migration full apply, web/admin tests, build, contract/codegen and container build/smoke all passed. k6 and staging-release jobs were skipped.
- Integrated develop push CI run #52849716009 for PR #410 merge SHA `e4c08338081cbdd7c2a765985dee13c113af092f` completed successfully across required jobs. k6 and staging-release jobs were skipped.
- Current `develop` head: `8546510d7f4fd7b518890ee2b6bda70109327324`.
- Current `main` head: `9416651fbaa99d7e18834197789c452e18f7502e`; unchanged. No main promotion, staging release or production deployment.
- PR #412 has not yet been opened. New branch: `feat/flutter-merchant-categories-arabic-20261231`, based on the verified develop merge SHA above.
- Current branch implementation head before this memory checkpoint: `f598889ceb7461e835427880e146757b23d82776`.
- Integrated develop CI for PR #411 merge (run #52854199401) was queued at last check. Verify its terminal result; do not assume success.
- No provider/OTP calls, business-data writes, worker activation, database/security-policy changes or operational environment changes occurred.

## Completed localization slices
- PR #410 — Merchant Inventory: localized screen title/refresh, store/inventory/warehouse loading and recovery states, retry notices, pagination, stock quantity chips, low-stock alerts, CSV/movement export feedback, and stock adjustment/transfer dialogs. Bilingual empty-state tests. Preserved inventory write permission checks, stock adjustment/transfer payloads, warehouse selection and recovery semantics.
- PR #411 — Merchant Customers: localized title/refresh, search, sort, loading/error/retry/empty states, stale-data notice, metrics, unknown-customer fallback and customer-card summary. Typed placeholders/Arabic plurals and bilingual empty/populated widget tests. Preserved customer provider/search/sort and read-recovery behavior.
- PR #412 candidate — Merchant Category Management: localizes title/refresh, no-store/error/empty states, administrator-only guidance, create/edit labels, bilingual name fields, delete confirmation and success/failure feedback. Adds Arabic/English empty-state and bilingual category-name widget coverage. Existing role/permission guard and API mutation payloads remain unchanged. Category canonical English name and Arabic name remain independently stored/displayed.

## Current implementation branch
- Commit `f598889ceb7461e835427880e146757b23d82776` contains the Category Management localization, matching English/Arabic ARB keys and typed placeholders, bilingual widget tests, and formatting correction.
- Changed files: `mobile/lib/screens/merchant/category_manage_screen.dart`, `mobile/lib/l10n/app_en.arb`, `mobile/lib/l10n/app_ar.arb`, and new `mobile/test/category_manage_localization_test.dart`.
- 17 matching non-metadata translation keys were added to each locale.
- CI has not yet been run for this branch. Open PR #412, inspect exact-head CI, fix all failures and merge to `develop` only after all required checks pass.
- Keep the Category Management permission boundary intact: merchant users remain read-only unless `canManageMerchantCategories` grants the existing capability.

## Exact next actions
1. Open PR #412 against `develop` and verify its exact head SHA.
2. Verify integrated develop CI run #52854199401 for PR #411's merge SHA; wait for terminal success.
3. Run PR #412 exact-head CI. Inspect and fix any localization generation, Flutter analyzer, widget-test, lint, integration, migration, boundary, build or coverage failure. Merge only after all required checks pass.
4. Verify PR #412 merged state, merge SHA, updated `develop` ref and integrated develop CI.
5. Continue with Merchant Pricing and Price List Detail localization, then Product Edit and Store Profile; audit current localized coverage and recovery tests before touching each.
6. Complete authenticated Arabic/English browser and mobile acceptance. The shared RTL fixed-sidebar correction is implemented but not authenticated-visual-accepted; preview rate limits do not count as acceptance.
7. Keep `main` unchanged until broader localization and acceptance gates are complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 31 December 2026 (PR #410 merged; Merchant Customers localization in PR #411)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- PR #410 (Flutter Merchant Inventory Arabic/English localization) merged successfully into `develop` at `e4c08338081cbdd7c2a765985dee13c113af092f`.
- PR #410 exact-head CI run #52845993920 completed successfully. Lint/typecheck, Flutter analysis and full tests, web/admin, integration, boundary, migration, API unit/coverage, container build/smoke, contract/codegen and build all passed. k6 and staging-release jobs were skipped.
- Integrated develop push CI run #52849716009 for merge SHA `e4c08338081cbdd7c2a765985dee13c113af092f` remained in progress at this checkpoint. Lint/typecheck, Flutter, web/admin, migration and boundary passed; integration and API coverage were still running. Verify terminal result.
- `main` remains at `9416651fbaa99d7e18834197789c452e18f7502e`; no main promotion or deployment.
- PR #411 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/411.
- Branch: `feat/flutter-merchant-customers-arabic-20261231`; implementation and prior docs checkpoint head: `6d0061848a3261c7abe40873a17c28c579de7dab`. This checkpoint adds corrections to the two widget-test failures below.
- Exact-head CI run #52850363871 failed the mobile test job with 279 tests passing and 3 failing. The two bilingual populated-customer tests asserted the lazy-list customer card before scrolling past the metrics grid; the recovery test expected the old English wording. The fix now scrolls to build the card before asserting it and updates the recovery assertion to the localized message. Flutter analysis passed; lint/typecheck was still running when recorded. Verify a new run on this checkpoint's commit before considering merge.
- No staging release, provider/OTP calls, business-data writes, worker activation, database/security-policy changes or production deployment occurred.

## Completed in PR #410 — Merchant Inventory
- Localized screen title/refresh, store/inventory/warehouse loading and recovery states, retry notices, pagination, stock quantity chips, low-stock alerts, CSV/movement export feedback, and stock adjustment/transfer dialogs.
- Added Arabic and English empty-state widget tests and registered localization delegates in inventory read-recovery tests.
- English and Arabic ARB catalogs have matching keys and typed placeholders, including Arabic plural forms.
- Preserved `merchant:inventory:write` permission checks, stock adjustment/transfer payloads, warehouse selection, refresh behavior, recovery semantics and canonical inventory data. No backend/API, provider, database or operational changes.

## PR #411 — Merchant Customers localization
- Localizes screen title/refresh, search hint, sort choices, loading/error/retry/empty states, stale-data refresh notice, customer/revenue/order/average-order metrics, unknown-customer fallback and customer-card summary.
- Adds typed ICU placeholders and Arabic plural forms to both ARB catalogs.
- Adds Arabic/English empty-state and populated-customer widget coverage; existing customer read-recovery tests register localization delegates.
- Preserves customer provider, search/sort semantics, displayed customer records and read-recovery behavior. No customer data writes or backend/API changes.

## Exact next actions
1. Verify integrated develop push CI #52849716009 reaches terminal success.
2. Verify the new PR #411 exact-head CI after the test correction. Fix any localization generation, Flutter analysis, widget, lint or broader CI failures; rerun and merge only after all required exact-head checks pass.
3. Verify PR #411 merged state, merge SHA, develop ref and integrated develop CI.
4. Continue auditing remaining Flutter Merchant screens. Highest-priority candidates after Customers are Category Management, Pricing, Product Edit and Store Profile; assess each against existing coverage before implementation.
5. Complete authenticated Arabic/English browser and mobile acceptance. The shared RTL fixed-sidebar correction is implemented but not authenticated-visual-accepted; preview rate limits do not count as acceptance.
6. Keep `main` unchanged until broader localization and acceptance gates are complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 31 December 2026 (PR #410 merged; Merchant Customers localization in PR #411)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- PR #410 (Flutter Merchant Inventory Arabic/English localization) merged successfully into `develop` at `e4c08338081cbdd7c2a765985dee13c113af092f`.
- PR #410 exact-head CI run #52845993920 completed successfully. Lint/typecheck, Flutter analysis and full tests, web/admin, integration, boundary, migration, API unit/coverage, container build/smoke, contract/codegen and build all passed. k6 and staging-release jobs were skipped.
- Integrated develop push CI run #52849716009 for merge SHA `e4c08338081cbdd7c2a765985dee13c113af092f` was still running at this checkpoint; latest observed jobs: lint/typecheck and Flutter passed, while web/admin, integration and API coverage were running. Verify terminal result.
- `main` remains at `9416651fbaa99d7e18834197789c452e18f7502e`; no main promotion or deployment.
- PR #411 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/411.
- Branch: `feat/flutter-merchant-customers-arabic-20261231`; implementation head before this memory checkpoint: `1f8f005e1d4cca0bcf70e121682d8711c797b009`.
- PR #411 exact-head workflow run #52850186188 was queued at this checkpoint. Do not merge until all required checks pass on the latest branch head, including this memory checkpoint commit.
- No staging release, provider/OTP calls, business-data writes, worker activation, database/security-policy changes or production deployment occurred.

## Completed in PR #410 — Merchant Inventory
- Localized screen title/refresh, store/inventory/warehouse loading and recovery states, retry notices, pagination, stock quantity chips, low-stock alerts, CSV/movement export feedback, and stock adjustment/transfer dialogs.
- Added Arabic and English empty-state widget tests and registered localization delegates in inventory read-recovery tests.
- English and Arabic ARB catalogs have matching keys and typed placeholders, including Arabic plural forms.
- Preserved `merchant:inventory:write` permission checks, stock adjustment/transfer payloads, warehouse selection, refresh behavior, recovery semantics and canonical inventory data. No backend/API, provider, database or operational changes.

## PR #411 — Merchant Customers localization
- Localizes screen title/refresh, search hint, sort choices, loading/error/retry/empty states, stale-data refresh notice, customer/revenue/order/average-order metrics, unknown-customer fallback and customer-card summary.
- Adds typed ICU placeholders and Arabic plural forms to both ARB catalogs.
- Adds Arabic/English empty-state and populated-customer widget coverage; existing customer read-recovery tests now register localization delegates.
- Preserves customer provider, search/sort semantics, displayed customer records and read-recovery behavior. No customer data writes or backend/API changes.

## Exact next actions
1. Verify integrated develop push CI #52849716009 reaches terminal success.
2. Verify PR #411 exact-head CI. Fix any failing localization generation, Flutter analysis, widget test, lint or broader CI checks; rerun and merge into `develop` only after all required exact-head checks pass.
3. Verify PR #411 merged state, merge SHA, develop ref and integrated develop CI.
4. Continue auditing remaining Flutter Merchant screens. Highest-priority remaining candidates after Customers are Category Management, Pricing, Product Edit and Store Profile; assess each against existing coverage before implementation.
5. Complete authenticated Arabic/English browser and mobile acceptance. The shared RTL fixed-sidebar correction is implemented but not authenticated-visual-accepted; preview rate limits do not count as acceptance.
6. Keep `main` unchanged until broader localization and acceptance gates are complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 31 December 2026 (PR #409 merged; Merchant Inventory localization in PR #410)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state at this checkpoint
- PR #409 (Flutter Merchant Catalog Arabic/English localization) merged successfully into `develop` at `bcc35b35ae35dfd606714348974994b45f798626`.
- PR #409 exact-head CI run #52839327473 completed successfully. Lint/typecheck, Flutter analysis and full tests, integration, migration, boundary, web/admin, unit/coverage, build, container smoke and contract/codegen passed. k6 and staging-release jobs were skipped.
- `main` remains at `9416651fbaa99d7e18834197789c452e18f7502e`; no main promotion or deployment.
- PR #410 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/410.
- Branch: `feat/flutter-merchant-inventory-arabic-20261231`; code head before this documentation checkpoint: `ae083ffbb58a93b75fc8a108cf8178ea5e64ed31`.
- PR #410 exact-head CI run #52845036874: Flutter analysis and full Flutter tests passed; lint/typecheck/format passed; web/admin, migration and boundary passed. Integration Tests and Unit Tests + Coverage Gates were still running at the time of this checkpoint. The earlier run #52844630241 failed because an existing inventory recovery-test fixture lacked localization delegates; that fixture was corrected and the new exact-head run includes the correction. Do not merge until all required checks on the latest head pass.
- Integrated develop CI #52843864915 on `bcc35b35ae35dfd606714348974994b45f798626`: Mobile, Lint & Typecheck, Integration Tests, Unit Tests + Coverage Gates, Boundary Lint, Web & Admin App Tests, Migration Full Apply and Contract Spec & Codegen passed; Build and Container Build & Smoke Test were still running at this checkpoint. Verify terminal success.
- No staging release, provider/OTP calls, business-data writes, worker activation, database/security-policy changes or production deployment occurred.

## Completed in PR #409
- Localized Flutter Merchant Catalog title/navigation/refresh, store/product empty and recovery states, retry, search, status filters, result counts, MOQ/variant/type labels, delete confirmation and success/failure feedback.
- Product title display follows locale while preserving both canonical Arabic and English values; known status labels are display-only and canonical status filtering remains unchanged.
- Added bilingual product-card rendering and Arabic no-store regressions; recovery fixtures register localization delegates. ARB catalogs remain synchronized.

## PR #410 — Flutter Merchant Inventory localization
- Localizes screen title and refresh, store/inventory/warehouse loading and recovery states, retry notices, pagination, stock quantity chips, low-stock alerts, CSV/movement export feedback, and stock adjustment/transfer dialogs.
- Adds Arabic and English inventory empty-state widget tests.
- Updates both inventory read-recovery test suites to register AppLocalizations delegates, preserving the existing recovery assertions.
- English and Arabic ARB catalogs have matching message keys and typed placeholders, including Arabic plural forms.
- Preserves `merchant:inventory:write` permission checks, stock adjustment/transfer payloads, warehouse selection, refresh behavior, recovery semantics and canonical inventory data. No backend/API, provider, database or operational changes.

## Exact next actions
1. Verify PR #410's latest exact-head CI run after this documentation commit. Resolve every failure and rerun; do not merge on partial or stale-head checks.
2. Merge PR #410 into `develop` only after all required exact-head checks pass. Verify PR merged state, merge SHA, develop ref and integrated develop CI.
3. After Inventory merges, audit the remaining Flutter Merchant screens and choose the next highest-priority localization gap; continue bilingual widget/regression coverage and synchronized ARB catalogs.
4. Complete authenticated Arabic/English browser and mobile acceptance. The shared RTL fixed-sidebar correction is implemented but not authenticated-visual-accepted; preview rate limits do not count as acceptance.
5. Keep `main` unchanged until broader localization and acceptance gates are complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 30 December 2026 (PR #408 merged; Merchant Catalog localization in PR #409)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- PR #408 (Flutter Merchant Orders Arabic/English localization) is merged into `develop`: https://github.com/nabeel2323/scs-platform/pull/408.
- Merge commit and current `develop` head: `bdf409f4c4b9bcf3c5b3602a31ca84f32cd59f49`. It is a squash merge with parent `3197a1f202b3d1841810041ad2a0abc08bce443c`.
- Exact-head PR CI #52831296836 on `d694ea3966e85fc244334065fab3010f9a3f6a32` completed successfully. All required jobs passed: Lint & Typecheck, Mobile (Flutter analyze and tests), Migration Full Apply, Integration Tests, Boundary Lint, Web & Admin App Tests, Unit Tests + Coverage Gates, Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 Smoke Test and Trigger Staging Release were skipped.
- Integrated develop CI #52834562429 on merge SHA `bdf409f4c4b9bcf3c5b3602a31ca84f32cd59f49` was in progress at this checkpoint. Verify terminal success before describing integrated develop as green.
- `main` remains `9416651fbaa99d7e18834197789c452e18f7502e`; no promotion or deployment.
- PR #409 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/409.
- Feature branch: `feat/flutter-merchant-catalog-arabic-20261230`; latest code head before this project-memory refresh: `5eba75f2f3c859c2c2140a2a8c8172578666a799`. Project-memory checkpoint updates will advance this branch; verify the latest PR head and its exact-head CI before merge.
- No staging release, provider/OTP calls, business-data writes, worker activation, database/security-policy changes or production deployment occurred.

## Completed in PR #408
- Localized Flutter Merchant Orders queue, sections, identifiers, totals/item counts, lifecycle statuses, refresh/empty/error states, permission guidance and fulfillment actions.
- Localized accept/reject/partial-accept dialogs, rejection reason, quantity confirmation and driver assignment dialog.
- Kept canonical statuses, API payloads, permission checks, confirmation steps, quantity clamping and per-order busy state unchanged.
- Added bilingual empty-queue widget coverage and updated recovery fixtures to register localization delegates. Exact-head CI passed.

## PR #409 — Flutter Merchant Catalog localization
- Localizes Catalog title and navigation/refresh actions, store/product empty and recovery states, retry, search, status filters, result counts, MOQ/variant/type labels, delete confirmation and success/failure feedback.
- Displays Arabic product title as primary in Arabic locale and English title as secondary; reverses this in English. Does not rewrite canonical bilingual catalog content.
- Localizes known product status labels for display only; filtering continues to use canonical status values.
- Adds Arabic and English product-card rendering regressions plus Arabic no-store coverage, and loads Flutter localization delegates in existing recovery tests.
- English and Arabic ARB catalogs have matching keys and typed placeholders.
- The earlier PR CI #52834941560 on code head `e1cef9095109c988a1bce0ef61fe902a34338be8` was cancelled when the branch advanced. Checks for exact code head `5eba75f2f3c859c2c2140a2a8c8172578666a799` were queued/in progress at this checkpoint. Project-memory commits advance the branch, so verify the newest exact-head CI after these documentation updates; do not merge on partial or stale-head checks.

## Exact next actions
1. Verify integrated develop CI #52834562429 reaches terminal success on `bdf409f4c4b9bcf3c5b3602a31ca84f32cd59f49`.
2. Verify the newest PR #409 exact-head CI after the documentation checkpoint. Resolve all failures, keep ARB catalogs synchronized, and rerun after any change.
3. Merge PR #409 into `develop` only after every required exact-head job passes; verify PR state, merge SHA, branch head and integrated develop CI.
4. Continue Flutter Merchant Inventory localization next, then remaining mobile screens. Audit Buyer/Merchant and Admin translation coverage after the mobile merchant slices.
5. Complete authenticated Arabic/English browser and mobile acceptance. The fixed-sidebar RTL correction is implemented but not authenticated-visual-accepted; preview rate limits do not count as acceptance.
6. Keep `main` unchanged until broader localization and acceptance gates are complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 30 December 2026 (PR #408 Merchant Orders localization; recovery-test correction)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- `develop`: `3197a1f202b3d1841810041ad2a0abc08bce443c`; integrated develop CI #52826494919 completed successfully.
- `main`: `9416651fbaa99d7e18834197789c452e18f7502e`; unchanged, no promotion or deployment.
- PR #407 merged to develop. Its required exact-head CI passed.
- PR #408 remains open against `develop`: https://github.com/nabeel2323/scs-platform/pull/408.
- Branch: `feat/flutter-merchant-orders-arabic-20261230`; current exact head before this memory checkpoint: `78a796e25857614263b798641d43b20cf27b1ec6`.
- Earlier PR CI #52827059405 failed in Mobile only: 268 tests passed and five existing `merchant_orders_read_recovery_test.dart` tests failed because their MaterialApp fixtures did not register AppLocalizations delegates after the screen was localized. Lint/typecheck and all other required jobs passed.
- Added AppLocalizations delegates and supported locales to those existing recovery-test fixtures. Corrected the remaining driver-assignment hint to use the generated localized string.
- Run #52830820899 on intermediate head `a98d215b8dd547353a3b90925c413fc709d9a302` was cancelled when the final driver-hint commit advanced the branch.
- Latest exact-head run #52830897431 is on `78a796e25857614263b798641d43b20cf27b1ec6`; at checkpoint, Flutter analyze passed, TypeScript lint passed and typecheck passed; full Flutter tests and format check were still running. Verify terminal outcome. Do not merge until every required exact-head check passes.
- Vercel preview deployments remain constrained by the free daily deployment limit. This is not GitHub CI failure and not authenticated visual acceptance.
- No staging/provider calls, OTP tests, business-data writes, worker activation, security-policy change, staging release or production deployment occurred.

## Completed in PR #407
- Flutter Merchant Offers is localized in Arabic and English across visible headings, actions, empty/recovery states, filters, offer status labels, summary/analytics copy and accessibility semantics.
- Matching English/Arabic ARB catalogs and bilingual empty-state widget tests are included.
- Existing offer permissions, routes, refresh behavior, pricing and API semantics are preserved.

## PR #408 implementation
- Localizes Merchant Orders queue, sections, order identifiers, totals/item counts, lifecycle statuses, refresh/empty/error states, permission guidance and fulfillment actions.
- Localizes accept/reject/partial-accept dialogs, rejection reason prompt, quantity confirmation and driver assignment dialog.
- English and Arabic catalogs contain 144 matching non-metadata keys; the Merchant Orders slice adds 61 matching localized messages with typed placeholders.
- Adds bilingual Merchant Orders empty-state widget coverage and updates pre-existing recovery tests to load localization delegates.
- Preserves canonical statuses, API payloads, merchant write and driver assignment permission checks, per-order busy state, confirmations and quantity clamping. No backend/API contract changes.

## Exact next actions
1. Verify run #52830897431 reaches terminal success on the exact latest PR #408 head `78a796e25857614263b798641d43b20cf27b1ec6`. Inspect logs and fix any failure, then rerun on the updated head.
2. Merge PR #408 into `develop` only after all required exact-head checks pass. Verify merge SHA, PR state and integrated develop CI.
3. Continue Flutter Merchant Catalog localization next, followed by Inventory; add bilingual widget regressions and keep ARB catalogs synchronized.
4. Complete authenticated Arabic/English browser and mobile acceptance. RTL fixed-sidebar correction is implemented but not authenticated-visual-accepted; Vercel rate limits do not count as acceptance.
5. Keep `main` unchanged until the wider localization and acceptance gates are complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 30 December 2026 (PR #407 merged; Merchant Orders localization in PR #408)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- `develop` now points to `3197a1f202b3d1841810041ad2a0abc08bce443c`, the squash merge of PR #407.
- `main` remains at `9416651fbaa99d7e18834197789c452e18f7502e`. No promotion or deployment was performed.
- PR #407 (Flutter Merchant Offers Arabic/English localization) merged successfully. Exact-head CI run #52823004306 passed all required jobs: Mobile, Lint & Typecheck, Boundary Lint, Unit Tests + Coverage, Migration Full Apply, Integration Tests, Web & Admin App Tests, Container Build & Smoke Test, Contract Spec & Codegen and Build. k6 and staging-release jobs were skipped.
- Integrated develop CI run #52826494919 on merge SHA `3197a1f202b3d1841810041ad2a0abc08bce443c` was in progress at this checkpoint; Mobile and Lint & Typecheck were active. Verify terminal success.
- PR #408 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/408.
- Branch: `feat/flutter-merchant-orders-arabic-20261230`; implementation head before this memory checkpoint: `c08ac5247079870a127a3dc40711bf39e7bdc9db`.
- CI run #52826857275 on implementation head `c08ac5247079870a127a3dc40711bf39e7bdc9db` was in progress (Mobile and Lint & Typecheck). Earlier run #52826749853 was cancelled after the project-memory commit advanced the branch. Verify the newest exact-head run after this memory checkpoint; do not merge until all required checks pass.
- Vercel Admin and Web status contexts report deployment rate limits; these are preview-capacity failures, not GitHub Actions test results and not authenticated visual acceptance.
- No staging release, production deployment, provider call, worker activation, business-data write or security-policy change occurred.

## Completed in PR #407
- Localized Flutter Merchant Offers title, refresh tooltip, store/offer errors, no-store/no-offers states, filter guidance and create-offer actions.
- Localized offer filters, lifecycle labels, summary metrics, MOQ/lead-time/previous-price copy, analytics labels, fallback product references and accessibility semantics.
- Added display-only status labels while preserving canonical status values and status-based badge colors.
- Added Arabic and English empty-store widget regressions. English and Arabic ARB catalogs have matching 83 non-metadata keys.
- Preserved offer permissions, routes, refresh behavior, pricing, analytics and API contracts.

## Implementation in PR #408 (pending exact-head CI and merge)
- Localizes Merchant Orders queue title, refresh, pending/active/completed sections, empty/loading/recovery states, order labels, item counts, lifecycle labels, read-only permission guidance and fulfillment actions.
- Localizes accept/reject/partial-accept confirmation copy, rejection reason dialog, line quantity confirmation and driver assignment dialog.
- Adds bilingual Arabic/English empty-queue widget coverage and 62 bilingual ARB messages with typed placeholders.
- Preserves canonical order statuses, API payloads, merchant write and driver-assignment permission checks, confirmation steps, quantity clamping, per-order busy state and existing fulfillment action boundaries.
- No business-data writes or provider/staging operations were performed.

## Exact next actions
1. Verify PR #408 exact-head GitHub Actions checks; fix all failures and rerun on the updated head before merge.
2. Verify integrated develop CI #52826494919 reaches terminal success on `3197a1f202b3d1841810041ad2a0abc08bce443c`.
3. Merge PR #408 into `develop` only after every required exact-head check succeeds; verify merge SHA and integrated develop CI.
4. Continue Flutter Merchant Catalog and Inventory localization, then remaining mobile screens. Audit Buyer/Merchant and Admin localization coverage afterward.
5. Complete authenticated Arabic/English browser and mobile acceptance. RTL fixed-sidebar correction remains implemented but not authenticated-visual-accepted; rate-limited previews do not count as acceptance.
6. Keep `main` unchanged until broader localization and acceptance gates are complete. No production deployment as part of source promotion.

## Binding localization decisions and restrictions
- Arabic is the default; supported locales are exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.

---

# Verified continuation — 30 December 2026 (PR #406 merged; Merchant Offers localization in PR #407)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- `develop`: `5373d49d73ff20763bcfef6a3d5d833c2cf7d6f3`, squash merge of PR #406.
- `main`: `9416651fbaa99d7e18834197789c452e18f7502e`, PR #405 promotion. Main push CI #52803149939 passed all required jobs; k6 and staging release were skipped.
- PR #406 (Flutter Merchant Dashboard Arabic localization) is closed/merged at `5373d49d73ff20763bcfef6a3d5d833c2cf7d6f3`. Exact-head PR CI #52809609180 passed all required jobs. Integrated develop push CI #52821652598 is still running on that merge SHA: lint/typecheck, Flutter, Web/Admin, migration full apply and boundary lint passed; API integration and unit/coverage remained active at this checkpoint. Verify it reaches terminal success.
- PR #407 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/407.
- Branch: `feat/flutter-merchant-offers-arabic-20261230`. Code head before this memory checkpoint: `70fa02b54440546f1358ade245ea7afd80290e1d`.
- Exact-head PR CI #52822347614 on `70fa02b54440546f1358ade245ea7afd80290e1d`: Mobile analyze + full Flutter tests passed; Lint & Typecheck passed; Boundary Lint passed. Unit Tests + Coverage Gates, Web & Admin App Tests, Migration Full Apply and Integration Tests were still running. Verify newest exact-head CI after this memory commit; do not merge based on partial checks.
- The new Flutter widget tests explicitly passed for Merchant Offers empty-store rendering in Arabic and English.
- Vercel Admin and Web preview checks report deployment rate-limited (retry in 24 hours). This is a preview-capacity constraint, not a GitHub test result. No authenticated preview/browser visual acceptance was established.
- No staging release, production deployment, provider call, worker activation, database write or security-policy change occurred.

## Completed in PR #406
- Added 39 bilingual ARB messages for Flutter Merchant Dashboard onboarding, refresh/recovery states, navigation cards and KPI copy.
- Replaced dashboard visible hard-coded English copy with generated `AppLocalizations` accessors while preserving canonical permissions, routes, store data, API behavior and KPI values.
- Added localization delegates to dashboard recovery tests and an Arabic dashboard rendering regression test.
- English and Arabic ARB catalogs have matching non-metadata message keys.

## Implementation in PR #407 (pending exact-head CI and merge)
- Localized Flutter Merchant Offers title, refresh tooltip, store/offer read errors, no-store/no-offers states, empty-filter guidance and create-offer actions.
- Localized offer filter labels and offer lifecycle labels for DRAFT, PROPOSED, ACTIVE, SUSPENDED, REJECTED and WITHDRAWN without changing canonical status values or filter/API semantics.
- Localized summary metrics, MOQ/lead-time/previous-price text, order/unit/revenue labels, fallback product references and offer accessibility semantics.
- Added optional display-label support to shared `StatusBadge`; color selection continues to use the original canonical status value.
- Added Arabic and English widget regressions for the no-store state.
- English and Arabic ARB catalogs now each contain 83 matching non-metadata keys.
- Preserved offer write permission gates, navigation, provider refresh behavior, pricing values, analytics and backend/API contracts.

## Exact next actions
1. Verify the newest exact-head CI run after this memory commit. Resolve any failures and rerun; do not merge on partial CI.
2. Verify integrated develop CI #52821652598 reaches terminal success on `5373d49d73ff20763bcfef6a3d5d833c2cf7d6f3`.
3. Merge PR #407 into `develop` only after all required exact-head CI checks pass; verify merge SHA and integrated develop CI.
4. Continue Flutter merchant Orders, Catalog and Inventory screen localization, then other remaining mobile screens; next broaden Buyer/Merchant and Admin coverage and RTL/bidi/accessibility remediation.
5. Complete authenticated Arabic/English browser and mobile acceptance. The fixed-sidebar RTL correction is implemented but authenticated browser geometry acceptance remains outstanding. Vercel rate limits do not count as acceptance.
6. Keep `main` at the verified PR #405 promotion until broader localization and acceptance gates are complete. No production deployment as part of source promotion.

## Restrictions
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- The staging security audit remains read-only. Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before any staging/security work.
- Preserve operational permission, evidence, confirmation and recovery guards.

---

---

# Verified continuation — 30 December 2026 (PR #404 merged; RTL shared-shell correction)

**Repository:** `nabeel2323/scs-platform`

## Verified GitHub state
- PR #404 merged into `develop`: https://github.com/nabeel2323/scs-platform/pull/404.
- Squash merge SHA / current develop head at checkpoint: `912e1a45de99ace86ec5e704cd895a10ed31fe17`.
- PR head: `0f3672812186c4ac9ab831597b22f9a7c1f2ee35`.
- Main remains at `a05afbca1055da4781dcc129754920ea49ea2dd8`; not yet promoted.
- Exact PR-head CI run #52780257571 completed **success** on `0f3672812186c4ac9ab831597b22f9a7c1f2ee35`: Lint & Typecheck, Mobile, Integration Tests, Web & Admin App Tests, Boundary Lint, Migration Full Apply, Unit Tests + Coverage Gates, Contract Spec & Codegen, Build, Container Build & Smoke Test all passed. k6 Smoke Test and Trigger Staging Release were skipped by workflow.
- Integrated develop CI run #52784874960 on merge SHA `912e1a45de99ace86ec5e704cd895a10ed31fe17` was still running at checkpoint: Lint & Typecheck and Mobile jobs active; no failures reported yet. Verify terminal result before promotion.
- Admin and Web Vercel preview deployments for PR head are READY (preview only, not production): Admin `https://scs-platform-admin-png4fm8aq-taif3.vercel.app`; Web `https://scs-platform-nzvnvk8i5-taif3.vercel.app`.
- Unauthenticated preview fetch confirms Arabic route document metadata `lang="ar" dir="rtl"`; Admin root displays authentication-check state. Authenticated visual browser acceptance remains outstanding. No user credentials were available or used.
- No production deployment or staging release was performed.

## Completed in PR #404
- Admin shipment detail and carrier configuration/recovery surfaces localized for Arabic and English with route-derived RTL/LTR, while preserving canonical state values and API payloads.
- Fixed Admin content-shell sidebar reservation from physical `margin-left` to logical `margin-inline-start`, driven by sidebar width. Sidebar is on the right in RTL and left in LTR; mobile breakpoint resets the offset.
- Constrained Buyer/Merchant shared `#main-content` width/max-width to 100% and min-width to zero to avoid wide RTL descendants expanding the viewport; local table/grid scroll remains.
- Added/updated Admin and Web global stylesheet tests and Arabic shipment route regression tests. Fixed count-bearing accessible-name assertions and duplicate fixture text assertions.
- Preserved permission checks, carrier recovery/return safeguards, justifications, evidence requirements, confirmations, API payloads and canonical statuses.
- User-provided screenshot identified the fixed right sidebar covering Arabic Admin content. Root cause was physical left margin; correction implemented. Actual authenticated visual geometry still requires acceptance.

## Exact next actions
1. Verify integrated develop run #52784874960 to terminal success; resolve any failures and rerun.
2. Once integrated develop CI is green, promote `develop` to `main` via a PR (not direct push); verify PR checks, merge SHA and main CI.
3. Complete authenticated browser acceptance of Admin and Buyer/Merchant Arabic and English shell layout at desktop/tablet/mobile widths. Confirm no sidebar overlap, clipping or page-wide horizontal overflow and that data tables retain local horizontal scrolling. Record evidence; do not claim visual acceptance based only on server HTML or unit tests.
4. Continue remaining Buyer, Merchant and Flutter localization gaps, plus authenticated mobile acceptance.
5. No production deployment as part of source promotion.

## Restrictions
No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separately reviewed authorization. Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work.

---

# Verified continuation — 30 December 2026 (Arabic carrier-tab selector correction)

**Repository:** `nabeel2323/scs-platform`

## Verified state
- PR #404 remains open against `develop`: https://github.com/nabeel2323/scs-platform/pull/404.
- Feature branch: `feat/admin-shipment-detail-localization-20261230`.
- Code head: `1d849e2ef24601fa95f36d924c35a97293bba12c`.
- `develop`: `ef6d8f769bee1bd11a9d4b4d514abb374977cad0`; `main`: `a05afbca1055da4781dcc129754920ea49ea2dd8`.
- Run #52749062181 on prior head `8a4ea8ff9da0bd820c4cfa459139a4824d4242f7` failed only in Admin Ship Operations Arabic test: the carrier tab accessible name includes count `0`, while test expected exact label. Other required jobs passed.
- Corrected selector to a regex matching the localized tab label irrespective of count. Latest code commit: `1d849e2ef24601fa95f36d924c35a97293bba12c`.
- At checkpoint, latest exact-head checks were queued: Mobile (flutter analyze · test), Lint & Typecheck. Remaining required checks not yet reported. Do not merge until all required checks complete successfully.
- No merge or deployment has occurred.

## Completed
- Shipment detail and carrier configuration/recovery localization included in PR #404.
- Admin fixed-sidebar content offset changed from physical margin-left to logical `margin-inline-start`, aligned with sidebar placement in LTR/RTL; mobile resets offset.
- Buyer/Merchant shared main content constrained to viewport width and min-width zero, preserving table/grid local horizontal scroll.
- Regression selectors corrected for tab counts and repeated Arabic/fixture text. Latest carrier tab count selector correction is on the current code head.
- Permission checks, canonical status values, API payloads, justifications, evidence requirements and confirmation guards preserved.

## Visual acceptance still required
User screenshot showed Arabic Admin content covered by fixed right sidebar. The logical offset correction is implemented, but no authenticated browser geometry evidence is yet available. Verify Arabic and English in Admin and Buyer/Merchant at desktop, tablet and mobile: no sidebar overlap, clipping or page-wide horizontal overflow; table/grid scroll remains local. Do not claim visual acceptance from stylesheet tests alone.

## Exact next actions
1. Verify all required CI checks on current PR head; resolve failures and rerun.
2. Merge PR #404 to develop only after green required CI; verify merge SHA and integrated develop CI.
3. Perform authenticated browser acceptance for RTL/LTR shell geometry and record evidence.
4. Continue remaining Buyer, Merchant and Flutter localization and authenticated mobile acceptance.
5. Promote validated develop to main through PR and verify main CI. No deployment as part of source promotion.

## Restrictions
No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separately reviewed authorization. Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work.

---

# Verified continuation — 30 December 2026 (Admin RTL shell correction; PR #404 CI reruns)

**Repository:** `nabeel2323/scs-platform`

## Current GitHub state
- PR #404 remains open against `develop`: https://github.com/nabeel2323/scs-platform/pull/404.
- Branch: `feat/admin-shipment-detail-localization-20261230`; current code head before this memory checkpoint: `f20d34126a864642473240c9492b581eb14688f1`.
- `develop`: `ef6d8f769bee1bd11a9d4b4d514abb374977cad0`; `main`: `a05afbca1055da4781dcc129754920ea49ea2dd8`.
- Latest run on the prior code head #52748218084 was cancelled when the branch advanced. It showed Mobile, Lint & Typecheck, Boundary Lint and Migration Full Apply passing, but Web & Admin App Tests failed due one additional repeated `Acme Store` link in the Arabic shipment detail fixture. The API unit/coverage and integration jobs had not finished.
- Corrected that third brittle assertion to use `getAllByText`. The current exact-head run #52748879123 on `f20d34126a864642473240c9492b581eb14688f1` was queued/starting at checkpoint time. Verify the newest exact-head run and do not merge until every required check passes.
- PR #404 has not been merged. No deployment has occurred.

## Implementation completed in this continuation
- Admin content shell now reserves sidebar space with logical `margin-inline-start` driven by `--admin-sidebar-width`. This places the offset on the left in LTR and right in RTL, matching the fixed sidebar position. Mobile breakpoint resets the logical offset.
- Buyer/Merchant shared `#main-content` now has `width:100%`, `max-width:100%`, and `min-width:0` to prevent wide RTL descendants from expanding the shell; local table/grid horizontal scrolling remains available.
- Admin and Buyer global stylesheet tests assert these shared-shell constraints.
- Fixed three brittle Admin Ship Operations test selectors discovered by exact-head CI: the Arabic timeline tab has an accessible count suffix; recovery queue wording occurs in both section and empty state; shipment store name appears in two entity links. Assertions now tolerate these legitimate repeated accessible labels.
- PR #404 body updated to describe the layout corrections and validation scope.
- Existing shipment/carrier localization work and all operational permissions, canonical status values, API payloads, justifications, evidence and confirmation guards remain unchanged.

## User-reported visual defect / acceptance
- User-provided 1917×998 Arabic Admin screenshot showed the fixed right sidebar obscuring the main content panel.
- Root cause: physical `margin-left` on Admin content despite the sidebar moving to the right in RTL.
- The logical-offset fix is implemented, but browser geometry has not yet been visually accepted. Authenticated browser acceptance must inspect Arabic and English in Admin and Buyer/Merchant at desktop, tablet and mobile widths, verify no overlap/clipping or viewport-wide horizontal overflow, and confirm intentional table/grid scroll regions still work.
- Automated CSS tests are not a substitute for authenticated visual acceptance.

## Exact next actions
1. Verify PR #404 exact-head CI #52748879123 and any rerun triggered by this checkpoint. Resolve every required failure before merge.
2. Merge PR #404 into `develop` only after all required checks pass; verify merge SHA and integrated develop CI.
3. Run authenticated Arabic/English browser acceptance for the shared shells and record evidence before claiming the screenshot issue fully resolved.
4. Continue Buyer/Merchant/Flutter localization gaps and authenticated mobile acceptance.
5. Promote validated `develop` to `main` through a PR and verify main CI. Do not deploy as part of source promotion.

## Restrictions
No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separately reviewed authorization. Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before any staging/security task.

---

# Verified continuation — 30 December 2026 (RTL shared-shell correction and PR #404 CI rerun)

**Repository:** `nabeel2323/scs-platform`

## Verified repository and pull request
- PR #404 remains open against `develop`: https://github.com/nabeel2323/scs-platform/pull/404.
- Feature branch: `feat/admin-shipment-detail-localization-20261230`.
- Implementation head before this memory-only checkpoint: `460865ff664d9c1f18d6c0d50a124ed8d87b829d`.
- `develop`: `ef6d8f769bee1bd11a9d4b4d514abb374977cad0`; `main`: `a05afbca1055da4781dcc129754920ea49ea2dd8`.
- Previous PR #404 run #52743361537 failed only the Web & Admin App Tests due two brittle Arabic assertions: timeline tab accessible name included its count; recovery list text matched both section heading and empty state. Corrected selectors and reran.
- Exact-head CI run #52748218084 on `460865ff664d9c1f18d6c0d50a124ed8d87b829d`: Mobile, Lint & Typecheck and Boundary Lint passed; Unit Tests + Coverage, Web & Admin App Tests, Integration Tests and Migration Full Apply were still running at checkpoint time. Do not merge until every required check reaches success.
- No PR merge or deployment has occurred.

## Completed since previous checkpoint
- Corrected Admin RTL content overlap: `.admin-content` now uses `margin-inline-start` tied to `--admin-sidebar-width`, reserving space on the left in LTR and right in RTL. Mobile breakpoint resets the logical offset to zero. This matches the fixed sidebar's locale-dependent physical edge.
- Constrained Buyer/Merchant shared `#main-content` to `width/max-width:100%` and `min-width:0`, avoiding viewport expansion from wide RTL children while preserving local table/grid scroll behavior.
- Updated Admin global stylesheet regression assertions to enforce logical offset and responsive reset.
- Updated Buyer global stylesheet assertions to enforce the viewport content constraints.
- Fixed the two failing Ship Operations test selectors described above.
- PR #404 description updated to include both shared-shell corrections and test coverage.
- No permissions, API payloads, canonical states, carrier workflow guards or operational behavior changed.

## User-reported UI issue and acceptance criteria
- User supplied a 1917×998 Admin Arabic screenshot showing the right-hand fixed sidebar covering the main content panel.
- Root cause was physical `margin-left` on the Admin content shell despite the sidebar moving to the right for RTL.
- Next visual acceptance must inspect Arabic and English in Admin and Buyer/Merchant app at desktop, tablet and mobile widths. Confirm no overlap/clipping, no viewport-wide horizontal overflow, and preserve intended table-level horizontal scrolling.
- Automated stylesheet checks do not prove actual browser geometry; authenticated browser acceptance is still required.

## Exact next actions
1. Verify run #52748218084 and all required checks for the exact PR head. Fix any failure and rerun.
2. Merge PR #404 into `develop` only after required CI success; verify merge SHA and integrated develop CI.
3. Perform authenticated Arabic/English browser acceptance for the shared shells, including visual geometry at desktop/tablet/mobile widths; record evidence before claiming the screenshot issue is fully accepted.
4. Continue Buyer/Merchant/Flutter localization gaps and authenticated mobile acceptance.
5. Promote validated `develop` to `main` only through a PR and verify main CI. Do not deploy as part of source promotion.

## Restrictions remain
No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separately reviewed authorization. Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before any staging/security task.

---

# Verified continuation — 30 December 2026 (PR #404 Admin Ship Operations localization in progress)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI state
- `develop` is at `ef6d8f769bee1bd11a9d4b4d514abb374977cad0`; post-merge develop CI run #52735511596 passed all required jobs on that exact head. k6 and staging-release jobs were skipped.
- `main` is at `a05afbca1055da4781dcc129754920ea49ea2dd8`; main CI run #52728106736 passed all required jobs on that exact head. k6 and staging-release jobs were skipped.
- PR #404: https://github.com/nabeel2323/scs-platform/pull/404, base `develop`, branch `feat/admin-shipment-detail-localization-20261230`. It groups the Admin shipment detail console and Carrier Configuration & Recovery localization.
- Exact-head CI run #52742631864 was running on the implementation head before this project-memory checkpoint. Mobile analysis/tests, lint/typecheck/format, boundary lint and migration full-apply have passed; API unit/coverage, integration and Web/Admin tests were still running at the last observation. Because this checkpoint advances the PR head, verify the newest exact-head run rather than treating the earlier run as sufficient.
- PR #403 (Ship Operations queue localization) is merged to develop; its merge commit is `20730d5a605000ec72653a2ebf42bd42d33a04ee`. Project-memory updates advanced develop to the head above.
- No deployment or staging operation occurred.

## Completed in PR #404 (pending exact-head CI and merge)
- Shipment detail console: Arabic/English route-derived copy and RTL/LTR for overview, timeline, delivery exceptions, RTS lifecycle, inventory return, carrier operations, labels, confirmations and recovery states.
- Carrier Configuration & Recovery: localized organization selector, masked-credential visibility, routing configuration, uncertain-label recovery and shipment recovery queues, including evidence/confirmation copy and locale-prefixed shipment links.
- Added Arabic route/RTL regression tests for shipment detail tabs and carrier configuration/recovery visibility in the existing Ship Operations suite, which is already included in CI.
- Canonical status/event values, API payloads and behavior remain unchanged. Existing shipment read/write/return/recovery permissions, LOST justification, RTS confirmation, carrier verification evidence and retry confirmation guards are preserved.
- No carrier action, provider call, business-data write, database/security change, staging action or deployment was performed.

## Binding localization decisions
- Arabic is the default locale; supported locales are exactly `ar|en`.
- Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content is bilingual Arabic/English.
- Arabic is RTL; English is LTR. Resolve explicit URL locale and saved preferences according to the existing shared localization architecture; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- Authenticated browser/mobile acceptance remains outstanding. Automated CI does not prove that Arabic is visibly rendering across authenticated app surfaces.

## Exact next actions
1. Verify the latest PR #404 exact-head CI after this memory checkpoint. Fix any required-check failure on the feature branch; merge PR #404 into `develop` only when all required checks pass.
2. Verify post-merge develop CI on the exact merge SHA to terminal success.
3. Continue the remaining Buyer/Merchant/Flutter localization gaps and arrange authenticated Arabic/RTL browser/mobile acceptance. Do not claim acceptance without recorded evidence.
4. After the validated develop state is green, promote `develop` to `main` through a history-preserving PR, verify its merge SHA and main CI. Do not deploy merely because source is promoted.
5. Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before any security/staging work. Keep all previously recorded no-write/no-provider/no-worker/no-RLS/no-deploy restrictions in force.

---

# Latest verified continuation — 30 December 2026 (PR #403 Ship Operations queue localization merged)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI checkpoint
- PR #403 (Admin Ship Operations shipment queue Arabic/English localization) merged by squash. Merge commit and verified `develop` head: `20730d5a605000ec72653a2ebf42bd42d33a04ee`.
- PR #403 exact-head CI run #52732509443 passed on feature head `069807e126b9dd930675cb38558ee14357003553`. The prior run exposed two carrier mutation test assertions with incorrect mock argument counts; both were corrected before the passing run.
- Main remains at `a05afbca1055da4781dcc129754920ea49ea2dd8`; main CI run #52728106736 passed on that exact head, including lint/typecheck, mobile, API unit/coverage, integration, Web/Admin tests, migration full apply, boundary lint, contract/codegen, build and container smoke. k6 and staging-release steps were skipped.
- Post-merge develop CI for `20730d5a605000ec72653a2ebf42bd42d33a04ee` has not yet appeared in the Actions query. Verify it to terminal success before any further promotion.
- No staging/production deployment, carrier operation, business-data write, database permission change, RLS change, worker activation or OTP/provider call was performed.

## Completed PR #403 scope
- Localizes the Admin Ship Operations shipment queue in Arabic and English, using explicit route locale and RTL/LTR direction.
- Localizes queue scopes, filters, search, count, empty/error states, pagination and table headings; preserves locale-prefixed filtering and shipment-detail navigation.
- Adds an Arabic route/RTL regression to the existing Ship Operations suite and includes that suite in the Admin CI regression step.
- Preserves API query semantics, canonical status values, permission gates, pagination and read-only behavior.
- Fixed the carrier-create and carrier-recovery test expectations to include the mutation hook's optional third and fourth arguments; this is test-only and does not alter carrier behavior.

## Exact next actions
1. Verify the post-merge develop CI run on `20730d5a605000ec72653a2ebf42bd42d33a04ee` to terminal success; resolve any failures before proceeding.
2. Continue the Admin localization audit with the shipment detail console and carrier configuration/recovery surfaces. Localize presentation only; preserve write-permission, evidence, confirmation and recovery guards. Do not invoke carrier actions in tests against staging.
3. Then audit remaining Admin routes/shared UI and continue Buyer, Merchant and Flutter localization coverage.
4. Complete authenticated browser/mobile Arabic acceptance. Automated route tests do not establish that Arabic is visibly rendered in a real authenticated session; this remains an explicit acceptance gap.
5. Promote `develop` to `main` only after validated changes and required CI, using a PR and verifying main CI separately. Do not deploy without the separately recorded release authorization.

---

# Latest verified continuation — 30 December 2026 (PR #402 promoted develop to main; PR #403 Ship Operations queue localization open)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI state
- PR #401 (Admin Roles list and role-permission editor Arabic/English localization) merged successfully. Exact-head PR CI run #52719689889 passed. Its squash merge commit and current `develop` head: `165b0ea242e3c63d1fdd7d993b0ed0b287616490`.
- Post-merge develop CI run #52724381802 completed successfully on that exact head. Lint/typecheck/format, mobile, API unit and coverage gates, integration, migration full apply, Web/Admin tests, boundary lint, container build/smoke, contract/codegen and build all passed. k6 and staging-release jobs were skipped.
- PR #402 (history-preserving `develop` → `main` promotion) merged successfully at `a05afbca1055da4781dcc129754920ea49ea2dd8`. `main` now points to that commit; `develop` remains `165b0ea242e3c63d1fdd7d993b0ed0b287616490`.
- Main push CI run #52728106736 on exact main head `a05afbca1055da4781dcc129754920ea49ea2dd8` was still in progress at the last check (lint/typecheck and mobile jobs running). Verify its terminal result; no staging or production deployment has occurred.
- PR #403 is open: https://github.com/nabeel2323/scs-platform/pull/403. Branch `feat/admin-shipments-list-localization-20261230`; current implementation head before this memory checkpoint `1d81e00a37a1b93d43242f496e4651e3f5246483`; base `develop` at `165b0ea242e3c63d1fdd7d993b0ed0b287616490`. Exact-head CI run #52728351691 was queued at last check; verify it after the docs commit changes the head.
- `main` and `develop` are both pushed/verified at the SHAs above. No open PR other than #403 was present at the last open-PR query.

## Completed PR #401 scope
- Admin Roles list and role-permission editor have Arabic/English UI messages, route-derived RTL/LTR, translated labels/counts/protected-role guidance/instructions/recovery states/member impact and Arabic route regression tests.
- Role names, permission keys and API data remain canonical. Permission checks, SUPER_ADMIN protection, actor-permission grant restrictions, platform-role restrictions and audited save flow remain unchanged.
- No backend/database/role assignment/permission data was changed.

## Completed PR #402 promotion
- The verified `develop` branch was merged into `main` through a history-preserving merge PR. No manual ref rewrite or deployment was performed.
- Main CI is a separate required verification step; promotion does not itself establish release readiness or deploy the app.

## Current PR #403 scope
- Localizes the Admin Ship Operations shipments queue in Arabic and English.
- Resolves locale from the explicit route prefix, applies RTL/LTR direction and preserves the locale prefix for filters and shipment-detail navigation.
- Localizes queue scopes, search/filter labels, count, empty/error states, pagination and table headings.
- Adds an Arabic route/RTL regression test to the existing `shipops.test.tsx` suite and explicitly adds that suite to the Admin CI regression step (it was not previously part of the focused CI command).
- Shipment status values, API query semantics, pagination, permission checks and read-only behavior are unchanged. No carrier action or shipment data write is invoked.

## Next exact actions
1. Verify main push CI run #52728106736 on exact main head `a05afbca1055da4781dcc129754920ea49ea2dd8` to terminal success. If it fails, investigate/fix on a follow-up branch without claiming release readiness.
2. Verify PR #403 exact-head CI after the docs checkpoint commit; fix any failures on the feature branch and merge only when all required checks pass.
3. After PR #403 merges, verify develop post-merge CI, then continue the Admin localization audit. The next Ship Operations work is the shipment detail console and carrier configuration/recovery page; preserve all write-permission/evidence/confirmation guards and never trigger carrier actions during localization tests.
4. Continue remaining Buyer/Merchant/Flutter localization, bilingual product-content parity and authenticated Arabic/RTL acceptance. CI tests alone do not prove the Arabic UI is visibly rendering for an authenticated user.
5. Preserve restrictions: no RLS/grant/role/policy changes, SQL remediation, Render restart/redeploy, worker activation, OTP/provider calls, business-data writes, QA cleanup or staging release without separate reviewed authorization. Do not run OTP tests against staging.

---

# Latest verified continuation — 30 December 2026 (PR #400 merged; PR #401 role localization open)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI state
- PR #400 (Admin Returns Oversight Arabic/English localization) merged successfully: https://github.com/nabeel2323/scs-platform/pull/400.
- PR #400 final exact head: `577c520b7374ee40edeb1bcb9851ba8461ed76e8`. Exact-head CI run #52716396151 completed successfully. Lint/typecheck, mobile, migration full apply, API unit/coverage, Web/Admin tests, integration, boundary lint, container build/smoke, contract/codegen and build passed. k6 and staging-release jobs were skipped.
- PR #400 squash merge commit and current `develop` head: `6c3672b77a2f14c41e98594696c030b904877ee1`.
- Post-merge develop CI run #52719236596 is still in progress on that exact head. Lint/typecheck, mobile and boundary lint passed; API unit/coverage, integration, migration full apply and Web/Admin tests were still running at last check. Do not promote to `main` until this run reaches terminal success.
- PR #401 is open: https://github.com/nabeel2323/scs-platform/pull/401. Branch `feat/admin-role-management-localization-20261230`, latest implementation head before this memory checkpoint `46093dcaa54447b9ec46360a0f75d3e64707b9b5`, base `develop` at `6c3672b77a2f14c41e98594696c030b904877ee1`. Exact-head CI must be verified after this docs commit. PR is mergeable at the last read.
- `main` remains `4b448383e90f26c068d30d26ff12e62dd4b6bf0c`. No develop-to-main PR is open. No deployment occurred or is authorized.

## Completed PR #400 scope
- Admin Returns Oversight has Arabic/English messages, route-derived locale, RTL/LTR direction, localized status labels, headings, filters, dates, amounts, loading, empty, error, retry and refresh copy.
- Arabic route/RTL regression test is included in CI.
- Existing permissions, API behavior, status filtering, stale-result recovery and retry behavior remain intact.
- Authenticated browser/mobile acceptance is still required; CI does not prove that Arabic is visibly rendering in the authenticated UI.

## Current PR #401 scope
- Admin Roles list and role-permission editor now have Arabic/English UI messages and route-derived RTL/LTR.
- Localizes headings, table labels, counts, protected-role guidance, permission editor instructions, save/recovery states and member-impact copy.
- Keeps role names, permission keys and API data canonical; preserves permission checks, SUPER_ADMIN protection, actor-permission grant restrictions, platform-role restrictions, and audited save flow.
- Added Arabic route/RTL tests to the existing roles recovery and permission editor suites, both already included in CI.
- No backend, database, role assignment or permission data was changed.

## Next exact actions
1. Verify the exact-head CI for PR #401 after this documentation commit. Fix failures on its branch; merge only when all required checks pass.
2. Verify develop run #52719236596 on exact merge head `6c3672b77a2f14c41e98594696c030b904877ee1` to terminal success.
3. After PR #401 merges, verify its post-merge develop CI. Then open a history-preserving `develop` → `main` PR, validate and merge only after required checks pass, and verify main CI. Do not deploy.
4. Continue the Admin route-by-route localization audit (remaining unlocalized operational routes include Ship Operations and other shared ManagementPage routes); do not redo already localized routes or sidebar.
5. Continue Buyer/Merchant/Flutter localization, bilingual product-content parity and authenticated Arabic/RTL acceptance across all app surfaces.
6. Preserve restrictions: no RLS/grant/role/policy changes, SQL remediation, Render restart/redeploy, worker activation, OTP/provider calls, business-data writes, QA cleanup or staging release without separate reviewed authorization. Do not run OTP tests against staging.

---

# Continuation checkpoint — 30 December 2026 (Admin Returns localization in PR #400)

**Repository:** `nabeel2323/scs-platform`

## Verified source/CI state
- PR #399 (permanent project-memory refresh after PR #398) merged successfully. Current `develop` head before PR #400: `294f3e0188ae2648228aabe4513dc403682841b6`.
- Develop push CI run #52713147498 on that exact head completed successfully. Lint/typecheck, mobile, Web/Admin tests, integration, API unit/coverage, full migration apply, boundary lint, contract/codegen, container smoke and build passed. k6 and staging-release jobs were skipped.
- PR #400: https://github.com/nabeel2323/scs-platform/pull/400, branch `feat/admin-returns-localization-20261230`.
- Initial PR #400 head `19c4fd850b21bf1bd85098a7b976a61d58467cb5` failed only the new Admin returns regression. Exact cause: the test queried for a “Retry returns” button while the component rendered the shared generic “Retry” button. CI run #52713445505 otherwise passed lint/typecheck, mobile, integration, migration, API coverage, boundary, contract/codegen, container smoke and build.
- Corrected the recovery UI so its retry action is translated in the Returns page (instead of relying on a generic unlocalized shared error component); localized the refresh and loading labels as well. Added commit `6b4f338c4e8a4f05c6a66e5b9dce78cb2ae507ff` to PR #400.
- New exact-head PR CI run #52716260835 is running on `6b4f338c4e8a4f05c6a66e5b9dce78cb2ae507ff`. At last verification, lint and mobile jobs were in progress. Do not merge PR #400 until all required checks on the final exact head pass.
- `main` remains at `4b448383e90f26c068d30d26ff12e62dd4b6bf0c`; no develop-to-main PR is open. Do not promote until PR #400 is merged and post-merge develop CI passes. No deployment is authorized.

## PR #400 implementation scope
- Admin Returns Oversight now has Arabic/English message dictionaries; locale is resolved from explicit route prefix, with Arabic RTL and English LTR.
- Localized page heading/subtitle, filters, status labels, table headings, dates, amounts, empty/loading/error/retry/refresh states and recovery messaging.
- Added Arabic route regression coverage and CI step. Existing permissions, API requests, status filtering, stale-result handling and retry behavior are preserved.
- Do not treat CI as authenticated browser acceptance. User previously reported Arabic not visible in UI; authenticated browser/mobile acceptance remains required across Admin, Buyer, Merchant and Flutter.

## Next exact actions
1. Verify run #52716260835 for the exact current PR #400 head. Fix failures, rerun and merge only after all required checks pass.
2. Verify the merge commit and post-merge `develop` CI. Then create and validate a history-preserving `develop` → `main` PR, merge after green checks, and verify main CI. Do not deploy.
3. Continue the Admin route-by-route localization audit without repeating already localized routes/sidebar. Then continue Buyer, Merchant and Flutter localization, bilingual product content parity, and authenticated Arabic/RTL acceptance.
4. Maintain existing restrictions: no RLS/grant/role/policy changes, SQL remediation, Render restart/redeploy, worker activation, OTP/provider calls, business-data writes, QA cleanup or staging release without separate reviewed authorization. Do not run OTP tests against staging.

---

# Latest verified continuation — 30 December 2026 (PR #398 merged; develop CI running)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI checkpoint
- PR #398 (Admin Payments/refunds, Reconciliation and Settlement Adjustments Arabic/English localization) is merged to `develop`: https://github.com/nabeel2323/scs-platform/pull/398.
- Exact PR head: `3139e42d755ac58f2f4fe7d44d18f90a4dce929d`. Exact-head CI run #52642462660 completed successfully. Lint/typecheck, mobile, migration full apply, integration, boundary lint, Web/Admin tests, unit tests/coverage, contract/codegen, build and container smoke test passed. k6 smoke and staging release jobs were skipped.
- Squash merge commit and current `develop` head: `3e4bfd891c0a74c304c9e5318b3f2596a3120270`.
- Post-merge develop push CI run #52706892514 is still in progress. At this checkpoint, `pnpm lint`, `pnpm typecheck`, Flutter analyze and Flutter pub get passed; `pnpm format:check` and `flutter test` are running. Do not call develop CI green or promote until this run completes successfully.
- `main` remains at `4b448383e90f26c068d30d26ff12e62dd4b6bf0c`. No develop-to-main PR is open. After develop CI is green, create a history-preserving develop-to-main PR, validate and merge it, then verify main CI. Do not deploy.
- Vercel statuses on the develop commit were pending at the last check; do not treat them as completed deployments.

## Localization status and next work
- Admin localization slices merged: PRs #391, #393, #394, #395, #396, #397 and now #398.
- PR #398 localizes Admin payments/refunds, reconciliation and settlement-adjustment workflows, including locale-aware dates/amounts, translated statuses/controls, Arabic route regressions and RTL-aware table alignment. Existing permission, evidence, reconciliation, dual-approval and FX posting guards remain intact.
- Admin sidebar already derives locale from the route, uses translated navigation/group messages, sets RTL/LTR direction, and keeps permission-filtered navigation. Do not redo this completed shared-navigation work.
- Repository tree currently contains 56 Admin `page.tsx` routes. Next implementation task after CI/promotion is a route-by-route Admin localization audit to identify remaining untranslated pages and shared UI; then complete Buyer/Merchant/Flutter screen coverage.
- Arabic remains default; supported locales exactly `ar|en`; scope Buyer Web, Merchant Portal, Admin Web and Flutter Mobile; product content bilingual; Arabic RTL and English LTR. Preserve explicit URL/saved preferences, do not infer browser locale, mass-change preferences or overwrite canonical merchant-entered content.
- User-reported Arabic invisibility remains unresolved until authenticated browser/mobile acceptance verifies actual rendered Arabic across all app surfaces. Green CI alone is not visual acceptance.

## Security and release restrictions
- No RLS/grant/role/policy changes, SQL remediation, Render restarts/redeploys, worker activation, OTP/provider calls, business-data writes, QA cleanup or staging release without separate reviewed authorization.
- Do not run OTP tests against staging. Source contains OTP redaction protections, but historical plaintext log observations remain unexplained.
- Source promotion to `main` is not deployment authorization.

## Exact next actions
1. Re-check develop CI run #52706892514 on exact head `3e4bfd891c0a74c304c9e5318b3f2596a3120270`; resolve failures on a feature branch if any. Promote only after all required jobs pass.
2. Open and validate a history-preserving `develop` → `main` PR; merge only after required checks pass; verify main CI. Do not deploy.
3. Audit the 56 Admin page routes and shared components for remaining untranslated user-facing copy, route locale handling, RTL/logical CSS and regression coverage. Do not redo localized routes or the already-localized sidebar.
4. Continue Buyer/Merchant/Flutter coverage, bilingual catalog parity and authenticated Arabic/RTL browser/mobile acceptance.
5. Preserve read-only security boundaries and update this memory checkpoint after each material merge.

---

# Latest verified continuation — 30 December 2026 (PR #397 merged; PR #398 validation in progress)

**Repository:** `nabeel2323/scs-platform`

## Git and CI checkpoint
- PR #397 merged to `develop` at `07df34027cc6d95cfb8a17dcdef55c5735a894d2`; its exact-head CI passed.
- PR #398 is open: https://github.com/nabeel2323/scs-platform/pull/398. It localizes Admin Payments/refunds, Reconciliation and Settlement Adjustments in Arabic/English, adds route-derived `lang`/`dir`, locale-aware dates/amounts, translated statuses and controls, and Arabic route regression tests.
- Current PR #398 head before this documentation checkpoint: `09469dd1ab16b04700c30b9d0fe6c01e2a0719a6`. CI run #52641280262 is in progress on that exact head. Lint/typecheck/format, mobile, migration full apply, boundary lint, and all Web/Admin regression tests (including the new financial workflow tests) have passed. API unit coverage and integration tests remain in progress. Re-verify the new exact-head run after this documentation commit.
- Current `develop` head: `3d84271a69ec51314adfded9b79adaa90bb8f2d0`; post-merge develop CI run #52639047949 remained pending at last check. Verify the latest develop head's terminal-success CI after PR #398 merges.
- `main` remains `4b448383e90f26c068d30d26ff12e62dd4b6bf0c`; no develop-to-main PR is open.
- No financial actions, DB changes, provider calls, staging release, restart or deployment occurred.

## Localization status
- Admin slices merged: PRs #391, #393, #394, #395, #396 and #397.
- PR #398: payments/refunds, reconciliation and settlement-adjustment workflows. Existing APIs, permission checks, manual-refund evidence requirements, reconciliation write gates, dual-approval and FX posting guards are preserved.
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content bilingual. Arabic RTL; English LTR. Respect explicit URL and saved locale preferences; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- User-reported Arabic invisibility remains unresolved until authenticated browser/mobile acceptance verifies rendered UI across app surfaces.

## Exact next actions
1. Verify PR #398 current exact-head CI after the documentation checkpoint; fix any remaining required-check failure, then squash-merge only when all required checks pass.
2. Verify post-merge develop CI on its exact new head. Only after green, open a history-preserving develop-to-main PR, validate and merge it, then verify main CI. Do not deploy.
3. Complete remaining Admin route/shared-navigation localization audit, then Buyer/Merchant/Flutter coverage and authenticated Arabic/RTL acceptance.
4. Continue the read-only security audit using the findings below. Do not change RLS/grants or deploy without separate reviewed authorization.

## Security and release restrictions
- No RLS/grant/role/policy changes, SQL remediation, Render restarts/redeploys, worker activation, OTP/provider calls, business-data writes, QA cleanup or staging release without separate reviewed authorization.
- Do not run OTP tests against staging. Current deployed source contains redaction, but historical plaintext log events remain unexplained.
- Source promotion to `main` is not deployment authorization.

---

---

---

---

---

---

# Latest verified continuation — 30 December 2026 (PR #395 merged; PR #396 in validation)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI state
- `develop` points to `4632982aad3ad80069de734fa5c9584af41d5c54` (PR #395 merge).
- `main` remains at `4b448383e90f26c068d30d26ff12e62dd4b6bf0c` (PR #392 promotion).
- PR #395 (Admin product-type detail and attribute builder localization) merged successfully to `develop` at `4632982aad3ad80069de734fa5c9584af41d5c54`. Its exact-head CI run #52616057670 passed all required jobs: lint/typecheck, Flutter, Web/Admin including builder regression, boundary lint, integration, API coverage, migration full apply, contract/codegen, build and container smoke. k6 and staging release were skipped.
- Post-merge `develop` CI run #52621469957 was queued/in progress at this checkpoint. Do not call integrated develop green until this exact merge-head run completes successfully.
- PR #396 (Admin Analytics and Data Quality Arabic/English localization) is open: https://github.com/nabeel2323/scs-platform/pull/396.
- Branch: `feat/admin-analytics-data-quality-localization-20261230`; latest head: `6b652af794c23055441da0e71c457fcf7ba251d7`. Earlier PR CI run #52621836075 started on superseded head `66a9d4f1755fad257b8c528b7e1418f4b4feb1e3`; verify a fresh exact-head run for the latest branch head before merge.
- No staging or production deployment occurred. Vercel preview deployment rate limits remain an external infrastructure constraint and do not replace GitHub CI.

## Completed localization slices
- PR #391: Admin entity actions (user status, memberships/roles, disputes, category/brand editors and offer governance).
- PR #393: Admin product create/edit, bilingual title/description and media alt text.
- PR #394: Admin product-type list/create/publish.
- PR #395: Admin product-type detail, attribute tree/configuration, variant dimensions, product states and locale-prefixed navigation.
- PR #396 (in progress): Admin analytics events/activity and catalog data-quality dashboards, including Arabic/English copy, route-derived lang/dir, locale-aware dates/numbers, permission/error/loading/empty states and regression coverage.

## Binding localization decisions
- Arabic default; supported locales exactly `ar|en`.
- Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile.
- Product content bilingual; Arabic RTL, English LTR.
- Respect explicit URL and saved locale preferences. Do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- User-reported Arabic invisibility remains unresolved until authenticated browser/mobile acceptance verifies rendered UI across app surfaces.

## Exact next actions
1. Verify PR #396 latest exact-head CI, including Admin analytics/data-quality localization regression coverage. Fix failures on its branch; merge only when every required check passes.
2. Verify post-merge develop CI run #52621469957 to terminal success, then verify the post-merge develop CI after PR #396 merges.
3. Promote the validated develop state to main through a history-preserving PR only after integrated develop CI is green; verify merge SHA and post-merge main CI. Do not deploy.
4. Continue the remaining Admin route localization audit, then complete Buyer/Merchant/Flutter coverage and arrange authenticated browser/mobile acceptance for Arabic default, locale switching, persistence, translated controls and RTL.
5. Continue staging security audit read-only: full grants/access-model inventory, OTP plaintext log source tracing/redaction design, worker activation tracing and safe migration/seed procedure documentation.

## Security and release restrictions
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work.
- No RLS/grant/role/policy changes, SQL remediation, Render restarts/redeploys, worker activation, OTP/provider calls, business-data writes, QA cleanup or staging release without separate reviewed authorization.
- Plain-text OTP logging remains unresolved; do not run OTP tests until redaction is implemented and verified.
- Source promotion to `main` is not authorization to deploy staging or production.

---

# Latest verified continuation — 29 December 2026 (PR #395 builder localization)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI
- PR #392 (`develop` → `main`) merged at `4b448383e90f26c068d30d26ff12e62dd4b6bf0c`; post-merge main CI run #52598507966 completed successfully across required jobs including API coverage, integration, build and container smoke test. k6 and staging release were skipped.
- PR #394 (Admin product-type list localization) merged to `develop` at `9adce6c526b084c076aee914869f6d3a0bc1d5d6`.
- Develop push CI run #52603780395 has lint/typecheck, Flutter, boundary lint, Web/Admin and migration full apply passed; API coverage and integration remained in progress at last check. Verify terminal success.
- PR #395 (Admin product-type detail/builder localization) is open: https://github.com/nabeel2323/scs-platform/pull/395.
- Branch: `feat/admin-product-type-builder-localization-20261229`; source head before this memory refresh: `1368f17de824ac5de97c90e8e370e4bd41959e59`.
- Earlier runs on superseded heads were cancelled; latest exact-head run for the source before this checkpoint was #52604948851 and was queued. Verify the new head after this memory commit and its exact-head checks.
- PR #395 localizes detail overview/tabs, attribute tree/search/actions, attribute configuration toggles, variant-dimension panel, publish-readiness headings, save/publish actions, product list states and locale-prefixed navigation from both product-type list and detail. Arabic/English regression tests are added to curated Admin CI.
- Existing API methods/payloads, dirty tracking, save-before-publish, permission checks, publication gates and variant selection semantics remain unchanged.

## Completed localization slices
- PR #391: Admin entity actions (users, organization memberships/roles, disputes, category/brand editors, offer governance).
- PR #393: Admin product create/edit, bilingual title/description and media alt text.
- PR #394: Admin product-type list/create/publish UI.
- PR #395: Admin product-type detail and builder panels (in progress; not complete until CI passes and PR merges).

## Binding localization decisions
- Arabic default; supported locales exactly `ar|en`.
- Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile.
- Product content bilingual; Arabic RTL, English LTR.
- Respect explicit URL and saved locale preferences. Do not infer from browser language, mass-change saved preferences, or overwrite canonical merchant-entered content.
- User-reported Arabic invisibility remains unresolved until authenticated browser/mobile acceptance verifies rendered UI across app surfaces.

## Exact next actions
1. Verify PR #395 latest exact-head CI, including builder localization tests and existing product-type recovery tests. Fix failures on its branch; merge only when every required check passes.
2. Verify develop push run #52603780395 to terminal success and verify post-merge develop CI after PR #395 merges.
3. Continue remaining Admin localization gaps, then audit Buyer/Merchant/Flutter coverage and arrange authenticated browser/mobile acceptance for Arabic default, locale switching, persistence and RTL.
4. Continue staging security audit read-only: full grants/access-model inventory, OTP plaintext log source tracing/redaction design, worker activation tracing, and safe migration/seed procedure documentation.

## Security and release restrictions
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work.
- No RLS/grant/role/policy changes, SQL remediation, Render restarts/redeploys, worker activation, OTP/provider calls, business-data writes, QA cleanup, or staging release without separate reviewed authorization.
- Plain-text OTP logging remains unresolved; do not run OTP tests until redaction is implemented and verified.
- Source promotion to `main` is not authorization to deploy staging or production.

---

# Latest verified continuation — 29 December 2026 (product-type builder localization PR #395)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI
- PR #392 (`develop` → `main`) merged at `4b448383e90f26c068d30d26ff12e62dd4b6bf0c`; `main` points to this SHA.
- Main post-merge CI run #52598507966 completed successfully. Lint/typecheck, Flutter, Web/Admin, API coverage, integration, migration full apply, boundary lint, build, contract/codegen, and container smoke test passed. k6 and staging release were skipped.
- PR #394 (Admin product-type list localization) merged to `develop` at `9adce6c526b084c076aee914869f6d3a0bc1d5d6`.
- Post-merge develop push CI run #52603780395: lint/typecheck, Flutter, boundary lint, Web/Admin and migration full apply passed; API coverage and integration remained in progress at last check. Verify terminal success.
- PR #395 (Admin product-type detail/builder localization) is open: https://github.com/nabeel2323/scs-platform/pull/395.
- Branch: `feat/admin-product-type-builder-localization-20261229`; latest head when this checkpoint was authored: `cdad1235b178123ae474ac4737d4510e77d06dd2`.
- Exact-head run #52604391809 was superseded by the dependency fix; new run #52604545710 was pending/queued at last check. Re-verify latest head and CI.
- PR #395 localizes product-type detail overview/tabs, attribute tree/search/actions, attribute configuration toggles, variant-dimension panel, publish-readiness headings, save/publish actions, product list states and navigation. It adds Arabic/English regression tests to curated Admin CI.
- API methods and payloads, dirty tracking, save-before-publish, permissions, publication gates and variant selection semantics remain unchanged.

## Completed localization slices
- PR #391: Admin entity actions (user status, organization memberships/roles, disputes, category/brand editors, offer governance).
- PR #393: Admin product create/edit, bilingual title/description and media alt text.
- PR #394: Admin product-type list and create/publish actions.
- PR #395: Admin product-type detail and builder panels (in progress; do not treat as complete until CI passes and PR merges).

## Binding localization decisions
- Arabic default; supported locales exactly `ar|en`.
- Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile.
- Product content bilingual; Arabic RTL, English LTR.
- Respect explicit URL and saved locale preferences. Do not infer from browser language, mass-change saved preferences, or overwrite canonical merchant-entered content.
- User-reported Arabic invisibility remains unresolved until authenticated browser/mobile acceptance verifies rendered UI across app surfaces.

## Exact next actions
1. Verify PR #395 latest exact-head CI, including new builder localization test. Fix any failures on its branch; merge only when every required check passes.
2. Verify develop push run #52603780395 to terminal success and verify post-merge develop CI after PR #395 merges.
3. Continue the remaining Admin localization gaps, then audit Buyer/Merchant/Flutter coverage and arrange authenticated browser/mobile acceptance for Arabic default, locale switching, persistence and RTL.
4. Continue staging security audit read-only: full grants/access-model inventory, OTP plaintext log source tracing/redaction design, worker activation tracing, and safe migration/seed procedure documentation.

## Security and release restrictions
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work.
- No RLS/grant/role/policy changes, SQL remediation, Render restarts/redeploys, worker activation, OTP/provider calls, business-data writes, QA cleanup, or staging release without separate reviewed authorization.
- Plain-text OTP logging remains unresolved; do not run OTP tests until redaction is implemented and verified.
- Source promotion to `main` is not authorization to deploy staging or production.

---

# Latest verified continuation — 29 December 2026 (PR #392 merged; PR #394 validation retry)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and release state
- PR #392 (`develop` → `main`) merged successfully: `4b448383e90f26c068d30d26ff12e62dd4b6bf0c`.
- `main` now points to `4b448383e90f26c068d30d26ff12e62dd4b6bf0c`; post-merge main CI run #52598507966 was still in progress at the last check. Lint/typecheck, Flutter, Web/Admin, migration full apply, and boundary lint passed; API coverage and integration remained in progress. Verify container build/smoke and all remaining required jobs before calling main CI green.
- `develop` remains at `c4dba51c3f6f8431b8faf6a6adadf97d7d75cc4c`.
- PR #394 (Admin product-type management localization) remains open: https://github.com/nabeel2323/scs-platform/pull/394.
- Branch: `feat/admin-product-types-localization-20261229`. Test-fix commit: `8ed7ce1af27f57ee7c43927bff101e2df92f034c`.
- Initial exact-head run #52594209540 failed only because a test used `getByText('مسودة')` when both the filter option and status badge correctly render that label. The assertion was changed to allow multiple matches.
- Exact-head retry run #52598593651 passed lint/typecheck, Flutter, Web/Admin tests (including product-type localization), boundary lint, and migration full apply. API coverage and integration were still running at the last check. Do not merge PR #394 until both complete successfully and all exact-head checks are green.
- No staging or production deployment occurred.

## Completed localization slices
- PR #391: Admin user status, organization membership/role assignment, dispute resolution, category/brand editors, and offer governance.
- PR #393: Admin product create/edit localization, independent Arabic/English title and description, and bilingual media alt text.
- PR #394: Admin product-type list, filters, table, create dialog, validation, category assignment, status/scope badges, metadata, schema summary, localized publish confirmation, and Arabic/English RTL/LTR regression tests in CI.
- PR #392 promotion is complete; this is source promotion only, not deployment authorization.

## Binding localization decisions
- Arabic default; supported locales exactly `ar|en`.
- Scope: Buyer Web, Merchant Portal, Admin Web, Flutter Mobile.
- Product content bilingual; Arabic RTL, English LTR.
- Preserve explicit URL and saved locale preferences; do not infer from browser language, mass-change preferences, or overwrite canonical merchant-entered content.
- User-reported Arabic invisibility remains unresolved until authenticated browser/mobile acceptance verifies rendered UI across app surfaces.

## Exact next actions
1. Verify main post-merge CI run #52598507966 to terminal success, including API coverage, integration, build, and container smoke test. Do not deploy.
2. Verify PR #394 retry run #52598593651 to terminal success; merge only when all required exact-head checks pass. Verify merge SHA and post-merge develop CI.
3. Continue Admin product-type builder localization: attribute tree, attribute configuration panel, variant dimension selector, detail editor, publish-readiness banner, and products tab. Preserve locale-prefixed navigation and existing API/write semantics.
4. Audit remaining Buyer/Merchant/Flutter localization gaps and arrange authenticated browser/mobile acceptance for Arabic default, locale switching, persistence, translated controls and RTL.
5. Continue staging security audit read-only: complete grants/access-model inventory, OTP plaintext log source tracing/redaction design, worker activation tracing, and safe migration/seed procedure documentation.

## Security and release restrictions
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work.
- No RLS/grant/role/policy changes, SQL remediation, Render restarts/redeploys, worker activation, OTP/provider calls, business-data writes, QA cleanup, or staging release without separate reviewed authorization.
- Plain-text OTP logging remains unresolved; do not run OTP tests until redaction is implemented and verified.
- Promoting source to `main` is not authorization to deploy staging or production.

---

# Latest verified continuation — 29 December 2026

**Repository:** `nabeel2323/scs-platform`

## Verified Git and release state
- PR #391 (Admin entity-action localization) merged to `develop`: `14658443808da6938e3d2564f4b655d2a7695fe0`.
- PR #393 (Admin product create/edit localization) merged to `develop`: `c4dba51c3f6f8431b8faf6a6adadf97d7d75cc4c`.
- Current `develop` at this checkpoint: `c4dba51c3f6f8431b8faf6a6adadf97d7d75cc4c`.
- Current `main`: `5b2b0ffa59cd778e06f260b3b970179b33e870a0`.
- PR #392 (`develop` → `main`) is open and points at `c4dba51c3f6f8431b8faf6a6adadf97d7d75cc4c`: https://github.com/nabeel2323/scs-platform/pull/392.
- Exact-head develop push run #52593253264 and PR run #52593262598 were still in progress at checkpoint: lint/typecheck, Flutter, Web/Admin, migration full apply and boundary lint passed; API coverage and integration remained in progress. Do not merge #392 until both exact-head runs succeed.
- PR #394 (Admin product-type management localization) is open: https://github.com/nabeel2323/scs-platform/pull/394. Branch `feat/admin-product-types-localization-20261229`; current head when this checkpoint was authored: `9a4863869a1cae9ecb04243e03e7aa74211023b7`. Its exact-head CI had started; lint/typecheck and Flutter were in progress. Re-verify the latest head and all required jobs before merge.
- No staging or production deployment has occurred.

## Completed localization slices
- PR #391 localizes Admin user status, organization membership and role assignment, dispute resolution, category and brand editors, and offer governance controls.
- PR #393 localizes Admin product create/edit form, validation and review states; preserves independent Arabic/English product title and description; adds separate persisted English/Arabic media alt-text fields. Existing API contracts, idempotency, optimistic locking and authorization are preserved.
- PR #394 localizes Admin product-type list, filters, table, create dialog, validation, category assignment, status/scope badges, metadata, and schema summary. It adds shared bilingual messages and Arabic/English RTL/LTR regression tests to CI. API routes/payloads, permission checks, publication gates and request de-duplication remain unchanged.

## Binding localization decisions
- Arabic default; supported locales exactly `ar|en`.
- Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile.
- Product content bilingual; Arabic RTL and English LTR.
- Respect explicit URL and saved locale preferences. Do not infer from browser language or mass-change saved preferences. Do not overwrite canonical merchant-entered content.
- User-reported Arabic invisibility in the UI remains unresolved until authenticated browser acceptance verifies the rendered experience across app surfaces.

## Exact next actions
1. Verify PR #392 exact-head checks and post-merge develop push CI. Merge PR #392 only when both are green, then verify main merge SHA and post-merge main CI. Do not deploy.
2. Finish PR #394 exact-head CI; inspect/fix failures on its branch and merge only when all required checks pass. Verify post-merge develop CI.
3. Continue Admin product-type builder localization (attribute tree, attribute configuration panel, variant dimension selector, and product-type detail editor), then audit remaining Buyer/Merchant/Flutter localization gaps.
4. Arrange manual authenticated browser/mobile acceptance for Arabic default, locale switching, persistence, translated controls and RTL layout. Record evidence and unresolved blockers.
5. Continue staging security audit in read-only mode only: full grants/access-model inventory, OTP plaintext log source tracing and redaction design, worker activation tracing, and safe migration/seed procedure documentation.

## Security and release restrictions
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work.
- No RLS/grant/role/policy changes, SQL remediation, Render restarts/redeploys, worker activation, OTP/provider calls, business-data writes, QA cleanup, or staging release without separate reviewed authorization.
- Plain-text OTP logging remains unresolved; do not run OTP tests until redaction is implemented and verified.
- Source promotion to `main` is not authorization to deploy staging or production.

---

# Latest verified project checkpoint — 29 December 2026 (PR #393 head updated)

**Repository:** `nabeel2323/scs-platform`

- PR #391 merged to `develop` at `14658443808da6938e3d2564f4b655d2a7695fe0`.
- Current `develop`: `c5217fe339662887e1506cad00ec00012f73f01d`; current `main`: `5b2b0ffa59cd778e06f260b3b970179b33e870a0`.
- PR #392 (`develop` → `main`) remains open. Exact-head PR checks passed (run #52581918227). Develop push run #52581908213 has all jobs passed except Container Build & Smoke Test, which was still running at last verification. Merge only after that run succeeds and PR checks remain green.
- PR #393 (Admin product create/edit localization) remains open: https://github.com/nabeel2323/scs-platform/pull/393. Branch `feat/admin-product-form-localization-20261229`; latest head `766bce7978d52fa78fcf48ec7e1741c7367ab9eb`. Latest exact-head CI was queued/pending at the time this checkpoint was written; previous run on older head was superseded/cancelled.
- PR #393 localizes create/edit form content, review checklist, conflict and media actions; derives RTL/LTR from route locale; keeps Arabic/English title and description fields separate; and supports distinct persisted English/Arabic media alt text using the existing API. Regression tests cover Arabic, English, RTL/LTR and bilingual values and are added to the curated Admin CI job.
- Existing API payloads, idempotency, optimistic locking, authorization and draft-only creation remain unchanged. No staging or production deployment occurred.
- Arabic remains the default locale; supported locales exactly `ar|en`; scope all apps; product content bilingual; preserve saved preferences and canonical content.
- Arabic visibility in the live UI remains unresolved until manual browser acceptance evidence is captured.
- Security restrictions remain: no staging release/deployment, RLS/grant/policy changes, SQL remediation, Render restarts, worker activation, OTP/provider calls, or business-data writes without separate reviewed authorization. Plain-text OTP logging remains unresolved; do not run OTP tests until redaction is verified.

## Exact next action
1. Verify latest PR #393 exact-head CI; inspect/fix failures on the same branch and merge only when every required check passes.
2. Verify develop push run #52581908213 completes successfully; then merge PR #392 only with green exact-head checks, verify main merge SHA and post-merge main CI. Do not deploy.
3. After PR #393 merges, continue the highest-priority remaining Admin localization gap, then manual browser acceptance of Arabic across app surfaces.
4. Continue staging security audit in read-only mode only until separately authorized.

---

# Verified continuation checkpoint — 29 December 2026 (PR #391 merged; PR #392 promotion open)

**Repository:** `nabeel2323/scs-platform`

## Verified Git and CI state
- PR #391 (Admin entity-action Arabic/English localization) merged into `develop` at `14658443808da6938e3d2564f4b655d2a7695fe0`.
- PR #391 exact-head CI run #52568819295 completed successfully. Required lint/typecheck, Flutter, boundary lint, Web/Admin tests, API coverage, integration, migration full-apply, contract/codegen, build and container smoke checks passed. k6 and staging release were skipped.
- `develop` currently points to `14658443808da6938e3d2564f4b655d2a7695fe0`.
- `main` remains `5b2b0ffa59cd778e06f260b3b970179b33e870a0`.
- Post-merge develop push CI run #52581603414 is still in progress; do not treat integrated develop CI as green until terminal success is verified.
- PR #392 (develop → main, history-preserving promotion) is open: https://github.com/nabeel2323/scs-platform/pull/392. It includes PR #391. Merge only after the post-merge develop CI and PR #392 exact-head checks are green.
- No staging release, staging deployment, or production deployment occurred.

## Localization decisions and next implementation
- Binding decisions: Arabic default; supported locales exactly `ar|en`; all apps (Buyer Web, Merchant Portal, Admin Web, Flutter); product content bilingual; Arabic RTL and English LTR; preserve saved preferences and canonical merchant-entered content.
- PR #391 localized Admin user status actions, organization memberships, dispute resolution, category/brand editors and offer governance actions, with regression tests in CI.
- **Next implementation slice:** Admin product create/edit form localization. Translate all visible form sections, validation/loading/error/success/conflict messages, dynamic attribute controls, media controls and review/publish summary. Preserve bilingual title/description fields, add/retain bilingual media alt text support without overwriting canonical content, apply route-derived `lang` and RTL/LTR, and preserve API payloads, optimistic locking, idempotency and authorization. Add focused Arabic/English regression tests and CI coverage.
- User-reported issue that Arabic is not visible in the live UI remains unresolved until manual browser acceptance with screenshots/evidence.

## Security and release restrictions
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work.
- Keep staging security work read-only: no RLS/grant/role/policy changes, SQL remediation, Render restarts/redeploys, worker activation, provider/OTP calls, business-data writes, QA cleanup, or staging release without separate reviewed authorization.
- Plain-text OTP logging remains unresolved; do not run OTP tests until redaction is implemented and verified.
- Preserve the manual-only staging release gate. Promoting source to `main` is not authorization to deploy staging or production.

---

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

## Latest verified checkpoint — 29 December 2026

**Repository:** `nabeel2323/scs-platform`

- `develop`: `a635a50e55c1ae90e0c3e0189a9c149ba9b18291`.
- PR #388 (shared Admin management localization) merged into develop; PR #389 promoted that validated state to main.
- PR #389 merge commit / current `main`: `5b2b0ffa59cd778e06f260b3b970179b33e870a0`.
- PR #389 exact-head workflows #52550132148 and #52550175110 completed successfully. Required checks passed; staging-release and k6 jobs were skipped.
- Post-merge main CI run #52557003845 is still in progress at last verification. Mobile, lint/typecheck, boundary lint and migration full-apply have passed; integration, Web/Admin tests and unit/coverage were still running.
- PR #390 is open against develop: [feat(admin): localize product moderation actions](https://github.com/nabeel2323/scs-platform/pull/390), exact head `52563cea8e1b17af6fbc29b641eb2c3487711519`. Exact-head CI run #52557378254 is still in progress; lint/typecheck and Flutter jobs were running.
- PR #390 localizes product moderation labels, rejection prompts, archive confirmation and action-surface RTL/LTR metadata. Existing RBAC, status gates, endpoints, optimistic timestamp handling and required rejection reasons are preserved.
- Arabic-first decisions remain binding: default `ar`, supported locales `ar|en`, all applications, bilingual product content, RTL for Arabic and LTR for English; preserve saved preferences and canonical merchant content.
- **Exact next action:** finish PR #390 exact-head CI; fix any failures; merge to develop only when all required checks are green. Then continue localizing shared Admin entity actions (offer governance, dispute resolution, user status/membership, category/brand editors) and Admin product create/edit forms. Update this checkpoint again with verified merge and CI SHAs.
- Staging remains untouched. Do not deploy/restart services, run write workflows, change RLS/grants/policies, activate workers, or perform OTP/provider calls without the separate authorization described in the security audit.
- Read `STAGING-SECURITY-AUDIT-2026-12-29.md` before security or staging work. The user-provided audit note confirms the 111/111 RLS-disabled snapshot, 32 public functions with none SECURITY DEFINER, no BYPASSRLS for anon/authenticated, and 55 FK constraints lacking covering indexes; these are observations, not authorization to change privileges or schema.

---

# Current continuation checkpoint# Current continuation checkpoint — 29 December 2026 (Arabic-first rollout; Admin localization continuing)

**This checkpoint supersedes older status sections below. Preserve historical entries for chronology; use this section for current branch, CI, localization and operational decisions.**

## Git and promotion
- Repository: `nabeel2323/scs-platform`.
- `main`: `5caa10a0ddb1b49d7690fbdff9371585e5a5b5b2` (develop promotion PR #383). The main-push workflow run #52511709269 completed successfully, including Build, Container Build & Smoke Test, Integration Tests, Unit Tests + Coverage Gates, Web & Admin App Tests, Migration Full Apply, Mobile, Boundary Lint, Lint & Typecheck and Contract Spec & Codegen. k6 was skipped.
- `develop`: `206df80224fefb06b94749970f3394bbf8eb5f84` after PR #385 merged. Develop is now ahead of main; promote again only after the current Admin user-management work is validated and merged.
- PR #383 promoted the then-current develop tree to main. Its exact-head CI run #52507421781 passed all required jobs; Trigger Staging Release and k6 were skipped.
- PR #384 merged the Arabic-first locale resolver into develop and was included in PR #383's main promotion.
- PR #385 merged Admin Dashboard Arabic/English localization into develop at `206df80224fefb06b94749970f3394bbf8eb5f84`. Exact-head CI run #52512116647 passed all required jobs, including application tests, API integration, coverage, migrations, build and container smoke test. k6 and Trigger Staging Release were skipped.
- PR #386 is open against develop: Admin Users screen and Create User form localization, with Arabic as the default locale for newly created accounts. Latest exact-head CI run #52515530481 is in progress; lint/typecheck, Flutter, boundary lint, migration full-apply and Web/Admin tests have passed, while API integration and coverage jobs are still running at checkpoint time.
- Do not interpret source promotion as authorization to launch production. Keep the manual-only staging release gate intact.

## Localization decisions and implemented coverage
- Binding decisions remain: default locale Arabic; supported locales exactly `ar|en`; scope Buyer Web, Merchant Portal, Admin Web and Flutter Mobile; product content bilingual; Arabic RTL and English LTR; preserve existing saved locale preferences and never overwrite canonical merchant-entered content.
- Locale precedence is explicit URL locale → saved account/guest preference → Arabic default. Browser `Accept-Language` does not override the agreed Arabic default for a new visitor.
- Web/Admin locale-prefixed routes are `/ar` and `/en`. Signed-in locale changes persist through the existing preference API; guest changes remain cookie-based.
- PRs #360–#370 established localization architecture, shared `@scs/i18n`, Web/Admin locale routing, API locale contract, Flutter foundation, signed-in preference persistence, manual-only staging release gate and initial Buyer/Admin navigation/home coverage.
- PR #378 localized Merchant Dashboard; PR #380 localized Merchant Offers and sales analytics; PR #382 localized Merchant Product Studio.
- PR #384 enforced Arabic as the default for new visitors while preserving explicit URL and saved preferences.
- PR #385 localized the Admin landing dashboard: headings, KPI labels, organization updates, catalog operations, quick links, empty/loading/retry states, RTL alignment and locale-aware dates/numbers.
- PR #386 localizes the Admin Users page heading and Create User form in Arabic/English, applies RTL/LTR, defaults the new account's locale to Arabic, and restricts the form's account-locale choices to `ar|en`. The generic Users management table and other generic management screens are not yet fully localized.
- Remaining localization includes generic Admin management tables/detail dialogs and other Admin workflows; broader Merchant Portal screens; Buyer browsing, cart, checkout and order workflows; bilingual catalog/search rendering; localized notifications; broad Flutter screen coverage; and RTL/accessibility remediation.
- Next implementation priority after PR #386: localize the shared Admin management experience so the many entity screens inherit translated titles, filters, columns, actions, empty/loading/error states and pagination. Continue then through remaining Buyer/Merchant/Flutter workflows.
- New user creation must default to Arabic unless the operator explicitly selects English. Do not reintroduce unsupported locale options.

## Acceptance and release gates
- Local-agent browser report remains 39 PASS, 16 FAIL, 1 PARTIAL and 9 BLOCKED out of 65. This is not production acceptance.
- Buyer registration/login, cart, checkout, order lifecycle and OTP-dependent workflows remain blocked pending an approved test OTP mechanism.
- Staff role matrix and second-organization tenant isolation remain unproven pending operator-provisioned accounts.
- Admin approval -> merchant publish -> buyer-visible priced offer chain still needs authenticated browser evidence.
- Attribute Builder tab still needs reproducible browser testing; do not make speculative source changes.
- QA/staging records remain; no cleanup has been performed. No cleanup or business-data writes without a reviewed plan.
- Historical OTP plaintext-log attribution remains unresolved. Do not send OTPs or invoke OTP providers to reproduce it.

## Security and infrastructure notes (read-only)
- RLS review remains explicitly deferred. Do not change RLS policies, grants, roles, or database privileges.
- Latest direct Supabase catalog snapshot recorded 119 public table/partition relations (118 ordinary tables and one partitioned table), with RLS disabled on all 119. No RLS remediation has been applied.
- An additional user-provided audit note records a 111/111-table snapshot, 32 public functions with none marked SECURITY DEFINER, no BYPASSRLS for anon/authenticated (service_role has it), and 55 foreign-key constraints without covering indexes. The 111 count does not match the later 119-relation inventory; preserve both as separate snapshots until scope/time is reconciled. The FK-index finding is a performance follow-up, not authorization to alter schema.
- The uploaded audit note also flags excessive privileges in sampled grants despite no sampled table DML grants to anon/authenticated; a full grant audit remains separate work. No grants have been changed.
- Render inspection found one API web service and no separate worker service. In-process scheduled workers depend on explicit opt-in gates; do not infer every worker's state from topology alone.
- Render start command is `pnpm --filter @scs/api start:prod`; migrations/RBAC seed execute in the controlled release workflow, not API startup.
- Migration 0086 was applied to staging during unintended release run `#52284610195`. Do not reapply or run further staging migrations without a separately reviewed controlled release plan.
- PR #366 manual-only staging release gate remains in force. Do not dispatch staging release.

## Operational restrictions
- No staging release, migration/seed/backfill, business-data write, QA cleanup, OTP/provider/payment/shipping/notification call, worker activation, production launch, database rollback/grant restoration, or RLS/grant/policy change without separate reviewed authorization.
- Keep implementation in focused PRs, merge feature work into develop after exact-head CI, then promote develop to main when the user requests/authorizes it. User is testing from main.
- Next: finish PR #380 CI and merge to develop; continue Product Studio localization; verify main push CI run `52384999630` terminal result; keep staging/production untouched.

---

# Current continuation checkpoint — 28 December 2026 (PR #375 merged)

**This checkpoint supersedes earlier status sections below. Historical records are retained for chronology.**

## Git and CI
- Repository: `nabeel2323/scs-platform`.
- `develop`: `babaac1b256cb2f0511e439c9fda0c23db52ce23`, merge commit for PR #375.
- `main`: `f14a6916c4ff29230838271f294a9012e3010f8f`; unchanged. Do not promote until Arabic/English localization and authenticated browser/mobile acceptance are complete.
- PR #374 (project-memory synchronization) and PR #376 (merchant taxonomy refresh on browser-tab focus) are merged.
- PR #375 (Product Studio governance status/timestamp reconciliation, Redis product-detail cache invalidation after governance transitions, and major-unit offer-price entry with validation) merged at `babaac1b256cb2f0511e439c9fda0c23db52ce23`.
- PR #375 exact-head CI run `52369596586` passed all required jobs: Build, Container Build & Smoke Test, Contract Spec & Codegen, Unit Tests + Coverage Gates, Web & Admin App Tests, Integration Tests, Boundary Lint, Migration Full Apply, Mobile and Lint & Typecheck. Trigger Staging Release and k6 Smoke Test were skipped.
- Post-merge develop push CI for `babaac1b` was not yet visible in Actions at last check. Verify terminal result and confirm release is skipped before calling integrated develop CI green.
- No open PRs were present at last check. Keep feature branches merging to develop; do not update main.

## Acceptance remediation
- PRs #371–#373 are merged: audit outcome/duplicate suppression and vocabulary, live search category counts, Merchant Offers recovery, Product Studio offer validation, Admin product-type readiness/category labels, signed-in Admin self-lockout affordances, and proper product-page 404 handling.
- PR #375 applies authoritative governance mutation responses to Product Studio state and optimistic-lock timestamp; invalidates public and studio Redis product-detail cache keys after committed transitions; aligns offer price input to major currency units and converts to the existing two-decimal minor-unit API contract.
- PR #376 refreshes published product types on browser-tab focus and protects against stale overlapping responses.
- Attribute Builder tab browser report still needs reproduction; current source uses a native button with click handling. Do not make speculative changes.
- Local-agent acceptance report remains 39 PASS, 16 FAIL, 1 PARTIAL, 9 BLOCKED out of 65; this is not production acceptance.

## Read-only staging/security investigation
- Render workspace inspection found one API web service and no separately provisioned Render background-worker service. Scheduled workers are registered inside the API process and depend on explicit opt-in gates.
- Recent Render logs contained disabled-startup messages for AutoCompleteWorker, ShippingCarrierWorker, CarrierTrackingPoller, CarrierReconciliationService and P13 return-expiration worker. Other cleanup/payment worker messages were also observed; do not infer every worker is disabled solely from service topology.
- Render service revision inspected: `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`. Identity, OTP delivery, Twilio, WhatsApp and API main logging files compared byte-identically with current develop at review time.
- Sampled recent Render logs returned eight successful email OTP delivery entries and no matches for the two searched failure/exception patterns. Reviewed entries showed masked recipient information and challenge identifiers, not OTP values. This does not identify or conclusively disprove the historical plaintext-OTP observation; exact event/revision correlation remains open. Do not send OTPs or invoke providers.
- Render start command is `pnpm --filter @scs/api start:prod`; package script resolves to `node dist/main`. Migrations and RBAC seeding run in the controlled release workflow, not this API startup command.
- Fresh read-only Supabase catalog query returned 119 public table/partition relations: 118 ordinary tables and one partitioned table; RLS enabled on 0, disabled on 119. Older counts (111 and 114) are stale snapshots. RLS review remains explicitly deferred; no policy/grant changes are authorized.

## Remaining acceptance gates
- Buyer registration/login, cart, checkout, order lifecycle and OTP-dependent flows remain blocked pending an approved test OTP mechanism.
- Staff role matrix and second-organization tenant isolation remain unproven pending operator-provisioned accounts.
- Admin approval -> merchant publish -> buyer-visible priced offer chain still needs authenticated browser evidence.
- Attribute Builder tab needs reproducible browser testing; responsive/mobile evidence needs a functioning local-agent browser surface.
- Staging QA/test records remain; no cleanup has been performed.
- Historical OTP incident attribution remains open.

## Localization and operational restrictions
- Binding decisions: Arabic default; supported locales exactly `ar|en`; Buyer Web, Merchant Portal, Admin Web and Flutter Mobile; bilingual product content; Arabic RTL and English LTR; preserve existing saved locales.
- PRs #360–#370 remain integrated as previously recorded. Broad screen translations, full RTL/accessibility remediation, bilingual catalog/search completion, localized notifications and broad Flutter screen translation remain outstanding.
- Migration 0086 was applied to staging during unintended release run #52284610195. Do not reapply it or run further staging migrations without a separately reviewed controlled release plan.
- No staging release, migration/seed/backfill, business-data write, cleanup, OTP/provider/payment/shipping/notification call, worker activation, production launch, database rollback/grant restoration, or RLS/grant/policy change without separate reviewed authorization.
- PR #366 manual-only staging release gate remains in force. Do not dispatch staging release.
- Next: verify post-merge develop push CI; continue remaining localization and acceptance work in focused PRs; obtain operator-provisioned test accounts/approved OTP route; keep main unchanged.

---

# Current continuation checkpoint — 28 December 2026 (acceptance remediation merged)

**This is the current checkpoint. Older dated sections below are retained as history and must not be interpreted as current branch/PR state.**

## Git and CI
- Repository: `nabeel2323/scs-platform`.
- `main`: `f14a6916c4ff29230838271f294a9012e3010f8f`; unchanged. Keep it unchanged until Arabic/English localization and authenticated browser/mobile acceptance are complete.
- `develop`: `ac6d6b65a540651bea553aeac436af4069b99c7a`.
- PR #371 (audit outcome/duplicate suppression, live search category counts, Merchant Offers recovery, Product Studio offer-price validation) merged at `ac438fd4a80dd688b9e5a725c4fbd5f409fab4d5`. Exact-head CI run `52346559015` passed; consolidated develop push run `52351817895` passed all required jobs. Trigger Staging Release was skipped.
- PR #372 (Admin product-type readiness refresh and human-readable category name) merged at `102c26a29bcd13eaa42f663951ef1348466b1b01`. Exact-head CI run `52352402188` passed all required jobs; staging release was skipped.
- PR #373 (prevent current Admin user suspend/deactivate actions; make upstream product API 404 become a framework 404 while preserving transient-error recovery) merged at `ac6d6b65a540651bea553aeac436af4069b99c7a`. Exact-head CI run `52352823965` passed all required jobs; staging release was skipped.
- Consolidated develop push CI after PR #372: run `52356319977` was in progress at checkpoint creation. Push CI after PR #373: run `52356380601` was pending. Verify the latest run to terminal success and confirm Trigger Staging Release is skipped before calling integrated develop green.
- Do not manually dispatch staging release. PR #366 manual-only gate remains in force.

## Acceptance report and implemented findings
- Local-agent report for main `f14a6916` recorded 39 PASS, 16 FAIL, 1 PARTIAL and 9 BLOCKED across 65 checks. Its browser viewport limitations and evidence caveats remain relevant; do not treat unexecuted or blocked flows as passed.
- PR #371 fixed the audit outcome/duplicate issue, action vocabulary/resource normalization, buyer category facet counts, Merchant Offers row recovery after rejected mutation, and Product Studio offer-price validation/no silent skip.
- PR #372 refreshes server-owned publish readiness after draft attribute/variant configuration save and resolves category IDs to names through a best-effort Admin category lookup.
- PR #373 hides Suspend/Deactivate affordances on the signed-in administrator's own row and returns framework 404 for a product API 404; transient upstream errors remain on the client recovery path.
- Still needs browser reproduction/recheck: Attribute Builder tab reported inert by the agent (source uses a button with click handling; no confirmed root cause yet); merchant Product Studio status chip stale after submit; price-unit label mismatch between Studio minor units and Offers major units (do not claim a proven 100x stored-value defect without tracing the actual API values); taxonomy publish latency report was not reproducible and may be staging cold-start.
- Unknown product 404 and self-lockout source fixes have unit/regression coverage, but authenticated browser acceptance still needs to re-verify actual deployed behavior after an approved staging release. No staging release is authorized now.

## Remaining acceptance gates / blocked workflows
- Buyer registration/login, cart, checkout, order lifecycle and OTP-dependent flows remain blocked because no approved test OTP route exists.
- Staff role matrix and second-organization tenant isolation remain unproven because suitable pre-provisioned accounts are unavailable. The single cross-store probe was denied as expected but does not prove the full A/B matrix.
- Admin approve → merchant publish → buyer-visible priced offer chain remains unverified because the browser harness permission layer blocked the approval action; do not bypass it with direct API writes.
- Browser viewport/screenshot limitations mean mobile/responsive and some click/keyboard findings require a functioning local-agent browser surface.
- Staging records created by the acceptance run and pre-existing QA records remain. No cleanup has been performed; do not delete or modify them without a reviewed cleanup plan.
- The OTP plaintext-log observation is not yet correlated to an exact Render log entry/revision. Do not send OTPs or call providers to reproduce it.
- RLS review remains explicitly deferred. Do not change RLS policies, grants, roles or security posture as part of these fixes.

## Localization decisions remain binding
- Arabic default; supported locales exactly `ar|en`; scope Buyer Web, Merchant Portal, Admin Web and Flutter Mobile; bilingual product content; Arabic RTL and English LTR.
- New visitors/new registrations default to Arabic absent an explicit saved preference. Preserve existing saved locales; no mass update.
- Shared foundation, routing, API locale contract, Flutter foundation, authenticated locale persistence, manual-only staging release gate, Buyer home/navigation and Admin navigation PRs are integrated (PRs #360–#370 as previously recorded).
- Migration 0086 was applied to staging during unintended release run #52284610195. Do not reapply or run further staging migrations without a separately reviewed controlled release plan.
- Broad screen/catalog/notification translation, full RTL/accessibility remediation, Arabic search and bilingual catalog workflows, and mobile screen translation remain incomplete.

## Operational restrictions and next sequence
- No staging release, migration/seed/backfill, business-data write, cleanup, provider/OTP/payment/shipping/notification call, worker activation, production launch, database rollback/grant restoration, or RLS/grant/policy change without separate reviewed authorization.
- First verify consolidated develop CI run #52356380601 to terminal status and release-job skip.
- Then reproduce/fix remaining UI acceptance issues, beginning with Product Studio status freshness, pricing-unit labels/data contract and Attribute Builder browser behavior. Keep source changes in focused feature PRs with exact-head CI.
- Investigate OTP logging read-only by correlating timestamp, Render service, deployment revision and redacted log event; never expose codes or trigger sends.
- Arrange operator-provisioned buyer/staff/second-tenant accounts or an approved test OTP mechanism before rerunning blocked authenticated workflows.
- Keep project memory current after each merge. Feature branches merge to develop; main remains unchanged until all localization and acceptance gates are complete.

---

# Current continuation checkpoint — 28 December 2026 (post-merge and staging incident)

**This checkpoint supersedes the older dated status immediately below.** Older entries are retained as historical records; do not treat their branch heads or open-PR states as current.

- Repository: `nabeel2323/scs-platform`.
- `main`: `f14a6916c4ff29230838271f294a9012e3010f8f`; unchanged and remains the user's testing branch.
- `develop`: `a3c5cfc9bdb60f22c5279166dbad3844306ef620`.
- PR #366 manual-only staging release gate merged at `940c99eb12726ef9eb09351e44825b328a58147a`; exact-head CI #52297916955 passed 10/10 required jobs; staging release job skipped.
- PR #365 authenticated locale-switcher profile persistence merged at `a3c5cfc9bdb60f22c5279166dbad3844306ef620`; exact-head CI #52285251519 passed 10/10 required jobs.
- Develop push CI #52300760670 on the final develop head was pending at the time of this checkpoint. Verify terminal CI and explicitly confirm its staging-release job is skipped; do not manually dispatch release.
- **Staging incident:** two unintended releases ran (#52277303855 and #52284610195). Run #52284610195 applied migration 0086, ran RBAC seed, deployed Render and retired prior runtime roles with grant/default-privilege revocations. See `docs/operations/STAGING-RELEASE-INCIDENT-2026-12-28.md`. No rollback or grant restoration has been attempted.
- User-supplied staging audit also reports RLS disabled on 111/111 tables, OTP codes in plaintext logs, worker topology requiring investigation, and 55 foreign keys without covering indexes. RLS/grant review remains deferred; do not change policies or privileges.
- Localization remains incomplete: Buyer/Merchant/Admin screen translations, complete RTL/accessibility remediation, bilingual catalog/search, notification templates and Flutter screen translations remain.
- Browser acceptance remains NOT ACCEPTED pending local-agent authenticated buyer, merchant, admin and authorization/role workflows with evidence.
- No staging release, migration, seed, backfill, business-data write, provider call, worker activation, production launch, RLS/grant change or rollback without a separately reviewed authorization.
- Do not promote to `main` until localization and browser/mobile acceptance are complete.

---

# Current SCS Platform checkpoint — 28 December 2026

- **Repository:** `nabeel2323/scs-platform`.
- **Main:** `f14a6916c4ff29230838271f294a9012e3010f8f` (PR #359 promotion). Main remains the user's testing branch.
- **Develop:** `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`, integrating PRs #362, #363 and #364 after the shared foundation PR #361.
- **Localization direction:** Arabic default; English supported; Buyer Web, Merchant Portal, Admin Web and Flutter Mobile; bilingual product content; Arabic RTL / English LTR. Preserve existing account preferences.
- **PR #360** architecture documentation merged to develop.
- **PR #361** shared `@scs/i18n` foundation merged to develop; exact-head CI run `52274423601` passed all 10 executed jobs.
- **PR #362** web/admin locale routing shell merged to develop at `385bdc4a15648194a1ee8ac2f91bf78a2372e3d0`; exact PR head `5c45ceed8f0509df16d6508f60c739bf440b93f5`; CI run `52279281561` passed all 10 mandatory jobs. Locale-prefixed URLs, guest cookie negotiation, SSR `lang`/`dir`, route-preserving switchers and permission-path normalization are integrated.
- **PR #363** API locale defaults/validation merged to develop at `685115c25459cec37d543c1c8a43c81893f13471`; exact PR head `b8decd6228f6d14ea5be97b35e3ad71188b344d9`; CI run `52279160945` passed all 10 mandatory jobs. Both new-account flows default to Arabic, profile locale is restricted to `ar|en`, and migration `0086_users_locale_default_arabic.sql` changes only the database default for future inserts. It has **not** been applied to staging or production.
- **PR #364** Flutter localization foundation merged to develop at `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`; exact PR head `19900b8e6eb17b69092899533904d4e73c402bc9`; CI run `52279407898` passed all 10 mandatory jobs. It wires ARB catalogs, app delegates, Arabic RTL and persisted locale state; translating every mobile screen remains outstanding.
- **PR #365** authenticated locale-switcher persistence is open/draft on `feat/persist-locale-switcher-preference-20261228`, current head `4db732cef68f1f75c059814ae393a5e8165ff9c5`. It syncs Buyer/Merchant and Admin shell locale changes to `PATCH /v1/me` for authenticated users, keeps guests cookie-only and fails closed if profile save fails. Exact-head CI is pending.
- **Integrated develop CI:** push run `52284610195` on `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6` was pending at this checkpoint. Intermediate push runs for the earlier PR merge commits were cancelled by the latest push. Do not treat the PR-level green runs as a substitute for recording the consolidated develop push result.
- **Staging:** Render `scs-api-staging` last verified LIVE on develop commit `7bb14d7b719f547b902ac24f2736181a96e5a842`, readiness HTTP 200, all four scheduled worker gates disabled. No localization deployment has occurred; Render auto-deploy remains disabled.
- **Acceptance:** authenticated browser acceptance remains NOT ACCEPTED pending local-agent buyer, merchant, admin and authorization/permission workflows with evidence.
- **Do not** promote localization to `main` until all Arabic/English UI, catalog/search, notifications, RTL/accessibility and acceptance work is complete. Do not run migrations, seeds, backfills, staging business-data writes, provider calls, worker activation or production API/database launch. Existing user locales remain unchanged. RLS/grant review remains deferred.
- Canonical continuation documents are `project-memory/HANDOFF.md`, `CURRENT-STATE.md`, `IMPLEMENTATION-ROADMAP.md` and `LOCALIZATION-DECISIONS.md`.

---

> > **Historical checkpoint (2026-12-08):** CATA-013 Admin product-media parity is merged to develop and main, mandatory CI is green, Render staging API is LIVE on develop merge SHA `0fb87d507ef489e2151e3784289c892203cf21d6` with `/v1/readyz` HTTP 200, and Vercel Web/Admin production deployments are READY on main SHA `17f7ad529fa2e5d0562ef4dfcf974e0d0b26bcd7` with both home routes returning HTTP 200. Main run #47970794660 passed all 10 mandatory jobs; PR #228 exact-head run #2308 passed all 10 mandatory jobs. No production database/API changes or live media-object operations were performed. Develop and main retain independent branch histories; do not force-push or rewrite either branch. Next source remediation is CATA-014 on `fix/admin-product-editor-hydration-fail-closed-20261208`: Admin ProductForm currently swallows variant/typed-attribute/schema hydration failures and permits saves against a partial snapshot. Require all edit dependencies to load before enabling Save; only a genuine legacy schema 404 is non-fatal.
>
> See the dated continuation entries below for implementation and CI evidence.
>
> ---
>

## Latest continuation — 1 December 2026 (integration-first objective)

- User's current priority is explicit: integrate the open PR work into `develop` first, then promote `develop` to `main`; continue the G-002/source audit only after the integration task. Do not spend the next work cycle on further auditing ahead of this integration sequence.
- Successfully merged into `develop`:
  - PR #193 runtime database target guard, merge commit `a2b18d5f566de6c5f09fd595d31a698fb6bff6fd`. Exact source head `2cac3579a2ffc03617f0b40b8bbd10da62d8a15e` passed CI #1950 (10/10 mandatory jobs); later project-memory-only sync commit did not alter source.
  - PR #192 outbox transaction atomicity, merge commit `804747aac448e177c67e2702d335e93e6eb1da12`. Tested source head `db5719fe3beb0e75c7219cd595e2a03e5876b6cf` passed CI #1915 (10/10 mandatory jobs); later changes were documentation-only.
  - PR #195 manual UAT database identity/safety checks, merge commit `17a8a2d39fa18dd1163496f6303729d39483f1ce`. Exact code head `90d9261de0a772050d092b47e44516f91f68e5be` passed CI #1949 (10/10 mandatory jobs); later changes were project-memory-only.
  - PR #194 currency minor-unit source audit documentation, merge commit `074cb68a51ad4f2086f272cd2708d57e5df89004`. Documentation-only; its currency audit and unique memory findings were reconciled with current develop before merge.
- PR #190 reference-data selectors is now marked READY FOR REVIEW. To remove the previously identified money-scale incompatibility, its current head `c68f0802bcdf1779f0a9747be49395a4bf48b03c` preserves ISO country/currency selectors and metadata but restores the existing fixed-two-decimal persisted amount contract across web/mobile shared formatters and offer-entry paths. Current exact-head CI run #1957 (`46614734924`) is IN PROGRESS; Lint & Typecheck, Mobile, Boundary Lint, Migration Full Apply, and Web/Admin Tests have succeeded; API Unit/Coverage and Integration Tests are still running. Do not merge until all mandatory gates and build/container checks are confirmed successful.
- PR #138 remains OPEN / DRAFT / UNMERGED and is the sole remaining open PR besides #190. Do not merge it wholesale: current PR head `1eab3800d59c07f3c99605ea7c80601d4ffb4129`, 1,944 changed files, 108,249 additions, 414,514 deletions, including 1,277 `.m73b6-scratch/` paths and `test-token.txt`. GitHub reports mergeability false. The preservation ref `preservation/pr138-remediation-2026-11-25` points to the same current head. Its own description explicitly says not to merge wholesale and requires file-by-file extraction of genuinely unique behavior. Preserve this branch; do not close, merge or force-push it without a separate salvage decision.
- Before PR #190 merge, `develop` was 648 commits ahead of `main` and 0 behind. Re-check after PR #190 integration. Do not promote develop to main until PR #190 has exact-head green CI and PR #138's disposition is resolved. Use a develop-to-main PR and run the complete mandatory CI on the consolidated head before merging.
- No database was queried or changed; no migration/seed/reset, RLS/grant change, provider call, worker activation, staging release, production deployment, restart or release was performed during this integration sequence.

---

## Latest continuation — 1 December 2026 (PR #193 exact-head CI passed)

- Correction to the previous checkpoint: PR #193 code head `2cac3579a2ffc03617f0b40b8bbd10da62d8a15e` **did pass exact-head GitHub Actions run #1950** (`46465491724`). All 10 mandatory jobs succeeded: Lint & Typecheck, Mobile, Web & Admin Tests, Unit Tests + Coverage Gates, Migration Full Apply, Boundary Lint (E6), Integration Tests, Contract Spec & Codegen, Build, and Container Build & Smoke Test. k6 and staging release were skipped. This run covers the PostgreSQL URL `host` query-override rejection and regression test.
- The subsequent PR #193 memory-only commit `bf77b0a5b0489e0874f7dcf228064c1844ca8040` changes no source. PR #193 remains OPEN / DRAFT / UNMERGED. Its GitHub mergeability is currently `dirty` because its project-memory file diverged from current develop; synchronize that documentation file before any merge-readiness assessment. Do not merge automatically.
- PR #193 branch is 20 commits ahead / 17 behind current develop. Its source changes remain the runtime DB target guard and host-query-override rejection; no database was accessed or changed.
- Current develop Actions status is still not exact-head green: run #1912 succeeded on older runtime-code SHA `88b65859f0cb7e278df359a81432b9d0bc817097`; the changes after that run are documentation-only. Do not represent this as exact-head CI.
- No database query, migration, seed, reset, staging/production action, deployment, provider call, worker activation or release was performed.

---

## Latest continuation — 1 December 2026 (outbox review and exact-head CI reconciliation)

- Refreshed GitHub state: `develop` is at `61cc8f74dfb24c3f1fbe06ce8ede1914e7278dbb`. Compared with the prior memory checkpoint `4e22946f724e0208ef7701dadc06bccd746fd950`, the eight commits change only `project-memory/START-HERE.md` (+94 lines); no runtime source changed. Latest visible develop Actions success remains run #1912 (`46361513111`) on `88b65859f0cb7e278df359a81432b9d0bc817097`; do not call current develop exact-head CI green. The Web Vercel preview rate-limit failure is external to GitHub Actions and must not be reported as a code CI failure.
- PR #192 (`fix/outbox-atomicity-audit-followup-20261130`) remains OPEN / DRAFT / UNMERGED, base develop, current head `f691ff79642ec07efa7054c776638a26749cdcb7`, GitHub mergeable=true. Its tested code head `db5719fe3beb0e75c7219cd595e2a03e5876b6cf` passed exact-head run #1915 (`46373516343`): all 10 mandatory jobs succeeded; k6 and staging release were skipped. Two later commits changed only the two outbox documentation files. Source review confirms the catalog product publication writes are inside the user actor-context transaction; inventory adjustment/transfer explicitly pass the transaction client; merchant verification submission, pricing changes/tiers and review creation use explicit transactions with outbox insertion; carrier webhook pending-state + retry insertion execute inside the credential actor-context transaction. The new catalog test checks same actor-scope identity; stock lifecycle tests check transaction client forwarding. No concrete defect was confirmed in this bounded PR review. PR branch is 6 commits ahead and 16 behind current develop; the 16 develop-only changes since its merge base are only the currency audit document and project memory, with no source overlap. Do not merge automatically.
- Outbox operating boundary remains: `OutboxDispatcher` is writer-only; no generic poller/delivery adapter is active; non-carrier events remain PENDING. `ShippingCarrierWorker` remains sole owner of `shipping.carrier.*`. Ownership inventory explicitly remains a bounded source pass, not an exhaustive repository-wide producer/database-history proof.
- PR #195 remains OPEN / DRAFT / UNMERGED, head `52d7d4e0151a4fcfc5d0e9eb995f1ac9d3a6e45f`. Since its exact code head `90d9261de0a772050d092b47e44516f91f68e5be`, which passed all 10 mandatory jobs in run #1949 (`46451381524`), its only change is a project-memory update. Thus its current code remains covered by that exact-head CI result.
- PR #193 remains OPEN / DRAFT / UNMERGED, current head `2cac3579a2ffc03617f0b40b8bbd10da62d8a15e`. Important correction: its previously green code head `73b0561205246c6e0fa9242cdd748d7449922a5c` passed run #1925 (`46380102901`), but the current branch has seven later commits including actual source changes in `runtime-database-target.ts` (+6 lines) and its unit test (+15 lines). The new guard rejects a PostgreSQL URL `host` query override that could otherwise cause node-postgres to connect to a different host than the authority hostname validated by the guard. The latest commit is `fix(security): reject DATABASE_URL host query overrides`. No workflow run is associated with the latest code head; exact-head CI is pending. Do not describe PR #193's current head as CI-green. The branch is 19 commits ahead / 16 behind develop; its source delta includes the existing runtime guard plus the new host-override check. Keep it separate from PR #195.
- PR #190 remains OPEN / DRAFT / UNMERGED because the ISO currency minor-unit scale change is not yet compatible with the existing fixed-100 writers/readers and lacks a legacy-data/scale snapshot plan. PR #138 remains OPEN / DRAFT / UNMERGED and non-mergeable; preserve its unique work and never merge it wholesale. Do not promote develop to main.
- No database was contacted or queried; no migration, seed, reset, RLS/grant change, staging/production action, deployment, provider call, worker activation or release was performed. No Supabase backup was attempted.
- **Next:** continue bounded source-only G-002/security review; obtain exact-head CI for PR #193's host-query-override change before considering review readiness. Keep PRs #192/#193/#195 draft and separate pending human review; avoid redundant CI and never treat stale code-head CI as validation of later source changes.

---

## Latest continuation — 30 November 2026 19:35 (PR #195 exact-head CI green)

- Current `develop` head before this checkpoint: `4e22946f724e0208ef7701dadc06bccd746fd950`. The latest visible develop Actions success remains run #1912 (`46361513111`) on older SHA `88b65859f0cb7e278df359a81432b9d0bc817097`; do not call current develop exact-head CI green.
- PR #195 (`hardening/local-uat-connected-db-identity`) code head `90d9261de0a772050d092b47e44516f91f68e5be` passed exact-head GitHub Actions run #46451381524. All 10 mandatory jobs passed: Mobile, Lint & Typecheck, Unit Tests + Coverage Gates, Boundary Lint (E6), Migration Full Apply, Web & Admin App Tests, Integration Tests, Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 Smoke Test and Trigger Staging Release were skipped as expected; no staging release occurred. This exact run validates the Docker demo-seed identity guard and the additional missing/malformed PostgreSQL server-address fail-closed regression.
- PR #195 latest source change rejects a connected PostgreSQL identity result whose `server_address` is missing or malformed; only explicit `NULL` (Unix socket) or a string address proceeding through loopback/private-pin/public-address checks is accepted. Added tests for missing and malformed server-address results. Commit: `90d9261de0a772050d092b47e44516f91f68e5be`.
- PR #195 remains OPEN / DRAFT / UNMERGED, GitHub mergeable=true (state unstable at last check). Keep draft until human review. Do not merge automatically.
- PR #193 (`fix/runtime-db-local-target-guard-20261130`) remains OPEN / DRAFT / UNMERGED, GitHub mergeable=true (state unstable). Runtime DB guard code commit `73b0561205246c6e0fa9242cdd748d7449922a5c` passed all 10 mandatory jobs in run #1925 (`46380102901`); latest branch update is project-memory-only commit `d76009116bf2f04a644bded9582f9e6f1cb1a4da`. Do not duplicate its implementation or merge automatically. Its develop delta includes the separate currency audit document plus project memory; keep the currency audit change separate unless specifically integrating that work.
- PR #195 has four develop-only commits since its prior base, all project-memory-only. PR #193 has eight develop-only commits since its prior base; the only non-memory develop-only file is `docs/production/SCS-CURRENCY-MINOR-UNIT-COMPATIBILITY-AUDIT-2026-11-30.md`. No source-code overlap was found in the reviewed compare results. Preserve the PR scopes and do not wholesale merge/rebase unrelated currency audit work.
- Current `develop` head CI remains unverified. PR #195 exact-head CI is green; PR #193's latest code commit has its prior exact-code-head CI success. Both PRs remain separate and unmerged.
- Safety boundaries unchanged: no database was contacted or queried; no UAT/demo script, migration, seed, reset, staging/production action, deployment, provider call, worker activation or release was performed. No Supabase backup was attempted (staging uses the free plan). Keep PR #138 unique work, PR #190 currency scale compatibility hold, and PR #192 outbox event ownership boundaries intact; do not promote develop to main.

**Next:** continue source-only audit/review on the next bounded security or integration issue. Keep both PRs draft/unmerged pending human review; don't run unnecessary CI, and never represent old commit CI as current-head validation.

---

## Latest continuation — 30 November 2026 18:00 (PR #195 / #193 validation checkpoint)

- Current `develop` head at this checkpoint: `3b050aba470ca342b03e30b3fcb4ba4759568ddf`. Latest observed develop CI run #1912 (`46361513111`) completed successfully on `88b65859f0cb7e278df359a81432b9d0bc817097`; that run predates the current develop head. No newer develop Actions run is visible in the latest run listing, so do not claim current-head CI is green.
- PR #195 current head: `ab6d025d5f8da700af66de04d53cc2b782474268`, base develop, OPEN / DRAFT / UNMERGED, GitHub mergeable=true (state unstable). Its current 16-file scope includes the 11 direct PostgreSQL M5/M6 scripts, persistent-client database/session identity checks, and Docker-exec `db:demo` identity gate (fixed container, forced PostgreSQL Unix socket, DB/login/effective-role verification before first query/write), plus unit tests, M6 UAT guide and memory. Exact code head `79b6c57e9514aa179bdcf48ee8e400f75576a326` passed all 10 mandatory CI jobs in run #1948 (`46437099728`); this does NOT validate the later `db:demo` change. Current head has no associated GitHub Actions workflow run yet. Its four external check suites (Expo, Codemagic, Render, Vercel) remain queued in the latest API snapshot; Vercel commit statuses separately report free-plan deployment-rate-limit failures. Treat exact-head CI as pending.
- PR #193 current head: `35ae95f8d04ee4193fc60152c46e6dc62baff2dd`, base develop, OPEN / DRAFT / UNMERGED, GitHub mergeable=true (state unstable). It contains the central runtime database pool guard: validate development/test target host, database and role; verify actual connected DB and roles on runtime and bootstrap connections. Exact code head `73b0561205246c6e0fa9242cdd748d7449922a5c` passed all 10 mandatory CI jobs in run #1925 (`46380102901`); latest head includes memory-only updates, but no current-head Actions run is visible. Keep separate from PR #195; no source overlap in their current changed-file lists.
- PR #195's `db:demo` preflight is source-reviewed: it forces `psql -h /var/run/postgresql` inside the fixed local container and checks `current_database()`, `session_user`, `current_user`, and Unix-socket transport before any lookup/write. Unit tests cover expected identity, DB/role mismatches, TCP rejection and malformed output. No UAT/demo script has been executed.
- Review submissions and inline review threads are empty on both PRs. Neither PR has been merged or marked ready. Do not merge automatically. Keep PR #190's currency minor-unit compatibility hold, PR #192 outbox event ownership boundaries, and PR #138 unique unmerged work intact. Do not promote develop to main.
- Safety: no database was contacted or queried; no migration, seed, reset, staging/production action, deployment, provider call, worker activation or release was performed. No Supabase backup was attempted (staging uses the free plan).

**Next:** obtain exact-head CI for PR #195's demo-seed identity gate and for the latest PR #193 head. Current connector has not exposed a GitHub Actions dispatch/rerun path for these new heads; do not substitute external preview statuses or older successful runs. Continue source-only review while preserving the draft/unmerged boundaries.

---

## Latest continuation — 30 November 2026 (PR #193 memory conflict resolved; PR #195 validation pending)

- Project-memory checkpoint synchronized across `develop`, PR #193 and PR #195 so these branches no longer conflict on `project-memory/START-HERE.md`. Develop checkpoint commit: `1216f10cf5e8ed7521766053d7145040d987c65b`; branch-only sync commits are documentation-only and use `[skip ci]`.
- PR #193 latest branch head `87fc86575092af2aa0e98ca2f6c672e5c13d54aa` contains the already-validated runtime DB guard code plus a memory-only sync. Exact code head `73b0561205246c6e0fa9242cdd748d7449922a5c` passed all 10 mandatory CI jobs in run #1925. Its prior mergeability conflict was solely the shared memory file; after syncing, GitHub reports mergeable=true (state unstable). Keep it draft and do not merge automatically.
- PR #195 latest branch head `f186d0aa6dad7012542805eff242dfda07d4ec5f`; latest code commit `49f0cc88a0b159e4ab2f09b4fa2761728d00c6c2` adds the Docker-exec `db:demo` identity gate. Previous code head `79b6c57e9514aa179bdcf48ee8e400f75576a326` passed all 10 mandatory CI jobs in run #1948, but that run does not cover the later `db:demo` changes. No new Actions run has appeared for the latest code despite a PR reopen event; treat the added psql identity gate as awaiting exact-head CI. Vercel preview statuses currently report free-plan deployment-rate-limit failures; these are not GitHub Actions results.
- PR #195 remains OPEN / DRAFT / UNMERGED and is mergeable against develop after memory synchronization. Keep it separate from PR #193. Do not mark the new code CI-green until an exact-head run passes.
- The Docker demo seeder now forces `psql` through the Unix socket at `/var/run/postgresql` in the fixed `scs-postgres` container and verifies database, session role and effective role before any lookup/write. Unit tests cover expected identity, DB/role mismatches, TCP rejection and malformed output. No demo/UAT script was run.
- No database was contacted or queried; no migration, seed, reset, staging/production action, deployment, provider call, worker activation or release occurred. PR #192/#193/#190/#138 remain separate draft review units; do not merge automatically or promote develop to main.

**Next:** obtain exact-head CI validation for PR #195's new `db:demo` guard. If the connector still does not trigger Actions, keep validation explicitly pending rather than treating older CI or Vercel statuses as a substitute. Keep PR #193 separate and review-ready after its existing code CI result.

---

## Latest continuation — 30 November 2026 (Docker demo-seed identity gate added to PR #195)

- PR #195 latest code commit `49f0cc88a0b159e4ab2f09b4fa2761728d00c6c2` extends the local-UAT safety change to the Docker-exec demo seeder `apps/api/src/scripts/demo-data.ts`. In addition to its local Docker context, `SCS_ENVIRONMENT`, `SCS_UAT_CONFIRM=true` and `SCS_DEMO_SEED_CONFIRM=true` gates, it forces `psql` through `/var/run/postgresql` inside the fixed `scs-postgres` container and checks `current_database()`, `session_user`, `current_user`, and Unix-socket transport before the first lookup or write. Unit tests cover matching/mismatched database and roles, TCP rejection and malformed identity output. The M6 UAT guide and PR description were updated.
- The previous exact code head `79b6c57e9514aa179bdcf48ee8e400f75576a326` passed PR CI run #1948 (`46437099728`) with all 10 mandatory jobs green. That run does NOT validate the later `db:demo` changes. The connector has not surfaced a new GitHub Actions run for the latest code commits; do not claim those additions are CI-validated. Current commit statuses show Vercel preview deployment-rate-limit failures, which are external to GitHub Actions.
- PR #195 remains OPEN / DRAFT / UNMERGED. No UAT/demo script was run and no database was contacted or changed.
- PR #193's code change for the central runtime database pool remains separate: it rejects remote development/test `DATABASE_URL` targets and verifies the connected DB/role on both runtime and automatic migration/seed pools. Its exact code head passed all 10 mandatory CI jobs in run #1925; its latest head is memory-only. PR #193's only changed path overlapping the five develop commits since its base is `project-memory/START-HERE.md`; no source file overlap was found. Sync the memory checkpoint to current develop so the PR can be reviewed without a documentation conflict; do not merge automatically.
- Bounded direct DB review: `migrate-pg.ts`, `seed-pg.ts`, and `reset-pg.ts` have their dedicated connected-target checks; `bootstrap-staging.ts` delegates to guarded CLIs; `pg-proxy.ts` validates the local Docker endpoint; `catalog-import-cli.ts` is offline-only; retired `src/scripts/seed.ts` fails closed. `db:demo` is now covered by the pending PR #195 extension. This is not a claim that every dynamic/indirect connection factory in all API source files has been exhaustively audited.
- Outbox boundary remains unchanged: PR #192 contains the bounded atomicity fixes; `OutboxDispatcher` stays writer-only, `ShippingCarrierWorker` remains sole owner of `shipping.carrier.*`, and unsupported non-carrier events remain pending. No generic poller or worker was enabled.
- No database query, staging/production access, migration, seed, reset, deployment, provider call, worker activation or release occurred. PR #192/#193/#190/#138 remain separate draft review units; do not merge automatically or promote develop to main.

**Next:** obtain CI validation for PR #195's new `db:demo` identity gate, keep the PR draft until exact-head checks pass, and preserve the separate runtime guard in PR #193.

---

## Latest continuation — 30 November 2026 (PR #195 green; runtime DB and direct CLI follow-up)

- PR #195, `hardening/local-uat-connected-db-identity`, remains OPEN / DRAFT / UNMERGED against `develop`. Code head `79b6c57e9514aa179bdcf48ee8e400f75576a326` passed exact-head PR CI run #1948 (`46437099728`) with all 10 mandatory jobs green: Mobile, Lint & Typecheck, Web/Admin Tests, Unit/Coverage, Migration Full Apply, Boundary Lint, Integration Tests, Contract Spec & Codegen, Build, and Container Build & Smoke. k6 and staging release were skipped by policy. The later branch commit `b15c80dca35269bd47f4dd103681f10b191f87da` only records project memory with `[skip ci]`; it does not change code. Vercel admin preview succeeded; Vercel web preview was rate-limited by the free-plan deployment quota, not a GitHub Actions failure.
- PR #195's 11 direct PostgreSQL M5/M6 UAT scripts now use one persistent pg.Client and verify actual database, login/effective role and server address before any direct SQL. Private non-loopback server addresses require exact `SCS_UAT_EXPECTED_DB_SERVER_ADDRESS`; public, unpinned and mismatched addresses fail closed. The test suite now isolates the address-pin environment between suites, and the Docker IP export example is valid shell syntax.
- Continued source-only review of the central runtime DB constructor. On the develop snapshot, `DatabaseService` uses `resolveDatabaseUrl` and creates the application Pool plus a development/test bootstrap Pool for automatic migrations/RBAC seed; the URL resolver alone does not reject remote development/test targets. This specific runtime path is already addressed by separate draft PR #193 through `runtime-database-target.ts`: explicit environment match, local host allowlist, exact database path/role, and connected identity checks on both runtime and bootstrap connections. PR #193 code head `73b0561205246c6e0fa9242cdd748d7449922a5c` passed all 10 mandatory CI jobs in run #1925 (`46380102901`); latest branch head `043379f6013bd1f7ba47b7d975d5e8fb9263bbca` is a memory-only `[skip ci]` update. PR #193 is currently reported non-mergeable/dirty and 4 commits behind current develop; resolve/rebase its branch before any merge consideration. Do not duplicate its implementation in another PR.
- Bounded direct DB entrypoint follow-up: `migrate-pg.ts`, `seed-pg.ts`, and `reset-pg.ts` use the shared CLI target/connected identity guards; `bootstrap-staging.ts` only orchestrates the separately guarded CLIs; `pg-proxy.ts` requires the local Docker endpoint guard; `catalog-import-cli.ts` only validates/generates workbooks and does not connect to DB; legacy `src/scripts/seed.ts` is a fail-closed retired stub. `db:demo` is a distinct Docker-exec/psql write path, guarded by local Docker context, development/test environment, `SCS_UAT_CONFIRM=true`, `SCS_DEMO_SEED_CONFIRM=true`, and fixed container/database/role values. It does not yet perform a SQL identity assertion itself; assess whether to add one before treating all indirect DB writers as fully closed. This is a bounded pass, not an exhaustive audit of every source file/dynamic factory.
- Rechecked the outbox boundary via the working ownership inventory and PR #192: atomicity follow-ups cover catalog publication, inventory adjustments/transfers, merchant verification, pricing, reviews and carrier webhook retry persistence. `OutboxDispatcher` remains writer-only; `ShippingCarrierWorker` remains sole owner of `shipping.carrier.*`; unsupported non-carrier events remain pending until an explicitly owned delivery adapter is implemented. No generic poller or worker was enabled.
- No database was contacted or queried; no UAT/demo script, migration, seed, reset, staging/production action, deployment, provider call, worker activation or release was performed. PR #192/#193/#190/#138 remain separate draft review units; do not merge automatically or promote develop to main.

**Next:** assess the `db:demo` psql identity assertion as a bounded safety improvement; reconcile PR #193's base drift/merge conflict; preserve PR #195 as a separately validated draft. Continue batching meaningful source changes and avoid redundant CI.

---

## Latest continuation — 30 November 2026 (currency callsite audit expanded; exact-head CI rechecked)

- Refreshed GitHub state: `develop` is at `24582342c52ee922af7c2bdfa694fc783a05bf49`. The immediately preceding code head `88b65859f0cb7e278df359a81432b9d0bc817097` passed develop CI run #1912 / `46361513111` with all 10 mandatory jobs green: Lint & Typecheck, Mobile, Migration Full Apply, Boundary Lint, Unit/Coverage, Web/Admin Tests, Integration Tests, Build, Contract Spec & Codegen, and Container Build & Smoke. k6 and staging release were skipped by policy. The two commits after that validated code head are documentation-only checkpoint/audit updates marked `[skip ci]`; no code changed after the green run.
- Rechecked exact PR code-head CI: PR #192 code head `db5719fe3beb0e75c7219cd595e2a03e5876b6cf` run #1915 / `46373516343` passed all 10 mandatory jobs; PR #193 code head `73b0561205246c6e0fa9242cdd748d7449922a5c` run #1925 / `46380102901` passed all 10 mandatory jobs. Their latest PR heads are docs follow-ups `f691ff79642ec07efa7054c776638a26749cdcb7` and `043379f6013bd1f7ba47b7d975d5e8fb9263bbca` respectively. Both PRs remain OPEN / DRAFT / UNMERGED and are separate review units; do not merge either automatically.
- Extended `docs/production/SCS-CURRENCY-MINOR-UNIT-COMPATIBILITY-AUDIT-2026-11-30.md` with bounded web/API writer-reader evidence. New confirmed examples: web offer creation and price-list creation still use `*100`; product studio previews `/100`; shipping settings accept halala integers; cart/checkout rely on the shared fixed-`/100` formatter; API cart/order/pricing/payment/return/shipping services propagate integer minor amounts without currency-scale conversion; payment, order, pricing and financial schemas persist currency but no per-record scale; settlement adjustment contains a fixed 1000-minor threshold annotated as $10.00 in cents. The buyer and merchant return detail pages both divide refund amounts by 100 and hard-code SYP, a separate multi-currency UI correctness issue. Audit remains explicitly bounded, not an exhaustive code search or DB audit. No code or data was changed.
- PR #190 remains OPEN / DRAFT / UNMERGED because the ISO 0/2/3 scale change is incompatible with these existing writers/readers and lacks a legacy-data/scale snapshot plan. PR #175 remains closed as superseded. PR #138 remains OPEN / DRAFT / UNMERGED and must never be merged wholesale.
- Develop is 526 commits ahead and 0 behind main per the latest compare. This is not a release authorization. Do not promote develop to main; preserve the release boundary. Current commit combined status also shows Vercel web/admin preview failures caused by the free-plan deployment-rate limit; these are external preview-provider failures, not GitHub Actions CI failures.
- No database query, staging access, migration, seed, reset, grant/ACL/RLS change, deployment, restart, provider call, worker activation or release was performed. No CI was dispatched for the docs-only updates.
- Next: continue the remaining money writer/reader inventory (including admin/mobile, promotions/discounts, tax and DTO/client adapters); separately assess the local UAT connected-session identity hardening candidate; keep PR #192/#193 separate for review; do not unblock PR #190 without an explicit canonical money-unit and historical compatibility decision.
- Additional audit pass completed after the prior checkpoint: active mobile `formatMinor` remains fixed `/100`; mobile offer create/edit uses `*100` and `/100`; mobile cart/checkout/order/refund surfaces use that formatter. Admin commission, settlements, settlement adjustments, payments/refunds and offer KPI/trend views also use fixed `/100`; admin payment/refund views default missing currency to SYP and return details divide by 100. These findings are recorded in the same currency compatibility audit. The active `mobile/` tree was inspected; archived `.m73b6-scratch/` content was excluded. The scan is still bounded and does not claim exhaustive coverage of every DTO, API adapter, promotion/discount/tax path.

---

## Latest checkpoint — 30 November 2026 (PR #190 CI green; money-scale merge hold)

- Branch ancestry: main history is now integrated into develop via merge commit `9d15b4d9f8d45e7d36bedd297219d44e713ec090`; latest comparison is develop 517 commits ahead, 0 behind main. Develop's newer `ci.yml` and dispatch workflow were preserved; this is not a promotion to main.
- PR #190 (`feat/reference-data: add ISO country and currency selectors`) is OPEN / DRAFT / UNMERGED, clean replacement for closed PR #175. Exact PR CI run #1882 (`46311692033`) completed SUCCESS with all 10 mandatory jobs passing; k6 skipped as expected. Its 249-country / 155-currency datasets match exactly between web and mobile. Do not merge: global ISO 0/2/3-decimal formatting and selected writes would reinterpret existing fixed-`/100` values and leave other web/mobile price writers on `*100`. The money-scale compatibility audit is `docs/production/SCS-CURRENCY-MINOR-UNIT-COMPATIBILITY-AUDIT-2026-11-30.md`; PR #190 contains a detailed review comment and remains draft until the platform-wide scale policy and legacy-data plan are resolved.
- PR #175 is CLOSED as superseded, not merged. PR #138 remains OPEN / DRAFT / UNMERGED and must never be merged wholesale.
- Main manual DB audit workflow is guarded with the dedicated read-only URL, exact database/role/approval, CA TLS and immutable reviewed audit source. Both main and develop workflows now invoke `pnpm --filter @scs/api exec tsx scripts/audit-db-access.ts` (the previous `pnpm db:audit-access` command did not exist). No manual workflow was dispatched.
- K6 smoke is gated on `K6_SMOKE_BASE_URL`; script uses `/v1/healthz` and strips trailing slashes. The previous false localhost connection-refused run was superseded. No external/staging endpoint was configured.
- Direct CLI target hardening in develop includes migration/RBAC/catalog, read-only audit/ledger, staging bootstrap, local/test-only reset-pg, local/test bootstrap-token exact target, and exact local admin-bootstrap target. Tests cover local/test target policies. No token/admin user/reset was executed.
- CI: PR #190 #1882 green (10/10 mandatory). Develop #1897 (`46312827092`) has Lint/Typecheck, Mobile, Web/Admin, Migration Full Apply and Boundary Lint green; Unit/Coverage and Integration were still running at last check. Latest develop #1901 (`46313379360`) is queued for the project-memory checkpoint commit and should validate the current tree after #1897. Main #1898 (`46313037020`) has Lint/Typecheck, Mobile, Web/Admin, Migration Full Apply and Boundary Lint green; Unit/Coverage and Integration were still running. Verify the newest run before marking main CI complete.
- No reviewers required. No staging DB query, migration, seed, reset, grant/ACL/RLS change, deployment, restart, provider call, worker activation or release. Staging release remains hard-disabled. Do not promote develop to main yet.

---

## Latest continuation — 30 November 2026 (branch ancestry reconciled; CLI and CI hardening)

- Merged the reviewed `main` history into `develop` twice with no tree-content change, preserving the newer `develop` files and safeguards. Latest merge commit: `9d15b4d9f8d45e7d36bedd297219d44e713ec090`. GitHub compare now reports `develop` 517 commits ahead of `main`, 0 behind; main is an ancestor of develop. This is history reconciliation only, not promotion of develop into main. Do not merge/promote the 517-commit develop tree to main yet.
- Main and develop manual read-only DB audit workflows now use the dedicated `STAGING_READ_ONLY_AUDIT_DATABASE_URL`, exact staging audit database/role/approval, and CA TLS. Main pins the reviewed audit source commit `91165090639405e4d2aca4b0eb0f4906a2464a31`; develop checks out the immutable dispatch commit. Corrected the invocation on both branches to `pnpm --filter @scs/api exec tsx scripts/audit-db-access.ts` (there is no `db:audit-access` package script). Neither workflow was dispatched.
- K6 CI now runs only when `K6_SMOKE_BASE_URL` is configured. The previous main run's smoke failed because the runner had no API at localhost:3000; the script now calls `/v1/healthz` and trims trailing slashes. No external/staging endpoint configured or used.
- G-002 direct CLI target controls now include: migration/RBAC/catalog CLIs; read-only audit and ledger verifier; staging bootstrap scripts; `reset-pg.ts` local/test-only exact DB/role guard; `bootstrap-issue-token.ts` local/test exact-target guard plus staging-specific guard; and `create-admin-user.ts` exact local DB/role guard. Local bootstrap token integration tests use their disposable Testcontainers DB/role. No token/admin user/reset/database action was executed.
- Main workflow correction commits: `bb0d2d6c4a045bfb9298c73c16e39071f0e69b37` (read-only credential/vars) and `c483db6d598cda2c7d2d9471c40c00aa31c3b3ae` (immutable audit source pin); later main/develop commits fix the CLI invocation and k6 gate.
- CI status at this checkpoint:
  - PR #189 exact head CI #1866 passed all 10 mandatory jobs and was merged to develop.
  - Develop run #1881 (`46311572681`) passed all 10 mandatory jobs for the earlier reset-target batch; k6 and staging release were skipped.
  - Develop run #1897 (`46312827092`) has Lint/Typecheck, Mobile, Web/Admin, Migration Full Apply and Boundary Lint passed; Unit/Coverage and Integration were still in progress. It covers the bootstrap-token and local admin target hardening.
  - Latest develop run #1900 (`46313115302`) is queued on merge commit `9d15b4d...`, including the manual audit CLI invocation correction; wait for it before treating the final develop state as green.
  - Main run #1898 (`46313037020`) has Lint/Typecheck and Mobile passed; Unit/Coverage, Integration, Migration Full Apply, Web/Admin and Boundary Lint were in progress. It includes the main workflow and K6 fixes.
  - Draft PR #190 run #1882 (`46311692033`) has all jobs passed except Container Build & Smoke still in progress; k6 was skipped. Regardless of CI, PR #190 remains blocked from merge by the money-scale compatibility finding.
- PR #175 is CLOSED as superseded, not merged. Its 12-file ISO selector feature is preserved in clean draft PR #190 based on develop. Web/mobile reference datasets were cross-checked: 249 unique country codes and 155 unique currency codes with exact label/precision parity.
- PR #190 remains OPEN/DRAFT/UNMERGED. The currency audit `docs/production/SCS-CURRENCY-MINOR-UNIT-COMPATIBILITY-AUDIT-2026-11-30.md` identifies fixed-`/100` legacy storage/write paths, global formatters, missing per-record scale snapshots and incomplete offer/price-list writers (including `apps/web/src/app/merchant/pricing/page.tsx`, mobile offer-detail and price-list editors). Do not merge ISO-specific scaling until the canonical fixed-2 vs ISO scale contract and historical compatibility plan are resolved. No database query was run.
- PR #138 remains OPEN/DRAFT/UNMERGED and protected; never merge wholesale. No reviewers required. Staging remains untouched: no DB query, migration, seed, reset, grant/ACL/RLS change, deployment, restart, provider call, worker activation or release. The staging release trigger remains hard-disabled.
- Next: finish CI #1897/#1900 and main #1898; keep PR #190 draft until the money-scale design is resolved; continue bounded G-002/outbox source audit. Do not promote develop to main yet. User requests autonomous progress without routine per-step confirmation.

---

## Latest continuation — 30 November 2026 (G-002 CLI target closure and currency precision hold)

- Default-branch manual audit workflow corrected: `.github/workflows/db-access-audit.yml` on `main` now uses `STAGING_READ_ONLY_AUDIT_DATABASE_URL`, explicit `SCS_ENVIRONMENT=staging`, exact read-only database/role/approval variables, verified CA TLS, and pins the reviewed audit implementation to immutable commit `91165090639405e4d2aca4b0eb0f4906a2464a31`. Commits: `bb0d2d6c4a045bfb9298c73c16e39071f0e69b37` and `c483db6d598cda2c7d2d9471c40c00aa31c3b3ae`. No manual audit dispatched; no DB connection.
- Legacy direct reset gap fixed: `apps/api/infra/drizzle/reset-pg.ts` is now development/test only, loopback/explicit local-container host only, exact URL DB path, exact role, exact destructive confirmation, and same-session database/session/effective-role validation. Policy extracted to `reset-target-safety.ts` with tests. No reset executed.
- Bootstrap token CLI local/test gap fixed: `bootstrap-issue-token.ts` now reuses the exact local/test `resolveDatabaseCliTarget` and `assertConnectedDatabaseCliTarget` policy before issuing; integration tests configure their disposable Testcontainers DB/role explicitly. Staging retains its separate bootstrap approval/TLS guard; production retains its explicit confirmation and non-privileged identity checks.
- Local UAT admin bootstrap tightened: `create-admin-user.ts` now requires exact local database/role/confirmation and verifies the connected identity using the shared target guard. It remains development/test only. No admin token/user was created.
- K6 CI repair: the main-branch k6 job previously failed because the runner had no API listening at `localhost:3000` (600/600 checks failed with connection refused). It now runs only when repository variable `K6_SMOKE_BASE_URL` is configured; `infra/load/smoke.js` uses the actual versioned `/v1/healthz` endpoint and normalizes trailing slashes. This prevents false failures and keeps the load test opt-in until a real authorized endpoint is configured. No staging URL was supplied.
- Currency selectors: stale PR #175 is CLOSED as superseded (not merged). Clean replacement PR #190 is OPEN/DRAFT and rebased onto current develop. Its 249 country and 155 currency datasets match between web/mobile, but the ISO-specific money scaling is blocked: the platform has historical fixed-`/100` and `*100` write/read paths, and schemas do not snapshot a per-record scale. See `docs/production/SCS-CURRENCY-MINOR-UNIT-COMPATIBILITY-AUDIT-2026-11-30.md`. Do not merge PR #190 until fixed-2 vs ISO scale policy, all monetary write/read paths and legacy rows are reconciled. No database query or historical data audit was performed.
- PR #190 CI run #1882 (`46311692033`) has passed Lint/Typecheck, Mobile, Boundary Lint, Web/Admin Tests, Migration Full Apply and Unit/Coverage; Integration Tests were still in progress at last check. The PR remains draft regardless of CI result because of the money-scale blocker.
- Develop CI run #1881 (`46311572681`) passed Mobile, Lint/Typecheck, Integration Tests, Migration Full Apply, Web/Admin Tests, Unit/Coverage and Boundary Lint; Build, Container Build/Smoke and Contract Spec/Codegen were still in progress at last check. Latest consolidated develop run #1895 (`46312663665`) is pending for head `1f4c04ec089884fcb5b2234daabb763f6518234c`, which includes the complete reset/bootstrap/admin/k6 source batch. Older intermediate runs were superseded/cancelled by the develop concurrency queue; do not count them as final validation.
- Main CI run #1876 was superseded after the k6 failure and workflow correction. Latest main run #1894 (`46312659465`) is queued on `6c2bf5a469705009752cd88aa71849ac450e3230`; verify it before treating the default-branch workflow/K6 repair as validated. Vercel preview checks remain external free-plan rate-limit failures and are not GitHub Actions failures.
- Branches remain diverged; latest compare before the newest workflow commits showed develop 510 commits ahead and main 6 commits ahead. Do not merge develop wholesale into main. Reconcile the small main-only workflow history deliberately and prepare a separate clean release diff only after all release prerequisites.
- PR #138 remains OPEN/DRAFT/UNMERGED and protected; never merge wholesale. No reviewers required. No staging DB query, migration, seed, reset, grant/ACL/RLS change, deployment, restart, provider call, worker activation or release was performed. The staging release trigger remains hard-disabled.
- Next: finish/inspect CI #1895 and #1894; continue the source-level money scale write/read inventory; keep PR #190 draft; continue bounded G-002 direct entrypoint and outbox caller audit. User requests autonomous progress without per-step approval; do not ask for routine intermediate confirmations.

---

## Latest continuation — 30 November 2026 (default-branch audit workflow and direct reset hardening)

- Verified the latest develop commit before this checkpoint was `91165090639405e4d2aca4b0eb0f4906a2464a31`; GitHub Actions push run #1870 (`46302837245`) completed SUCCESS. The PR #189 merge commit's Vercel admin/web checks later changed from pending to SUCCESS. The PR #189 exact-head CI #1866 remained green (10/10 mandatory jobs).
- Reviewed the manual `.github/workflows/db-access-audit.yml` on default branch `main`. It had a concrete credential/policy mismatch: it supplied `STAGING_DATABASE_URL` (migration credential), omitted `SCS_ENVIRONMENT` and the exact read-only audit database/role/approval variables, and therefore could not satisfy the guarded `db:audit-access` CLI. It also checked out mutable `develop`.
- Corrected the main workflow in two commits: `bb0d2d6c4a045bfb9298c73c16e39071f0e69b37` switches to `STAGING_READ_ONLY_AUDIT_DATABASE_URL`, supplies the explicit staging/read-only database, role and approval variables, and validates them before invocation; `c483db6d598cda2c7d2d9471c40c00aa31c3b3ae` pins the reviewed audit implementation to immutable develop commit `91165090639405e4d2aca4b0eb0f4906a2464a31`. The staging environment gate and CA verification remain. No manual audit was dispatched and no DB connection was made. Main CI for the corrected workflow must be checked before calling it validated.
- Expanded the direct PostgreSQL entrypoint review. `check-merchant-rbac.ts` already uses the exact staging read-only audit target helper, verified CA, same-session role/database/TLS checks, READ ONLY transaction and audit actor. `check-staging-users.ts` now returns only aggregate counts by status and organization role (no PII), and uses the same exact target helper/READ ONLY actor context. Earlier notes calling these unguarded or PII-printing are superseded.
- Found a separate destructive legacy direct entrypoint, `apps/api/infra/drizzle/reset-pg.ts`, that still accepted `SCS_ENVIRONMENT=staging` plus a database-only approval and did not verify the exact connected role. It is not the package's `db:reset` command (that uses `reset.ts` and local Docker guard), but it remained manually invokable. Hardened it to development/test only, local PostgreSQL hosts only, exact URL database path, explicit expected role, exact destructive confirmation, and same-session database/session/effective-role verification. Extracted the pre-connect policy to `reset-target-safety.ts` and added unit tests for allowed local/test targets, staging/production denial, remote-host denial, database mismatch, missing role and incorrect confirmation. No reset was executed.
- Latest grouped develop source/test changes: reset-pg hardening commit `858207aefaeebff8f0445a14267a35601b236ec8`; policy helper `4b9ba18c1c53fc75888b586fc195a2038fd909cb`; reset entrypoint refactor `f47ab0afae3e1cfcc99707972fd4bbee33cc0622`; tests `50154d20d2de4cdbbd48e5fac6c9fe15b49653b3`. Consolidated develop CI run #1875 (`46311207595`) was queued behind earlier run #1872 at checkpoint time; inspect the newest run after queue completion. Earlier per-push runs #1873/#1874 were cancelled as expected by concurrency. Do not treat any of them as final validation.
- Branch comparison remains diverged: develop is 495 commits ahead and 4 behind main. The four main-only commits are associated with the default-branch audit workflow entrypoint; do not merge develop wholesale into main. The default-branch workflow was patched in place, preserving the separate release boundary. Do not promote the 495-commit develop tree until the four-commit history and release diff are intentionally reconciled.
- PR #138 remains OPEN/DRAFT/UNMERGED and protected; never merge wholesale. PR #175 remains OPEN/DRAFT/UNMERGED and its feature branch is 157 commits behind develop; inspect its 12-file ISO reference-data change against current develop before deciding whether to cherry-pick, rebase, close as already implemented, or create a clean focused PR. Its existing CI run #1724 passed on its old head, not on current develop.
- Staging remains untouched: no DB connections, SELECT audit, migration, seed, reset, grant/ACL/RLS change, provider call, worker activation, deployment, restart or release. Staging release remains hard-disabled. Do not configure credentials/roles or dispatch the audit without the user's separate explicit approval.
- Next: validate the latest develop and main CI runs; finish the direct PostgreSQL source/indirect-factory inventory; reconcile PR #175's actual behavior with current develop; keep main promotion held until a clean release diff and authorization are established. User requests autonomous progress without per-step approval; avoid redundant CI and no reviewers are required.

---

## Latest continuation — 29 November 2026 (PR #189 merged to develop; main promotion held)

- Refreshed GitHub state: PR #182 was already squash-merged to `develop` at `b6a575033f870259efd52e509449a0a0463bdf75` (2026-11-29 10:00:35Z). Its earlier OPEN/DRAFT checkpoint is superseded.
- PR #189, `fix(db): enforce migration and seed CLI target policies`, was OPEN, non-draft and mergeable against current develop. Exact head `ceb2cbb774ba5056ef063b58d63465d25d86d5b1`; consolidated GitHub Actions run #1866 / `46297475363` passed all 10 mandatory jobs: Lint & Typecheck, Mobile, Boundary Lint, Web/Admin Tests, Unit/Coverage, Migration Full Apply, Integration Tests, Container Build & Smoke, Build, and Contract Spec & Codegen. k6 and Trigger Staging Release were skipped. Vercel web/admin checks on the PR head failed only because the free-plan build rate limit was reached; these are external preview checks, not GitHub Actions failures.
- Merged PR #189 by squash to `develop` at `372343fffa13b91042bf86a4f24a7b4c142e1c8b` (2026-11-29 19:46:33Z). The merge included the purpose-specific migration/RBAC-seed/catalog-seed target guard, exact DATABASE_URL target checks, session/role/TLS and privilege checks, CI disposable DB policy, release pre-validation and migration 0078. CI #1866 validated the exact PR head before merge.
- Release safety verified in the merged CI workflow: `trigger-staging-release` has an explicit `if: false && ...` hold. No staging release, database connection, migration, seed, reset, deployment, provider call or worker activation was executed. Do not configure missing staging credentials/roles or enable the release path without separate explicit authorization.
- Post-merge combined status on `372343f...` currently exposes only Vercel web/admin checks as pending; the GitHub Actions PR run was green. The connector did not surface a push-triggered Actions run for the merge commit yet. Recheck develop CI before treating post-merge validation as complete.
- Current `develop` compared with `main`: diverged, 492 commits ahead and 4 commits behind (compare result reports 492 total commits and 300 changed paths). Do NOT merge develop into main now. First reconcile the four main-only commits against develop, establish a clean/intentional release diff, validate exact develop CI and staging authorization/runtime evidence, then prepare a separate release PR/merge.
- PR #138 remains OPEN / DRAFT / UNMERGED and non-mergeable (1,944 changed files); preserve it and never merge wholesale. Continue extracting only proven missing behavior; do not reimplement features already merged.
- PR #175 remains OPEN / DRAFT / UNMERGED as a separate reference-data change; recheck its base/head and exact CI before considering it.
- Next: recheck post-merge develop Actions, continue the next bounded G-002 evidence item from source without touching staging, and update this checkpoint. Keep CI consolidated; no reviewers are required. No main promotion, database/staging mutation, migration execution, deployment, restart, worker activation or release is authorized by this merge.

---

## Latest continuation — 29 November 2026 (G-002 complete at source level)

- Static FK reconciliation is complete at source level: 186 SQL REFERENCES tokens - 3 comment mentions = 183 SQL DDL clauses; remove the redundant 0061 no-op = 182 effective migration-introduced FK edges; four migration-owned edges omitted from inline Drizzle because of module cycles (0025 product_type_id, 0059 refunds.return_request_id, 0059 refunds.dispute_id, 0042 shipments.shipping_method_id) = 178, matching 178 Drizzle .references() calls across 25 modules.
- Added a comment-only clarification above `shipments.shipping_method_id` in `apps/api/src/modules/orders/shipment.schema.ts` documenting migration 0042 ownership and why the field remains a plain UUID. Commit `ed7a2aef8df94fa334df060a72b04f9aaa976b33`. No runtime/schema/DB behavior changed.
- PR #182 remains OPEN / DRAFT / UNMERGED, mergeable=true, 4 changed files; base develop remains `fc5e077e8043926db65732f3f6f1bcf204a5997e`. No CI run was dispatched for the docs/comment-only work.
- Live catalog parity remains unverified; the old 182-FK catalog snapshot is historical and has not been refreshed. Do not claim live DB equals migration source.
- PR #138 remains OPEN / DRAFT / UNMERGED and preserved; never merge wholesale. Do not reimplement already merged features. No DB operations, migrations, staging changes, provider calls, worker activation, Render mutation, deployment, restart or release.
- Next: move to the next bounded G-002 evidence item, keeping the read-only DB boundary. If a fresh live catalog check is needed, require explicit authorization for a SELECT-only audit. Avoid redundant CI; no reviewers required.

---

## Latest continuation — 29 November 2026 (G-002 FK count reconciled)

- PR #182 remains OPEN / DRAFT / UNMERGED against `develop`; branch `audit/g002-migration-constraint-crosswalk-20261129`.
- Full-tree static inventory at develop baseline `fc5e077e8043926db65732f3f6f1bcf204a5997e`: 77 migrations, 25 schema modules; 186 SQL REFERENCES tokens; 3 comment mentions; 183 SQL DDL clauses; one 0061 redundant no-op; 182 effective migration-introduced FK edges; 178 Drizzle inline references.
- The exact difference is reconciled by four intentionally migration-owned FK edges omitted from inline Drizzle because of module dependency cycles: 0025 products.product_type_id; 0059 refunds.return_request_id; 0059 refunds.dispute_id; and 0042 shipments.shipping_method_id. The 0042 edge was previously misclassified as inline-matched; shipment schema keeps the field plain UUID and shipping schema imports shipments, so a reverse runtime import would create a cycle.
- Static source count is reconciled exactly: 182 effective FK edges - 4 migration-owned omissions = 178 Drizzle .references() declarations. Live catalog parity remains unverified; historical catalog snapshot not refreshed.
- PR #138 remains preserved and must never be merged wholesale. Do not reimplement develop features. No DB operations, migrations, staging changes, CI, deployments, worker activations or releases.
- Next: consider a comment-only source clarification for shippingMethodId to document migration ownership; no reverse import or DDL change. Keep PR #182 draft and avoid unnecessary CI.

---

## Latest continuation — 29 November 2026 (G-002 count correction)

- PR #182 remains OPEN / DRAFT / UNMERGED against `develop`. Its G-002 audit branch has been refreshed with a full-tree static recount.
- Fresh exact-baseline inventory (`fc5e077e8043926db65732f3f6f1bcf204a5997e`): 77 SQL migrations, 25 Drizzle schema modules; 186 SQL REFERENCES tokens, three comment mentions, therefore 183 SQL DDL REFERENCES clauses; 178 Drizzle `.references()` calls; no `foreignKey()` calls. This supersedes the earlier 182/179 count in the audit document.
- Migration 0061's redundant IF NOT EXISTS reference is a textual DDL clause but a no-op after 0059. Excluding it leaves 182 migration-introduced declarations. Three known migration-owned edges are intentionally omitted from inline Drizzle; one additional SQL-only edge remains to identify before reconciliation. Do not infer a defect or change schema from arithmetic.
- Migration 0059 object mapping was corrected: all deferred FKs are now included; exact source lines are in the G-002 audit doc/checkpoint.
- PR #138 remains OPEN / DRAFT / UNMERGED and preserved; never merge wholesale. Do not reimplement features already on develop. No database operations, staging changes, CI runs, deployments, worker activations or releases.
- Next task: compare the exact table/column identity of every SQL FK against all 178 Drizzle declarations, find the one remaining SQL-only edge, and verify alter/drop history. Keep PR #182 draft; no CI until a meaningful code/test batch.

---

## Latest continuation — 29 November 2026 (PR #182 G-002)

- PR #182 is OPEN / DRAFT / UNMERGED against `develop` at `fc5e077e8043926db65732f3f6f1bcf204a5997e`; audit branch `audit/g002-migration-constraint-crosswalk-20261129` head was `7266fa27acb4bde2375585f6a84e2ea42d374220` before this checkpoint update. No CI was dispatched for the documentation-only work.
- The 77-migration / 25-module source inventory and mapping is complete at a bounded source level. The global 179 SQL DDL REFERENCES vs 178 Drizzle .references() count remains unresolved; do not treat arithmetic as a schema defect.
- Corrected the migration 0059 object crosswalk: all deferred FKs are accounted for; `fk_return_items_inventory` and `fk_return_requests_refund` had been omitted from the earlier short table. Exact lines and Drizzle mappings are in `docs/remediation/G-002-MIGRATION-DRIZZLE-CONSTRAINT-RECONCILIATION-2026-11-29.md` and `project-memory/PR182-G002-CHECKPOINT-2026-11-29.md`.
- PR #138 remains preserved and must never be merged wholesale. Do not reimplement work already merged to develop. No database connection/query, migration, seed/reset/bootstrap, staging mutation, grant/default ACL/RLS change, provider call, worker activation, Render mutation, deployment, restart or release.
- Next: finish the exact per-object global FK count ledger, including Drizzle-only declarations and later alter/drop history. Keep PR #182 draft; no CI until a meaningful source/test batch is needed. User prefers autonomous progress and minimal CI runs; no reviewers required.

---

## Latest checkpoint — 28 November 2026, CI #1758 complete

- PR #181 branch: `docs/g002-postgres-entrypoint-audit-20261128`; latest verified head `c305539efe47d2242a5b2b2c210c412a6d943268`; base `develop` remains `5356cd182cb41fc8f2266a0b75eb60056c43675d`. Exact compare: 49 commits ahead, 0 behind, nine changed paths. PR has 49 commits, is OPEN, non-draft, unmerged, and GitHub reports mergeable=true. Last source/test head remains `803ce6fe9f5a13c31e62429297b5b89a52e15a9c`; commits after it are documentation-only.
- Consolidated GitHub Actions CI #1758 / run ID `46175778823` completed SUCCESS on source/test head `803ce6fe9f5a13c31e62429297b5b89a52e15a9c`. All 10 mandatory jobs passed: Mobile, Lint & Typecheck, Unit Tests + Coverage Gates, Web/Admin Tests, Integration Tests, Migration Full Apply on disposable CI PostgreSQL, Boundary Lint, Container Build & Smoke, Contract Spec & Codegen, and Build. k6 Smoke and Trigger Staging Release were skipped. This is CI evidence, not staging-release authorization.
- New read-only staging-user diagnostic guard and tests passed in the unit/coverage, lint/typecheck, and build campaign. It requires explicit staging environment, exact database and matching approval; verifies session/effective role, privilege/ownership flags and TLS; uses an explicit read-only transaction and audit actor; and emits aggregate counts only. No live database or diagnostic execution was performed.
- Follow-up source review sampled `AutoCompleteWorker`, `PaymentProofCleanupWorker` / `cleanupStaleProofUploads`, `ReturnExpirationWorker`, `WorkerLeaseService`, `ShippingCarrierWorker`, and `OutboxDispatcher`: worker DB writes in these paths use worker/system actor context and the expected fencing/tenant boundaries. No new confirmed gap was found in this bounded sample; the full outbox caller graph remains incomplete.
- Vercel admin/web preview checks remain external free-plan build-rate-limit failures. Do not retry previews; they are not GitHub Actions failures.
- PR #181 remains unmerged while the separately recorded staging-release authorization gate remains unresolved. Do not infer release permission from CI.
- PR #138 remains OPEN/DRAFT/UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its preservation branch is identical. Do not touch or wholesale merge it. PR #175 remains separate. `develop` remains `5356cd182cb41fc8f2266a0b75eb60056c43675d`.
- Direct PostgreSQL entrypoint inventory and OutboxDispatcher publisher caller graph remain provisional, not exhaustive. Continue source-level review of non-HTTP worker/schedule/listener/detached callback callers and indirect connection factories. Do not claim exhaustive coverage.
- No DB connection/script execution, staging/shared DB write, migration, seed/reset/bootstrap, grant/default ACL/RLS change, Render mutation, deployment, provider call, credential change, worker activation or release operation was performed.

---

## Latest continuation checkpoint — 28 November 2026, outbox caller-chain coverage

- Extended source review of `OutboxDispatcher.publish` callers across CatalogService/ProductGovernance, InventoryService, MerchantService, StoreMembershipService, ReturnsService/commission reversal/settlement adjustments, ReviewsService and DisputesService. Reviewed controller boundaries provide tenant actor context (method-level or class-level); selected service paths also explicitly establish user actor context. No new confirmed unscoped publisher was found in this sample.
- The buyer refund-request and admin refund-approval payment endpoints remain the only confirmed gap in the reviewed HTTP publisher paths; PR #181 adds the interceptor to both and CI #1753 passed all mandatory jobs on that code/test head.
- OutboxDispatcher remains intentionally non-polling: publish creates PENDING intent; no generic consumer, ack/retry adapter or worker was added. The broad caller inventory remains incomplete until direct service calls, detached callbacks, workers/schedules and all source files are covered.
- Current branch tree compare: PR #181 branch is 23 commits ahead and 0 behind develop, with six changed files. PR #181 is open, non-draft, GitHub mergeable=true / mergeable_state=unstable. Vercel admin/web checks still fail solely due free-plan preview rate limit. CI #1753 succeeded; k6 and staging release were skipped. Keep merge gated by the separate release authorization policy.
- PR #138 remains open/draft/unmerged; its source head and `preservation/pr138-remediation-2026-11-25` remain identical at `81f30f5c30654b233ef373c15fd3f2cb867aba01`. Do not touch or wholesale merge PR #138.
- Direct PostgreSQL inventory now includes targeted extra local UAT/check scripts; remains provisional because full source-blob and indirect factory scan is not complete. `check-staging-users.ts` remains a sensitive read-only diagnostic candidate due to missing exact-target preflight and PII console output; no script was executed.

---

## Latest continuation checkpoint — 28 November 2026, expanded PostgreSQL entrypoint inventory

- Extended the direct PostgreSQL audit by enumerating the current API tree (648 source files) and inspecting additional database/UAT/check scripts. Newly recorded direct constructors include `b1-migration-test.js`, `p311-migration-verify.js`, `check-merchant-rbac.ts`, `check-staging-users.ts`, M5/M6 UAT scripts, and `verify-staging-bootstrap-target.ts`.
- B1/P311 migration harnesses are fixed-localhost disposable DB tools gated to development/test plus explicit UAT confirmation. M5/M6 scripts use the local UAT guard for DB/API/Redis hosts. `verify-staging-bootstrap-target.ts` uses the shared fail-closed staging guard and CA TLS.
- `check-merchant-rbac.ts` and `check-staging-users.ts` require a CA-verified connection but lack explicit environment/database/role preflight and actor context. Both are SELECT-only. The staging-users diagnostic prints phone/email/full name, so record it as a sensitive manual-diagnostic hardening candidate (read-only exact-staging target gate + output minimization) before any shared staging use. No script was executed.
- The inventory is still provisional: API tree enumeration is complete (648 source files), but exhaustive content/blob scan and indirect/dynamic connection factory search remain outstanding. Do not claim completeness.
- PR #181 exact-head CI #1753 passed all mandatory GitHub Actions jobs. Vercel previews remain free-plan rate limited. PR #181 stays open; no merge because project memory retains a separate staging-release authorization gate. PR #138 remains protected and untouched.

---

## Latest continuation checkpoint — 28 November 2026, CI and source-crosswalk reconciliation

- Exact-head CI #1753 / run ID `46163157475` completed SUCCESS on the payment refund actor-context correction; all mandatory jobs passed, including lint/typecheck, mobile, unit/coverage, integration, full migration apply on disposable CI PostgreSQL, boundary lint, web/admin, build, contract/codegen and container smoke. k6 and staging release were skipped by workflow conditions. This is CI validation only, not authorization for a staging release or database mutation.
- PR #181 remains open against `develop`, source/test and audit branch `docs/g002-postgres-entrypoint-audit-20261128`. The buyer refund-request and admin refund-approval endpoints now apply `TenantDatabaseContextInterceptor`; focused metadata regression tests are included. CI #1753 passed this source/test head.
- Vercel admin/web preview statuses remain external free-plan build-rate-limit failures; do not retry preview builds or classify these as failing GitHub Actions tests.
- Reconciled stale G-002 migration crosswalk notes against current `develop`: the staging bootstrap helper already enforces exact DB + staging approval, session/effective role equality, rejects superuser/BYPASSRLS/CREATEROLE/CREATEDB, rejects public table/schema ownership and verifies TLS through `pg_stat_ssl`. The five mutating scripts also require CA material and set bootstrap actor context. No extra helper change is justified.
- Corrected preliminary carrier-worker findings: tracking poller and create/cancel reconciliation paths already resolve authoritative store org and verify order/store equality; per-shipment writes, events, delivery bridge and retry outbox writes use the exact org-bound worker context, with retry rows carrying org/store. Global SKIP LOCKED claims remain separate platform-worker lease operations. Do not duplicate this implementation or cherry-pick stale worker changes.
- Direct PostgreSQL constructor inventory remains provisional: GitHub tree confirms 648 API source files; exhaustive content/blob and indirect factory scan remains unfinished. Keep the report explicit about this limit. Generic OutboxDispatcher publisher caller graph also remains incomplete beyond reviewed controller/service spot checks.
- PR #138 remains OPEN/DRAFT/UNMERGED and untouched; PR #175 remains separate. No reviewers requested. Do not merge PR #181 while the recorded staging-release authorization gate remains unresolved; merging to develop may trigger release workflow. No DB, staging, migration, seed/reset/bootstrap execution, grants/default ACL/RLS, Render mutation, deployment, provider call, credential change, worker activation or release was performed.

---

## Latest continuation checkpoint — 28 November 2026, payment refund actor-context correction

- Continued from the G-002 source audit on PR #181; the branch remains based on current `develop` at `5356cd182cb41fc8f2266a0b75eb60056c43675d`. PR #138 remains OPEN/DRAFT/UNMERGED and untouched; PR #175 remains separate.
- A focused source review found two authenticated payment endpoints missing `TenantDatabaseContextInterceptor`: `POST /payments/:id/refund` and `POST /admin/refunds/:id/approve`. Their service methods write payment events and outbox rows but do not create an actor context themselves. Transaction-client propagation alone is not actor attribution.
- Added the existing tenant actor interceptor to both routes. Existing nested internal paths remain compatible: merchant-rejection refund creation already runs inside `OrdersService.rejectOrder`'s caller actor scope, and return-driven refund creation runs under `ReturnsController`'s class-level interceptor; identical nested actors reuse the active transaction.
- Added a focused controller metadata regression test for both endpoints. The same PR now carries the source/test correction plus the updated G-002 audit evidence; one exact-head mandatory CI campaign should validate the combined change.
- Remaining audit is still bounded: complete the non-HTTP outbox caller graph and exhaustive direct PostgreSQL Client/Pool source inventory. `PaymentsService.expirePayment` has no verified caller in this pass; do not infer a scheduler or activate any worker.
- PR #181's Vercel preview failures were external free-plan rate limits; the earlier documentation-only branch had no GitHub Actions runs. This new source/test head should be judged only by its own exact-head CI. Do not rerun previews or dispatch duplicate CI.
- Safety remains unchanged: no database connection/script execution, DB writes, migrations, seed/reset/bootstrap, grants/default ACL/RLS changes, Render mutation, deployment, provider call, credential change, worker activation or release. PR #138 source and preservation refs remain protected.

---

## Latest continuation checkpoint — 28 November 2026, migration crosswalk reconciliation

- PR #181 remains open against `develop`: https://github.com/nabeel2323/scs-platform/pull/181. Audit document latest source commit before this memory update: `9e15d22cb9a06b1d0063524abcbe7a1500ca2079`.
- Verified the existing `docs/remediation/G-002-MIGRATION-OBJECT-CROSSWALK.md` against current migration files: both its recorded baseline `c37c4d94f728b2806e7efb59d0380adb24472597` and current develop `5356cd182cb41fc8f2266a0b75eb60056c43675d` contain exactly 77 numbered migrations (0001–0077), with no added/removed/changed migration blobs. Existing static crosswalk remains applicable; do not repeat the same 77-file review. This does not prove live catalog/ledger/owner/ACL state.
- Outbox spot checks: inventory, merchant verification, reviews, returns and settlement adjustment handlers inherit verified tenant interceptor actor context; return commission reversal/refund event and settlement adjustment event preserve transaction-client propagation. These sampled callers are not confirmed gaps. Continue with remaining publishers invoked from non-HTTP jobs/listeners/callbacks/direct service paths.
- Direct PostgreSQL entrypoint audit has been expanded to bootstrap-token, read-only staging verifier and migration-ledger verifier. Inventory remains provisional until the complete source/call-graph scan is finished.
- PR #181 has no GitHub Actions checks surfaced; Vercel admin/web statuses fail due free-plan preview rate limiting only. No code changed; do not retry previews or launch redundant CI. Keep PR open until merge-check status is known.
- Next: finish remaining outbox publisher caller chains and the complete direct Client/Pool call graph; reconcile existing FK/ownership crosswalk against current service predicates; then implement only proven gaps in one source/test batch.
- No database connection/script execution, DB writes, migrations, seeds, reset/bootstrap, grants/default ACL/RLS, Render, deployment, provider, credential, worker activation or release actions. PR #138 remains protected and untouched.

---

## Latest continuation checkpoint — 28 November 2026, outbox caller spot check

- PR #181 remains open: https://github.com/nabeel2323/scs-platform/pull/181. Latest audit source commit: `efeae7adea936755b4a2b81dae6ae62d6ae55d92`; memory update follows this commit.
- Outbox caller-chain spot checks confirmed actor context for inventory stock adjust/transfer/low-stock through class-level `TenantDatabaseContextInterceptor`; merchant verification through method-level interceptor; review creation through class-level interceptor; and returns/settlement-adjustment through class-level interceptor with explicit tx propagation for commission reversal and refund outbox writes. These sampled candidates are not confirmed actor-context gaps.
- The interceptor awaits the full HTTP handler inside `DatabaseService.withActorContext`; `DatabaseService.db` resolves to the transaction-bound handle in that scope. Same-actor nested calls reuse the active transaction; actor changes fail closed.
- Remaining outbox audit must focus on non-HTTP entrypoints, scheduled jobs, listeners, detached callbacks and direct service invocation. Do not assume every publisher is safe based on these samples.
- PR #181 has no GitHub Actions run/checks surfaced. Two Vercel preview statuses fail only with the external free-plan deployment rate limit ("retry in 24 hours"); no app code changed. Do not retry previews or launch redundant CI. Leave the documentation PR open until required merge checks are available/mergeability is known.
- Direct PostgreSQL inventory remains provisional pending exhaustive search of all 648 API source files and helper/import graph. See `docs/remediation/G-002-DIRECT-POSTGRES-ENTRYPOINT-AUDIT-2026-11-28.md`.
- Next: finish the all-source direct Client/Pool search, trace remaining outbox publishers, then complete migration 0001–0077 ownership crosswalk. Only then prepare one bounded source/test PR for proven gaps.
- Safety unchanged: no database connection/script execution, DB writes, migrations, seed/reset/bootstrap, grants/default-ACL/RLS, Render mutation, deployments, provider calls, credential changes, worker activation or release. PR #138 remains protected and untouched.

---

## Latest continuation checkpoint — 28 November 2026, follow-up audit pass

- The direct PostgreSQL audit PR #181 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/181. Current head after the expanded entrypoint inventory: `11c3e34803c725a936a4ea01f39780bf5802bdc0`.
- Follow-up verified `src/scripts/bootstrap-issue-token.ts`: explicit environment, production confirmation, verified TLS and production-like role/ownership identity checks, plus bootstrap actor context. Also verified `check-staging-merchant-bootstrap.ts` as guarded, read-only staging verification; `verify-migration-ledger.mjs` as a direct Pool read-only verifier with optional CA and no local target/actor preflight in the reviewed file.
- Do not misclassify `bootstrap-issue-token.ts` with weak seeders or the read-only staging checker as a mutating bootstrap. Helper modules that accept a PoolClient are not independent connection constructors.
- The direct connection inventory remains provisional: 648 API source files exist; known scripts were checked but exhaustive search of every source blob and indirect factory remains outstanding.
- Next: finish direct Client/Pool repository-wide call graph, then outbox publisher caller chain and migration 0001–0077 crosswalk. Only implement proven gaps in one bounded source/test batch; one consolidated CI.
- No database or script execution, DB writes, migrations, seed/reset/bootstrap execution, grants/default-ACL/RLS changes, Render mutation, deployment, provider call, credential change, worker activation or release occurred. PR #138 remains protected and untouched.

---

## Latest continuation checkpoint — 28 November 2026, after 18:05 UTC

- Read the current `project-memory/START-HERE.md` and the G-002 continuation record before proceeding. The prior carrier worker and credential actor-context integrations are complete; do not repeat them.
- New read-only direct PostgreSQL entrypoint audit committed on branch `docs/g002-postgres-entrypoint-audit-20261128`: `docs/remediation/G-002-DIRECT-POSTGRES-ENTRYPOINT-AUDIT-2026-11-28.md`, commit `b444eff8a7e3e21a6d777654e0f42548bdfd17dd`.
- Confirmed source-level assurance differences: API runtime `DatabaseService` enforces verified TLS and fatal production-like identity checks; `migrate-pg.ts` treats identity diagnostics as non-fatal and configures CA verification only when `PGSSLROOTCERT` is supplied; standalone platform/catalog seed CLIs also make CA optional and lack the same exact staging target/role guard. This is not proof of an active insecure connection; URL/environment TLS behavior must be verified without exposing secrets.
- All five `bootstrap-staging-*` scripts reviewed call the shared fail-closed `assertStagingBootstrapTarget` and establish bootstrap actor context. The reset utility has separate explicit destructive target approvals. The read-only audit CLI has optional CA posture. Local create-admin utility has a development/test boundary and is not a staging tool.
- Outbox dispatcher is a transactional writer only; no generic poller/consumer is active. Carrier event family remains exclusively owned by `ShippingCarrierWorker`. Caller-chain actor/transaction audit is still incomplete; publisher presence alone is not proof of context.
- Current audit branch has a documentation commit only so far. Next: complete repository-wide direct `pg.Client`/`pg.Pool` and helper/import scan (including `src/scripts/bootstrap-issue-token.ts`), trace every production outbox publisher through controller/service boundaries, and finish migration 0001–0077 DDL/object ownership crosswalk. Then make one bounded source/test PR for proven gaps and one consolidated exact-head CI.
- PR #138 remains OPEN/DRAFT/UNMERGED and protected. PR #175 remains separate. Do not merge/cherry-pick stale worker branch wholesale.
- Safety unchanged: no DB connection or script execution during this audit; no shared/staging DB writes, migrations, seed/reset/bootstrap execution, grants/default-ACL/RLS changes, Render mutation, deployments/restarts, provider calls, credential changes, worker activation or release. CI success is not staging/release authorization.

---

## Latest continuation checkpoint — 28 November 2026, 18:05 UTC

- PR #180 remains merged into `develop` by squash at `a56b77ba09a8e185c9ecdf8649d6602cb3a94143`.
- Exact merge-commit push CI run #1750 (`46151002279`) is now complete: all 10 mandatory jobs passed — Lint & Typecheck, Mobile, Migration Full Apply, Unit/Coverage, Boundary Lint E6, Web/Admin, Integration, Contract Spec & Codegen, Container Build & Smoke, and Build. k6 Smoke and Trigger Staging Release were skipped. No staging release occurred.
- `develop` has advanced two documentation-only commits beyond the #180 merge commit; no application-code delta was reported in that comparison.
- Refreshed source review supersedes the older G-002 carrier-worker notes below: `carrier-shipment-tenant-context.ts` is present on current `develop`. Both `CarrierTrackingPoller` and `CarrierReconciliationService` now resolve authoritative `shipment.store_id → stores.org_id`, then verify `shipment.order_id → orders.store_id` inside an exact-org worker context. Their per-shipment updates, event inserts, retry outbox writes and delivery bridge use that resolved org. Global atomic claim/lease scans intentionally remain platform-worker operations. Provider calls remain outside DB actor transactions.
- Webhook review: credential discovery uses a dedicated platform worker scope; token routes resolve one exact credential; legacy provider-only routes reject ambiguous credentials. Secret decryption, webhook-event writes, shipment routing, retry state and retry outbox writes use the credential's exact-org worker context. Outbox dispatcher consumer/nesting review is still outstanding.
- Direct PostgreSQL source entrypoints already inventoried in the crosswalk: API `DatabaseService`; standalone `migrate-pg.ts`; `seed-pg.ts`; `seed-catalog.ts`; destructive `reset-pg.ts`; five staging bootstrap scripts; read-only `audit-db-access.ts`; local-only `create-admin-user.ts`; and `bootstrap-issue-token.ts`. `src/scripts/seed.ts` delegates to Drizzle and is not another direct pool. The remaining task is to verify exact paths/helpers and classify every script's target guard, TLS, identity, actor context and read/write scope; no script should be run.
- An existing branch `fix/g002-carrier-worker-tenant-scope-20261128` contains an eight-commit carrier worker implementation/test series and is diverged from current `develop` (7 commits behind). It is not an open PR (#181 lookup returned 404). Do not merge/cherry-pick it wholesale; compare its eight commits against current source and retain only changes not already present.
- PR #138 remains OPEN / DRAFT / UNMERGED at unchanged head `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its preservation ref remains protected. The three-way extraction is final; do not bulk-merge or reimplement completed work. PR #175 remains a separate draft and is not part of G-002.
- Next: finish outbox-dispatcher/consumer actor-context and direct-pg script/helper audit, reconcile the existing worker-scope branch against current `develop`, then prepare one bounded source/test PR only for a proven gap and run one consolidated exact-head CI. Do not trigger redundant CI or Vercel builds.
- Safety: no shared/staging DB writes, migrations, grants/default-ACL/RLS changes, Render mutation, deployment/restart, provider call, credential rotation, worker activation or release. CI success is not staging/release authorization.

---

## Latest continuation checkpoint — 28 November 2026, 13:43 UTC

- PR #180, `fix(security): bind carrier credential access to tenant workers`, is now **MERGED** into `develop` by squash.
- Merge commit / new `develop` head: `a56b77ba09a8e185c9ecdf8649d6602cb3a94143`; exact source head: `d0c3639f0c3820fa44bbadbb9c8b62264cd62413`.
- Exact-head PR CI run #1748 (`46147121948`) passed all 10 mandatory jobs: Lint & Typecheck, Mobile, Boundary Lint E6, Web/Admin, Integration Tests, Migration Full Apply, Unit/Coverage, Build, Container Build & Smoke, Contract Spec & Codegen. k6 Smoke and Trigger Staging Release were skipped.
- PR #180 integrates six source/test files (184 additions, 57 deletions), carried forward from superseded PR #177 with the test-double type correction; no reimplementation. It enforces exact-org worker actor reuse for credential/configuration resolution and preserves the distinct null-org store-owner/webhook discovery scope before exact-org credential decryption.
- PR #138 remains **OPEN / DRAFT / UNMERGED**, head `81f30f5c30654b233ef373c15fd3f2cb867aba01`, 1,943 changed files. Its source and preservation refs remain protected and untouched; never wholesale-merge, reset, force-push, delete or destructively rebase it. PR #175 remains separate and draft.
- Push CI for the new develop merge commit is queued as run #1750 (`46151002279`); verify this exact commit's result before the next integration batch. Do not launch redundant CI.
- Next read-only/source task after run #1750: complete the webhook/outbox actor-context caller inventory and full direct PostgreSQL Client/Pool entrypoint search; finish migration 0001–0077 DDL/FK/function/trigger/partition/object-owner/default-ACL crosswalk. Reconcile findings against merged PRs #170–#180; do not repeat completed carrier worker lineage or credential actor-context work.
- Safety remains unchanged: no shared/staging database writes, migrations, grants/default-ACL/RLS changes, Render mutation, deployment/restart, provider call, credential rotation, worker activation or release. Do not treat CI success as staging/release authorization.

---

## G-002 worker-lineage review — tracking poller and reconciliation — 28 November 2026

- Reviewed current `develop` source for `carrier-tracking-poller.ts`, `carrier-reconciliation.service.ts`, `shipping-carrier.worker.ts`, `DatabaseService.withActorContext`, the merchant `stores` schema and `OrdersService.processCarrierDelivery`.
- Authoritative lineage is `shipment.store_id → stores.id → stores.org_id`, with an independent `shipment.order_id → orders.id` relationship that must also satisfy `orders.store_id = shipment.store_id`. Both FKs exist independently; they do not enforce this cross-row equality or establish org scope.
- `ShippingCarrierWorker` already provides the stronger reference pattern: it resolves the store's authoritative org through `MerchantService.getStoreTenantContextForSystem`, checks optional outbox store/org metadata against that org, checks the order belongs to the shipment store, then binds subsequent order/shipment operations to a worker context with that exact `activeOrgId`. Global event claim/lease maintenance remains a platform-worker operation.
- `CarrierTrackingPoller` currently claims globally under an unscoped worker context. It verifies order/store equality, but does not resolve/bind `stores.org_id`; its tracking-event inserts, delivered-after-cancel event/recovery writes, shipment status writes and delivery bridge all execute under an unscoped worker context. The delivery bridge calls `OrdersService.processCarrierDelivery`, which performs order, shipment, stock, event and outbox writes; it inherits the caller's actor transaction context where present.
- `CarrierReconciliationService` likewise performs global create/cancel claim scans under an unscoped worker context, verifies only order/store equality, and executes recovered/deferred/escalated/cancel status writes under unscoped worker context. Retry scheduling inserts `shipping.carrier.create` outbox rows with `organization_id: null` and updates the shipment by ID; the downstream `ShippingCarrierWorker` resolves the authoritative org and validates the shipment/order/store lineage before provider side effects.
- This is a distinct global-worker principal and tenant-write attribution gap, not a confirmed cross-tenant exploit: current SQL predicates include shipment/order/store IDs and RLS is not enabled. Do not infer that global queue claims must be tenant-scoped; separate platform-wide claim/lease operations from per-shipment business mutations.
- Next bounded implementation: retain an explicitly named platform/system scope for global atomic claims; resolve each claimed shipment's authoritative store org and verify order/store lineage; perform all per-shipment updates, event inserts, retry/outbox attribution and delivery-bridge operations inside worker context bound to that exact org. Add unit/integration tests for missing store, order/store mismatch, wrong expected org, exact-org actor reuse and absence of unscoped tenant writes. Preserve atomic claim semantics, SKIP LOCKED, lease/backoff/idempotency and provider-call-outside-transaction behavior.
- No code, DB, staging, Render, provider, worker activation, credential, grant, default-ACL, RLS, deployment or release changes were made in this read-only pass. PR #138 remains preserved; PR #175 remains separate. Group the implementation/tests and run one consolidated exact-head CI.

## PR #178 merged — carrier tenant actor-context guard — 28 November 2026

- PR #178 is MERGED into `develop`: https://github.com/nabeel2323/scs-platform/pull/178
- Squash merge commit: `9a885762f3040b2761b352e999d1ccc21b396931`; reviewed head: `bc300e93572e9671680dec2d8ea911508e85b5fd`.
- Exact-head CI run #1737 / GitHub run `46135480156` completed successfully: all 10 mandatory jobs passed (Lint & Typecheck, Mobile, Integration, Unit/Coverage, Boundary Lint E6, Web/Admin, Migration Full Apply, Container Build & Smoke, Contract Spec & Codegen, Build). k6 Smoke and Trigger Staging Release were skipped.
- Source review covered all six changed files. Shared `assertCarrierTenantActorContext` permits active user/worker/system actors only when bound to the exact requested org; rejects null-org, mismatched-org and anonymous/authentication/bootstrap/audit contexts. Aramex retains separate store-owner discovery and org-bound credential/configuration scopes; no actor switching inside an active transaction.
- This is actor/tenant contract hardening; no confirmed exploit was established. No staging DB, Render, provider, worker activation, credentials, grants, default ACLs, RLS, deployment or release operation occurred.
- PR #176 remains merged at `f3e9105a075b9a5b37f6acd3469ec91eaa09d9f7`. PR #138 remains OPEN/DRAFT/UNMERGED and its preservation source/ref must remain untouched. PR #175 remains separate and OPEN/DRAFT/UNMERGED.
- Next G-002 work is separate: complete carrier tracking-poller and reconciliation worker operation-to-table / shipment → order → store → organization lineage; define explicit scoped system-worker policy; review webhook/outbox actor nesting and direct PostgreSQL Client/Pool entrypoints. Group source/tests and run one consolidated exact-head CI. Do not broaden the merged PR #178.
- Continue respecting the staging-release hold and do not perform DB/Render/deployment/provider/worker/RLS/grant/credential actions without their separate authorization.

## G-002 carrier actor-context guard — PR #178 — 28 November 2026

- PR #176 is merged to develop at `f3e9105a075b9a5b37f6acd3469ec91eaa09d9f7`; exact-head CI #1727 passed all mandatory jobs, including container smoke.
- PR #178: https://github.com/nabeel2323/scs-platform/pull/178. Draft/open/unmerged, target develop. Branch `fix/g002-carrier-actor-context-guard-20261128`; current head `bc300e93572e9671680dec2d8ea911508e85b5fd`. One initial test fixture typing failure was fixed in a follow-up commit; exact-head CI run #1737 / GitHub run `46135480156` is now testing the corrected head.
- On exact head `bc300e9`, lint, typecheck, format, Flutter analyze/tests, Web/Admin tests, Boundary Lint E6, and Migration Full Apply have passed. API unit/coverage and PostgreSQL integration remain in progress. Do not merge until those pass, and inspect Container Build & Smoke Test / contract-codegen / build once they start. Staging release and k6 are not expected.
- PR #178 adds shared `assertCarrierTenantActorContext`: active user/worker/system contexts must be bound to the exact requested organization; null-org, mismatched-org, anonymous, authentication, bootstrap and audit contexts are rejected. Fresh calls open a dedicated org-bound worker transaction.
- Aramex now constrains store-owner lookup to the current org when already in a tenant context. Unscoped store-owner discovery is permitted only on a fresh short worker transaction; the scope closes before org-bound configuration/credential lookup. Actor switching inside an active transaction remains forbidden.
- This is contract hardening; no exploit was established. SQL predicates already include organization IDs. No staging DB, Render, provider, worker activation, credential, grants, default ACL, RLS or deployment operation was performed.
- Further worker lineage review: `ShippingCarrierWorker.assertOutboxTenantMatchesShipment` verifies event store/org against authoritative store and verifies order.storeId equals shipment.storeId before provider side effects; subsequent shipment updates use the resolved org-bound worker context. The tracking poller and reconciliation service still perform global unscoped worker claims/order-store checks and several shipment updates by ID without a per-tenant actor context. Treat these as a separate G-002 worker/system-principal design and regression-test workstream; do not silently broaden PR #178.
- PR #138 remains OPEN / DRAFT / UNMERGED and its preservation branch/source remain untouched. PR #175 remains OPEN / DRAFT / UNMERGED and separate.
- Next: finish #178 exact-head CI; if green, source-review and merge to develop. Then continue G-002 tracking/reconciliation worker operation-to-table lineage, webhook/outbox nesting, direct PostgreSQL Pool/Client inventory and migration object/ownership crosswalk. Keep implementation grouped and avoid unnecessary CI campaigns.

## PR #177 — carrier credential actor-context hardening — 28 November 2026

- Draft PR: https://github.com/nabeel2323/scs-platform/pull/177
- Branch: `fix/g002-carrier-actor-context-20261128`; exact head `1e79ebac50fb50109d254bca71b94bf7a805242f`; base `develop` at `246f1235bcaa89a7b40614cb65d39ac3ce5ff529`.
- Source changes: carrier credential decryption, carrier configuration resolution and Aramex credential lookup now require an existing actor to be a `worker` with `activeOrgId` exactly equal to the requested org (including exact null-org equality for store-owner discovery). With no active actor, each helper establishes its own worker scope as before.
- Tests added/extended for exact worker context, null-org user, mismatched worker, system/anonymous/authentication actors, null-org Aramex store-owner discovery, and tenant-bound Aramex credential lookup.
- Callsite review: Aramex provider calls are made after short DB actor scopes have completed in ShippingCarrierWorker, CarrierTrackingPoller, CarrierReconciliationService and the shipment tracking route. Provider lookup establishes its own worker contexts. CarrierWebhookController performs global credential discovery in a separate null-org worker scope and secret decryption in a credential-org-bound worker scope. The two-stage lookup is preserved.
- `findCredentialId` has no production callsite in the reviewed shipping module; a complete wider API source scan remains outstanding. The helper behavior is a tenant/actor contract-hardening issue; no exploitability claim is made.
- Exact-head CI run #1733 / `46131141943` is IN PROGRESS. Initial jobs observed: Lint & Typecheck and Mobile Flutter. Vercel Web/Admin checks report external free-plan build-rate-limit failures; do not trigger redundant Vercel builds. Wait for mandatory GitHub Actions results before considering merge.
- Source/tests only. No staging DB access or writes, provider calls, worker activation, Render mutation, deployment, credentials/grants/default-ACL/RLS changes or release occurred.

## G-002 carrier actor-context callsite pass — 28 November 2026

- Reviewed the current `DatabaseService.withActorContext` contract: an existing async actor scope is reused only for an identical normalized actor; attempting to switch actor inside the active transaction throws. This confirms any two-stage store-owner → tenant credential resolution must use separate completed scopes, not nested actor switching.
- Production callsites confirmed in the shipping source tree:
  - `AramexProvider.resolveCredentials` first reads the store's owning `orgId` under a null-org worker context; then resolves configuration and credential data using the resolved exact organization. `resolveCredentialsById` rechecks credential ID + org + provider + active status before decrypting.
  - `CarrierWebhookController` performs webhook-token/provider credential discovery in a separate null-org worker scope, then decrypts the secret inside a worker scope bound to the selected credential's `orgId`.
  - No production callsite for `findCredentialId` was found in the reviewed shipping module files; verify across the complete API source tree before deciding whether to deprecate it.
- Both carrier service helpers currently reuse any existing actor context. For existing user/worker contexts they reject only a non-null mismatched org; null-org user/worker contexts are not rejected. Anonymous/authentication/system/bootstrap/audit actor kinds are also reused without an explicit allowlist. Aramex's helper has the same pattern. This is a contract-hardening target, not yet a proven exploitable vulnerability; SQL predicates currently include explicit organization IDs.
- Existing unit coverage is incomplete for this contract: carrier configuration tests cover the no-active-context worker creation path, but not matching/mismatched/null-org user/worker or actor-kind allowlisting. Add the actor matrix in one grouped source/test change and include the deliberate webhook/platform-system flows.
- Preserve the intentional unscoped credential discovery only where it is explicitly required for webhook-token routing or store-owner discovery; keep all secret decryption and tenant-specific configuration/credential reads org-bound.

## Latest continuation — PR #176 merged, G-002 next — 28 November 2026

- PR #176 (staging bootstrap DB identity guard) passed exact-head CI run #1727 / GitHub run `46125790492` on `dc7572e53b09a38cd9979cd76d0b22717c0f35cb`. All ten mandatory jobs passed, including Container Build & Smoke Test; k6 Smoke and Trigger Staging Release were skipped as expected.
- PR #176 was marked ready (no reviewers requested) and squash-merged into `develop`. Merge commit: `f3e9105a075b9a5b37f6acd3469ec91eaa09d9f7`. The merge used expected-head protection. No staging DB, Render, deployment, provider, worker, grant, RLS or credential operation was performed.
- PR #138 remains OPEN / DRAFT / UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; preserve its source and synchronized preservation ref unchanged. PR #175 remains OPEN / DRAFT / UNMERGED and separate from G-002; do not merge it as part of this remediation.
- G-002 next: continue callsite and actor-context nesting review for carrier credential/configuration services and Aramex. The current `withInternalContext` helpers allow reuse of an existing actor when a user/worker has `activeOrgId === null`, and also reuse other actor kinds; Aramex's helper has the analogous null-org/other-actor behavior. This is a potential contract/tenant-boundary gap, not yet a proven exploitable vulnerability. Trace all callers and distinguish deliberate platform-system cross-org operations before changing behavior.
- Aramex store-owner discovery intentionally uses a null-org context, followed by organization-bound configuration/credential lookup. Preserve this two-stage lookup and do not attempt actor switching inside an active transaction; design any hardening around separate transaction scopes.
- Add grouped tests for exact matching org, mismatched org, null-org user/worker, and explicitly permitted platform-system paths; reject unapproved actor kinds. Complete the worker operation-to-table and shipment → order → store → organization lineage matrix. Then complete the direct PostgreSQL Client/Pool entrypoint and migration DDL/FK/function/trigger/partition/object-owner/default-ACL crosswalk.
- Keep changes source-only until the grouped implementation/tests are ready, then run one consolidated exact-head CI campaign. Do not trigger staging-release/k6 or redundant Vercel builds. Do not mutate staging/Render, activate workers, call carrier providers, alter credentials/grants/default ACLs/RLS, or deploy without separate authorization.

## Latest continuation directive — 28 November 2026

- User explicitly reiterates that all implemented features from PR #138 must be integrated into `develop` and no already-implemented feature should be reimplemented. Follow the completed three-way reconciliation below: 533 identical paths; 95 merged through #170; 12 covered by focused merged PRs; two deliberate exclusions; 20 source-only legacy scripts/conflicting migration/historical docs with no missing application source. Preserve PR #138 and its preservation branch unchanged; only create a bounded PR for a newly proven gap.
- Read-only Render log inspection now directly confirms the live API pool identity from 26 Nov: `postgres`, BYPASSRLS/CREATEROLE/CREATEDB true, TLS false. The standalone migration runner remains a separate principal with non-fatal identity diagnostics and optional TLS. No Render values were changed and no deployment/restart occurred.
- Next G-002 task: complete the 0001–0077 migration DDL/FK/function/trigger/partition/object-owner/default-ACL crosswalk and direct PostgreSQL entrypoint map. Keep runtime/migration role, TLS, grants/default ACLs and RLS changes behind a separate reviewed rollout and authorization. Do not reimplement #170/#157–#174 work.

## G-002 runtime identity and actor-context audit — 28 November 2026

- The application runtime identity guard in `DatabaseService.onModuleInit` rejects production-like runtime sessions that are superuser, BYPASSRLS, CREATEROLE, CREATEDB, own public tables/schema, or lack verified TLS. The source includes a dedicated non-secret identity diagnostic query.
- `DatabaseService.withActorContext` is transaction-bound and uses transaction-local `set_config(..., true)`, but it is explicitly opt-in. `TenantDatabaseContextInterceptor` is also explicitly opt-in, not global; it requires JWT-authenticated request context and revalidates active organization membership inside the same transaction. `AppModule` currently registers AuditLogMiddleware, not this interceptor globally.
- Therefore, do not assume all API routes have database actor context. Continue a route/service callsite inventory and test coverage audit before RLS or runtime-role changes. Include raw SQL, worker, auth, bootstrap, migration, audit and realtime paths.
- Supabase PostgreSQL logs over the inspected last 24 hours showed only the MCP management connection as `postgres` (`application_name=mgmt-api`) plus a `supabase_admin` connection; no `scs-api-staging`/Render application connection was visible. This does not prove the API runtime identity. The live Render service configuration must be inspected to verify the deployed API and migration credentials and TLS.
- The only listed Render workspace is `My Workspace`; a workspace selection is required before reading the staging service's Render configuration. Do not guess the workspace or mutate the service.
- Supabase currently reports PostgreSQL `17.6.1.166`. The current Supabase changelog notes the 17.11 minor release includes security fixes; schedule an upgrade review and downtime/reindex assessment rather than initiating an upgrade blindly.
- Staging DB migration authorization does not authorize RLS activation, runtime credential rotation, Render env changes, service restarts, or deployment. Those require the complete access matrix and a separate controlled rollout plan.

## Staging database authorization and latest state — 28 November 2026

- The user confirms **no production database exists or is provisioned**. Do not describe any environment as production or claim production readiness/verification.
- The user explicitly authorizes source-reviewed changes and forward migrations on the SCS staging database to improve migration cleanliness, schema quality, security and readiness for the future production database. Preserve useful staging data; do not reset/truncate or seed demo data. Destructive changes still require careful preflight and a reversible plan.
- Confirmed staging DB: Supabase project `SCS-PlatForm`, ref `wplsxxevoevzqbgtpctw`, region `eu-west-1`, PostgreSQL `17.6.1.166`. Render hosts the `scs-api-staging` service; this is not a Render PostgreSQL database.
- Applied repository migrations 0072–0077 to staging on 28 Nov 2026 in one transaction, protected by the repository advisory-lock key. The application's `public._migration_log` now contains 77 entries through `0077_carrier_webhook_legacy_manual_review.sql`. Full preflight and post-apply evidence: [Staging database migration reconciliation](../docs/remediation/STAGING-DATABASE-MIGRATION-2026-11-28.md).
- Post-apply checks confirmed credential-scoped webhook FK/indexes, updated ops-alert index, organization-scoped reconciliation version uniqueness, payment-proof upload-intent table and API-role privilege revocation. No webhook/reconciliation history rows were rewritten; existing ops alert was RESOLVED.
- The SQL session used for the staging migration reported `current_user=postgres`, `rolbypassrls=true`, `rolsuper=false`. This is the MCP session identity, not proof of the Render API runtime identity. Verify the actual deployed API and migration-runner roles and TLS independently.
- `anon` and `authenticated` now have no table privileges on public tables; RLS remains disabled on all 115 public tables pending least-privilege runtime role and per-table actor/tenant policy design. Do not enable RLS wholesale.
- Remaining advisor findings: `pg_trgm` is in `public` and owned by `supabase_admin`; 55 unindexed FKs, one pg_partman template table without a primary key, and 275 unused-index observations. Do not mass-move extensions or create/drop indexes without ownership and workload evidence.
- Staging DB changes are authorized. Production DB creation/changes, application deployments/restarts, provider calls, worker activation and staging/production release remain separate actions and are not authorized by this database instruction.
- Do not dispatch the protected staging audit or release workflows automatically. Keep changes grouped and run one consolidated exact-head CI after source implementation is complete.

## Current continuation — 28 November 2026

**Live repository state (verified 28 Nov 2026):**
- Repository: `nabeel2323/scs-platform`; integration baseline: `develop`, source baseline before the documentation-only handoff updates was `2f6bb106e7147b83cdcc98ad93b4ef688e163e84`; the current `develop` tip includes only the subsequent project-memory documentation commits.
- PR #170 and #171 are MERGED. PR #173 (carrier configuration/provider credential binding) and PR #174 (bootstrap CLI database identity and actor context) are also MERGED.
- PR #138 remains OPEN / DRAFT / UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`. Preserve the source and synchronized preservation ref; never merge it wholesale, reset, force-push, delete or destructively rebase it.
- Latest develop CI run #1723 / `46085878528` targets prior develop head `4c5c755571385b346902c74c9f4f0578f48d9433`. All ten mandatory jobs passed, including Build and Container Build & Smoke. k6 Smoke and Trigger Staging Release were skipped. Run conclusion SUCCESS; see the [CI run](https://github.com/nabeel2323/scs-platform/actions/runs/46085878528).
- PR #173 exact-head run `46077477944` and PR #174 exact-head run `46080913174` completed SUCCESS. The prior develop run `46080692700` also completed SUCCESS.
- Vercel Web/Admin contexts currently show external free-plan build-rate-limit failures. Do not trigger redundant Vercel builds.
- Open PRs currently include #138 (protected remediation source) and #175 (unrelated draft country/currency reference-data work). Keep #175 separate from G-002 and do not merge it as part of this remediation. No GitHub reviewers are required or should be requested.

**Next implementation priority — G-002 (continue from merged develop):**
1. Complete the source inventory for raw SQL and database functions/triggers/partitions; verify each sensitive operation's exact ownership predicate.
2. Finish the FK-to-tenant ownership crosswalk and actor-context nesting audit across worker, migration, bootstrap/CLI, carrier credential lifecycle/retry/recovery, audit middleware and realtime paths.
3. Reconcile the new PR #173/#174 implementations against the G-002 evidence matrix; do not repeat already merged work.
4. Keep protected read-only catalog/runtime identity verification separate and use only the authorized staging process. Do not dispatch protected audit workflows automatically.
5. Once the grouped source/test batch is complete, run one consolidated exact-head mandatory CI campaign. No per-file CI, no unnecessary Vercel builds.

**Hard safety boundaries remain unchanged:** no staging/production DB writes or migrations; no RLS/grant/default-ACL changes; no provider calls or worker activation; no Render mutations, deployments, restarts or releases; no staging-release workflow dispatch. Do not prepare/apply the dedicated least-privilege API/migration role or TLS rollout until role ownership, actual migration identity, rollback and TLS evidence are verified and separately authorized. Preserve the staging-release safety hold. Never weaken tenant/actor guards or relax state-machine rules to satisfy stale tests.


# SCS Platform — Start Here

**Last updated:** 27 November 2026  
**Repository:** `nabeel2323/scs-platform`  
**Merged integration:** [PR #170](https://github.com/nabeel2323/scs-platform/pull/170) + [PR #171](https://github.com/nabeel2323/scs-platform/pull/171) — bounded PR #138 remediation extraction  
**Protected remediation source:** [#138 — Phase 0–1 tenant/security remediation](https://github.com/nabeel2323/scs-platform/pull/138)

## Read these documents first

1. [PR #138 integration checkpoint](../docs/remediation/PR138-INTEGRATION-CHECKPOINT.md) — branch, reconciliation decisions, validation status and safety gates.
2. [Implementation progress tracker](../docs/remediation/IMPLEMENTATION-PROGRESS.md) — authoritative task-level remediation and evidence log.
3. [Implementation plan](../docs/remediation/IMPLEMENTATION-PLAN.md) — phase order, acceptance criteria and release gates.
4. [Staging database migration reconciliation](../docs/remediation/STAGING-DATABASE-MIGRATION-2026-11-28.md) — live staging migration 0072–0077 preflight, apply and verification evidence.\n5. [README](../README.md) — repository structure and commands.

The newest dated entries in the checkpoint and progress tracker override older historical entries.

## Integration state — 27 November 2026 (PR #170 merged)

- PR #170 was merged into `develop` using a merge commit: `d078fe0124ac04fb0da3fc26f3ff02306c45a33f`.
- The merged integration head was `a249d7368aefa715d32e8480452e8aff61535af6`; tested implementation head `5ba67eb00810d4419b0dfb901596a1eb948b8595` passed exact-head CI #1707 (run `46048745793`): all 10 mandatory jobs passed, including API unit/coverage, integration, migration full apply in disposable CI PostgreSQL, E6, Web/Admin, build and container smoke/health checks. The only later head change before merge was documentation-only.
- k6 Smoke and Trigger Staging Release were skipped. No staging/production database write, migration, deployment, worker activation, provider call or release occurred as part of this merge.
- PR #138 remains **OPEN / DRAFT / UNMERGED** with 1,943 changed files. Source branch `remediation/phase-0-1-tenant-security` and preservation branch `preservation/pr138-remediation-2026-11-25` remain identical at `81f30f5c30654b233ef373c15fd3f2cb867aba01`. Never merge PR #138 wholesale.
- Use the merged `develop` as the only integration baseline. Continue bounded, source-reviewed extraction of remaining work from PR #138, comparing each candidate against current `develop`; preserve PR #138 and its preservation ref unchanged.

## Immediate remaining work

- G-002 remains IN PROGRESS / NOT VERIFIED. Continue the source callsite/nesting and ownership-predicate audit across carrier credential lifecycle/retry/recovery, audit middleware, migration/bootstrap/CLI paths and raw SQL database objects (functions, triggers, partitions); complete exact operation predicates, FK-to-ownership evidence and protected read-only API/migration identity/catalog verification.
- G-001 remains PARTIAL pending independent security review; G-007 full buyer journey/order-detail UAT remains pending.
- Other tracked decisions remain explicit: G-012 (automatic gateway/payout) is a product-scope decision, G-013 has no workload evidence justifying index DDL, G-014 requires repository-admin branch protection, G-021 is absent procurement scope, and G-022 remains a database extension/schema decision. Do not silently implement deferred product or DB changes.
- After implementation/integration is complete, run one consolidated exact-head verification campaign. Do not dispatch per-file CI or unnecessary Vercel builds; no reviewers are required.
- Staging/production migrations, RLS/grant/default-ACL changes, worker activation, provider calls, Render changes, deployments, restarts and releases remain separately controlled actions; this merge did not authorize them.

## Operating decisions and safety boundaries

- Preserve PR #138 and its synchronized preservation branch. Never close, delete, reset, force-push, destructively rebase, or merge PR #138 wholesale.
- Extract only reviewed, bounded, non-conflicting changes into PR #170; preserve newer `develop` behavior and reconcile migrations deliberately.
- Batch related implementation and test changes. Use focused checks where available, then one consolidated exact-head CI campaign.
- Do not request GitHub reviewers.
- Keep PR #170 draft/unmerged until mandatory exact-head CI passes and the user separately authorizes the staging-release/migration step.
- Keep the staging-release safety hold disabled.
- No staging/production DB writes, migrations, RLS/grant/default-ACL changes, provider calls, worker activation, Render changes, deployments, restarts or releases without separate authorization.
- Keep this file, the integration checkpoint, progress tracker and PR description synchronized after meaningful grouped work.


## Latest continuation update — 27 November 2026 (buyer confirmation atomicity + API fixture batch)

- Production fix `3aa3358e5d213876988bcfe4f20930237873b2b5`: buyer confirmation timestamp now commits in the same transaction as order completion, with a `buyerConfirmedAt IS NULL` compare-and-set and idempotent concurrent-loser handling.
- Grouped test fixture corrections:
  - `3151fc2f460a72fc0b1ef720360618c6093f4e2c` — privileged RTS admin fixture retains valid shipment/store lineage while testing cross-org bypass.
  - `574f3a4626c7a2ebd6cfc19a509d1790ad988320` — ReturnsService worker escalation mock follows `db.db.transaction` and provides result projection queries.
  - `0b1ec543232310f6c333b17bd03ae5a895135446` — DisputesService authorization tests provide transaction/locking mocks.
  - `358ac213c1f632340336c542e9b6361040e60621` — Catalog saved-favorites fixture supports `where().limit(1)`.
- Tracker/checkpoint updated in commits `103d7140f0594e6fc50546923647045103eff98f` and `e4f1124472ef9e70fae072def2e08af620e6a560`.
- All changes are UNVERIFIED: no local runner or exact-head CI has executed them. Historical CI #1659 still identifies carrier reconciliation mutex tests B34-PG-10/11, shipping/carrier tenant-context mocks, catalog publication visibility assertions, orders checkout fixtures, P4.1.8 signing-exception mock, and other payment/returns/admin assertions. Re-check each against current source before changing; some may have been superseded.
- Next task: source-review B34-PG-10/11 carrier reconciliation mutex separation and the remaining current unit fixture failures. Group related fixes, do not weaken tenant/actor guards, and run only one consolidated exact-head CI after the batch is complete.


## Further grouped API follow-ups — 27 November 2026

- `4bd5521f44eb411251162b8c8336649027c2e611`: corrected B34-PG-10/11 barrier to intercept the transaction-scoped Drizzle handle inside DatabaseService.withActorContext; the old root-handle patch could not hold the real worker claim query.
- `ea2e17f011f0503e96a24d2b2094ee244218673c`: P4.1.8 signing exception mock now inspects compiled Drizzle SQL to detect INSERT and return its ID.
- `d65e8ad42a4c5d6518eb8167f0850cb65981a12b` and `b88a68dbd5b4ae6435bd8e52a4f2b08cc2bd88e6`: Catalog visibility assertions now match the actor-aware product detail contract and verify active membership predicate.
- Tracker/checkpoint updates: `b5e1d6d9a85972b5437b120671508aed11b3b930`, `cb048757d1ab50e16c0375130ac219b57e070307`.
- These remain unverified; no local tests or exact-head CI run. Continue source review of remaining API fixture and behavior failures, batch related changes, and use one consolidated exact-head CI campaign only when the batch is complete. Keep PR #170 draft/unmerged and preserve PR #138 unchanged.


## Latest continuation update — 27 November 2026 (shipping tenant validation)

- Commit `035bd65269c07c6c3a3e447c190932607870b439` now rejects mismatched event/expected organization immediately after resolving the authoritative shipment store tenant and before the order-lineage lookup. The mandatory order/store lineage check still runs before provider side effects.
- Tracker/checkpoint updates: `c330fcd8839912b2cc5ca35323fc7cd1eef5b181` and `06a3762b1467176ee8d23c556ba6aaa39c532097`.
- No tests have run locally and there is no exact-head Actions run. The latest known Vercel contexts are free-plan build-rate-limit failures, not application test evidence. Do not trigger extra Vercel builds.
- Keep working through remaining API tests with source review; never weaken authorization or tenant boundaries. Consolidate before one exact-head CI run. Do not merge PR #170 or alter PR #138; no staging or production operations.


### Current continuation — 27 November 2026

- PR #170 exact-head CI #1685 (`45918515070`) failed at API typecheck only after lint and Flutter passed. The failure was a strict typing issue in the saved-suppliers unit test query mocks; no downstream suites ran. Test-only correction committed as `baef54ec07160733c3c18e119e63a0182ea02adb`; not yet verified.
- Continue grouped source-level audit before a single consolidated exact-head CI run. Do not run per-fix CI or additional Vercel previews. PR #138 and its preservation branch remain identical at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; never merge PR #138 wholesale.
- PR #170 remains OPEN / DRAFT / UNMERGED. Do not merge until exact-head mandatory CI passes and separate staging-release/migration authorization is received. No reviewers are needed.


## Exact-head CI #1689 follow-up — 27 November 2026

- Live PR metadata confirms PR #170 is OPEN / DRAFT / UNMERGED against `develop`; current head is `1925acc8750292e29eb09d18eb8b3ccd731d2d85`, base SHA is `118174a644a197d72a033c22f0ee5af430617f44`, 149 commits ahead, 0 behind, and 633 changed files. GitHub currently reports mergeable=true; this is not test evidence or merge authorization.
- Exact-head CI #1689 (run ID `45966568112`) completed FAILURE. Lint/typecheck, Flutter, migration full apply, E6 boundary lint and Web/Admin tests passed. API Unit/Coverage and API Integration failed. Container/build/k6/contract and staging-release jobs were skipped. Vercel previews were successful on the prior inspection; do not trigger additional preview builds.
- Confirmed fixture cascade: both `m73b4-delivery-exceptions.postgres.spec.ts` and `m73b5-rts-reconciliation.postgres.spec.ts` inject a ShippingService test double with `assertDriverEligibleForStore` only. Their shared order-setup helper calls checkout; current `OrdersService.checkout` invokes `validateCheckoutSelection` whenever a shipping collaborator is supplied, so the tests throw before exercising their intended delivery-exception/RTS assertions.
- Grouped test-only correction prepared: add a resolved `validateCheckoutSelection` stub to both fixtures, retaining the explicit driver eligibility stub. These suites do not test shipping checkout policy; production validation and fail-closed behavior remain unchanged. This correction is not yet validated by tests or CI.
- CI #1689 also exposes independent API unit/integration failures, including Product Studio PostgreSQL membership fixtures (active organization membership denied), legacy Phase 1 marketplace lifecycle tests still calling transitions that bypass the current FSM, catalog/search assertion mismatches, and other API unit failures. These must be source-reviewed individually; do not weaken tenant/actor boundaries or relax FSM rules to satisfy stale tests.
- No local test runner is available through the connected GitHub tools. Do not dispatch per-fix CI. Continue the grouped source audit, then run one consolidated exact-head mandatory CI campaign.
- PR #138 remains OPEN / DRAFT / UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its preservation branch remains synchronized. Never merge PR #138 wholesale. Keep PR #170 draft/unmerged; staging-release/migration authorization remains separate. No reviewers, staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, Render mutations, deployments, restarts or releases.


## API integration fixture follow-up — 27 November 2026

- After the shipping collaborator correction, source review of the same CI #1689 run identified two additional tenant-fixture issues:
  - `p6-product-studio-edit.postgres.spec.ts` seeded an ACTIVE store-owner row but omitted the distinct ACTIVE `organization_members` row required by `assertProductEditableByMerchant`. The fixture now seeds both memberships and ensures the MERCHANT_OWNER role exists. Production authorization remains unchanged.
  - `phase1-marketplace.e2e.spec.ts` inserted organization memberships without explicitly setting `status: ACTIVE`; the fixture now seeds explicit ACTIVE status for both merchant and buyer memberships. All generic FSM transition calls in the lifecycle section now pass the real caller context, preserving tenant checks rather than using the optional unscoped path.
- These are test-fixture corrections only. They have not been executed locally or in CI; remain UNVERIFIED until consolidated exact-head CI.
- Current integration head before this follow-up: `b53b99abc4a00cfa7773a9b5a5be61558fc384f6`. The shipping fixture + handover synchronization commit is `b53b99abc4a00cfa7773a9b5a5be61558fc384f6`.
- Keep PR #170 OPEN / DRAFT / UNMERGED. PR #138 and its preservation branch remain identical at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; never merge wholesale. No reviewers, staging/production changes, migrations, releases or deployments.


## Shipping/Payments actor-fixture follow-up — 27 November 2026

- Additional CI #1689 stack traces identified two bounded fixture issues:
  - `m73c-inventory-return.postgres.spec.ts` instantiated OrdersService without the optional ShippingService collaborator, then exercised `assignDriver`; production correctly fails closed when driver eligibility cannot be validated. The test harness now supplies an explicit `assertDriverEligibleForStore` stub because the suite tests inventory-return behavior, not carrier eligibility policy.
  - `p12-independent-runtime-verification.postgres.spec.ts` supplied `role: null` for buyer callers even though `PaymentsService.submitProof` requires an authenticated role before opening user actor context. The fixtures now use the actual `BUYER` role. Production role enforcement is unchanged.
- These are test-only changes and remain UNVERIFIED; no local test runner is available here. Keep the consolidated CI hold until the remaining source-reviewed failure clusters are corrected.
- Current integration head before this batch: `02c7133d78cf9e63334ab945f90ecc3459978ea3`. Earlier grouped fixture commits: `b53b99abc4a00cfa7773a9b5a5be61558fc384f6` (shipping checkout + docs) and `02c7133d78cf9e63334ab945f90ecc3459978ea3` (tenant membership + lifecycle fixtures).
- PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 source/preservation refs remain identical at `81f30f5c30654b233ef373c15fd3f2cb867aba01`. No reviewer requests or staging/production operations.


## P13 return/payment state-machine corrections — 27 November 2026

- Source review of CI #1689 identified that `PaymentsService.submitProof` explicitly accepts a previously REJECTED bank-transfer payment for replacement proof, but the payment transition map rejected the resulting `REJECTED → AWAITING_VERIFICATION` transition. Added that direct replacement-proof transition and its `PAYMENT_PROOF_SUBMITTED` event mapping; the existing `REJECTED → AWAITING_PAYMENT` method-selection path remains valid. This is a production state-machine correction, not a test bypass.
- The P13 financial integration helper attempted the protected `REFUND_PENDING` system transition using a merchant caller. It now receives the seeded platform-admin caller for that system-only step; buyer and merchant steps retain their own callers. Test return reasons were changed from unsupported `DAMAGED` to the supported `PRODUCT_NOT_AS_DESCRIBED` category; damage remains represented by the descriptive details/inspection condition. The reconciliation-versioning test now inserts its second organization before creating tenant-scoped reconciliation runs. A refund-limit assertion now matches the actual error contract.
- These source/test changes have not been run locally or in CI. They remain UNVERIFIED until one consolidated exact-head campaign. No financial invariants, authorization checks or tenant guards were relaxed.
- Prior grouped commits: `b53b99abc4a00cfa7773a9b5a5be61558fc384f6`, `02c7133d78cf9e63334ab945f90ecc3459978ea3`, `98a3337737c9a9f88750b2c15e945bc00c255ebd`.
- PR #170 remains OPEN / DRAFT / UNMERGED. PR #138 and its preservation branch remain identical at `81f30f5c30654b233ef373c15fd3f2cb867aba01`. No reviewers or staging/production operations.


## P4 HTTP authorization harness wiring — 27 November 2026

- The P4 HTTP integration log recorded two deterministic Nest harness exceptions: `PilotControlService` attempted `identity.getOrg` and `merchant.getStore`, but its manually supplied `design:paramtypes` listed only the original three constructor dependencies. The production constructor now requires both `IdentityService` and `MerchantService`. Updated the test metadata and registered real read-only service instances backed by the same disposable PostgreSQL DatabaseService; only their unrelated collaborators are inert because `getOrg`/`getStore` do not use them.
- This explains the missing `getOrg`/ `getStore` errors in P4. Other `withActorContext` failures in the same harness still require verification; the P4 suite remains a known unresolved CI cluster until a rerun.
- No production HTTP authorization or permission behavior was changed. No mocks were added for the service methods under test.
- Current head before this batch: `41ae36d1b3a96768d0c86baf807052bb740beb97`; latest grouped payment-state-machine commit: `41ae36d1b3a96768d0c86baf807052bb740beb97`.
- PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 remains preserved and unmerged. No reviewers or deployment/staging actions.


## CI #1694 failure analysis — grouped integration follow-up — 27 November 2026

- Exact tested code head `88e6b4943491192920e2e17b7dea566a76a3635b`; run #1694 / `45982465536` completed FAILURE. Passed: Lint & Typecheck, Mobile Flutter, Migration Full Apply, Web/Admin Tests, Boundary Lint E6, and both Vercel previews. Failed: API Unit/Coverage and API Integration. Container/build/contract/k6/staging-release jobs were skipped. No merge or deployment occurred.
- Integration failure clusters and grouped corrections in this batch:
  - M73-C fixture now implements checkout's required `validateCheckoutSelection` collaborator in addition to driver eligibility.
  - P12 same-key refund retries are intentionally idempotent for all callers; assert five successful responses and one DB row. The settlement service retry is also idempotent, so the unique-index test now attempts a direct duplicate SQL insert.
  - P13 orphan-refund recovery now uses the actual payment currency. System-only `REFUND_PENDING` transitions use the seeded admin caller; the expiry-race test updates the returned order ID rather than its payment ID; bigint assertions normalize to numbers.
  - P13-returns idempotent escalation expectation now matches the service's null return. Phase 1 FSM setup clears the prior active cart and selects the sub-order for storeA, preserving tenant authorization. P311 TC-03 now seeds the required primary settlement row.
  - P3 and P4 test harnesses now print exception stacks so remaining TypeErrors/HTTP 500s can be fixed at the actual dependency boundary.
- These are fixture/assertion/debugging changes; no financial invariants, tenant authorization, or FSM rules were weakened. They remain UNVERIFIED until consolidated exact-head CI.
- PR #170 remains OPEN / DRAFT / UNMERGED. PR #138 remains protected and unmerged. No reviewers required. No staging/production writes, migrations, grants/RLS changes, provider calls, worker activation, Render mutations, deployments, restarts or releases.


## CI #1694 unit-test follow-up — 27 November 2026

- The exact-head run #1694 (`45982465536`) failed API Unit/Coverage. Grouped test-only corrections in this batch:
  - P418 signing test now returns the row for the alert-claim UPDATE, allowing the test to reach the HMAC failure path and verify FAILED rather than prematurely observing UNKNOWN.
  - Shipping tenant-context tests now provide the worker's actor-context database collaborator before asserting a tenant mismatch.
  - Catalog P2 transaction mock now exposes relational query methods used by the service. SKU search mock now honors the ACTIVE-only predicate instead of returning a PUBLISHED-only row regardless of the DB filter.
  - Catalog ownership/read and inventory tests now reflect the actual scoped call sequence; the offer compare-and-set test compares the serialized timestamp value rather than Date object identity. Controller/publication tests assert membership checks occur without pinning a brittle internal call count.
- The preceding integration batch corrected M73-C checkout collaborator, P12 idempotency/unique-index expectations, P13 financial caller/currency/race fixtures, P13 returns null contract, Phase 1 cart isolation, P311 primary settlement prerequisite, and added P3/P4 stack diagnostics.
- These are test harness/expectation corrections only; production tenant authorization, inventory safeguards, financial transitions and publication rules remain unchanged. All remain UNVERIFIED until consolidated exact-head CI.
- Current branch before this batch: `bfe51c442902bcacfbe3ad3e760c8b225729b5f5`. Keep PR #170 OPEN / DRAFT / UNMERGED and PR #138 protected/unmerged. No reviewers, staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, deployments, restarts or releases.


## Phase 1 FSM cart-isolation ordering correction — 27 November 2026

- Follow-up review caught an ordering mistake in the Phase 1 test fixture: the active cart was being cleared after the new storeA item was added. Moved cleanup/conversion before `cartService.addItem`, then the FSM checkout selects the storeA sub-order. This is test-only isolation and does not change production authorization.
- Previous exact-head validation: run #1694 (`45982465536`) failed API Unit/Coverage and API Integration; passed Lint & Typecheck, Flutter, Migration Full Apply, Web/Admin, Boundary Lint E6, and both Vercel previews. The follow-up grouped commits address the observed test harness and financial fixture failures. The next consolidated run will be the validation gate for current head.
- Current code head before this correction: `feaa9a1dee2c902b2c62c52f915b599fce527e88`. PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 remains protected and unmerged. No reviewers or staging/production operations.


## CI #1697 typecheck correction — 27 November 2026

- Run #1697 (`45985542987`) on head `5d3fdcf9e0d91ca59f5996c283e9d7f90f04ce64` stopped at API typecheck before Unit/Coverage or Integration ran. Mobile Flutter passed; downstream gates were skipped. Typecheck reported only two errors from the newest test-harness batch: an index-signature property access in the SKU-search mock and a test-scoped alert ID referenced from a shared P418 mock.
- Corrected the search mock to use bracket access and made the P418 mock derive the returned row ID from the insert/update query parameters. No production code changed. Next push-triggered CI is required; run #1697 does not validate the integration/unit changes.
- PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 remains preserved and unmerged. No reviewers or staging/production actions.


## CI #1698 focused failure follow-up — 27 November 2026

- Run #1698 (`45985851063`) on head `8410dfb91e2a9f663d4735e6e74cc7de2a048583` passed Lint & Typecheck, Flutter, Migration Full Apply, Web/Admin, and Boundary Lint E6; API Unit/Coverage and API Integration failed. Downstream build/contract/staging/k6 jobs were skipped.
- Exact remaining failures and grouped corrections:
  - P4 HTTP 500s traced to `TenantDatabaseContextInterceptor` being attached to `ReturnsController` but omitted from the Vitest module's explicit constructor metadata/providers. Register the real interceptor with the real DatabaseService; do not bypass tenant context.
  - P3 moderation race TypeError traced to the test Drizzle schema omitting `storeMembers`, although the test seeded that table and production tenant-scope queries it. Include the table in the test schema.
  - P311 concurrent post is idempotent: both callers receive the same posted adjustment. Assert two successful retries and one primary settlement row, rather than expecting one caller to fail.
  - M73-B create/cancel mutex tests seeded `next_reconciliation_at` at the application wall-clock instant, which can still be ahead of PostgreSQL `NOW()`. Seed a safely-past timestamp to make both independent claim queries deterministic.
  - P13 FIN-DSH-28 now asserts the independent order update affected exactly one row, making any remaining RLS/identifier issue explicit rather than silently ignored.
  - Inventory scope assertion reflects two org membership checks and two store membership checks in the nested guard path.
- No production authorization, financial, reconciliation or tenant invariants are weakened. All changes remain UNVERIFIED until the next consolidated exact-head CI.
- PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 remains protected and unmerged. No reviewers, staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, deployments, restarts or releases.


## CI #1699 investigation refinement — 27 November 2026

- Run #1699 (`45987890950`) passed Lint & Typecheck, Flutter, Migration Full Apply, Web/Admin and E6. Unit/Coverage failed five assertions; Integration failed two assertions. No build/contract/k6/staging-release downstream job ran.
- M73-B.3.4 mutex tests failed at the 5-second test timeout, not an assertion. Replaced the brittle SQL-execution barrier (which held a claim transaction open) with a deterministic barrier at the worker actor-context boundary: first cycle holds after setting its process-local running flag but before claiming; the opposite cycle must complete. Both tests get a 30-second allowance and the barrier releases in `finally` to prevent leaked transactions.
- P311 TC-03: service explicitly supports idempotent replay after POSTED, so both callers must fulfill. The previous failure was the assertion counting both primary settlement and adjustment ledger row as if only one row should exist. Now assert exactly one adjustment ledger row keyed to the adjustment and exactly one non-adjustment primary row.
- Inventory active warehouse access calls the store-membership spy once; restore the correct one-call assertion. Organization membership is separately asserted.
- P13 FIN-DSH-28 remains the sole unresolved integration assertion. The independent update reported rowCount=1 but the final row remained PAYMENT_PENDING. The next fixture revision verifies the returned order ID equals the intended sub-order and that a fresh pool query sees ACCEPTED immediately after the independent update, before expiry continues. If that check passes but the final row changes back, investigate service transaction/trigger behavior; do not weaken the conditional update.
- Current PR #170 stays OPEN / DRAFT / UNMERGED; PR #138 stays protected/unmerged. No reviewers, no staging/production operations, migrations, RLS/grant changes, provider calls, worker activation, deployments, restarts or releases. Current corrections are unverified until a consolidated exact-head run.


## CI #1700 result and P13 expiry correction — 27 November 2026

- Run #1700 (`46033444622`) on head `82b5d29c099241324fb7a30044060f93d80f74aa`: Lint & Typecheck, Flutter, Boundary Lint E6, Web/Admin, and Migration Full Apply passed. Unit/Coverage and Integration each failed only FIN-DSH-28 in `p13-financial-dispute.postgres.spec.ts`. All other previously failing unit/integration areas passed, including M73-B mutex separation, P311 idempotent adjustment posting, inventory tenant scope, P4, P3 and financial fixtures. Downstream build/contract/k6/staging-release jobs skipped.
- Root cause refinement: `expirePayment` performed a status read before a conditional UPDATE. The read was redundant and introduced a stale-read window. Production now attempts the single atomic `UPDATE orders ... WHERE status='PAYMENT_PENDING' RETURNING id` directly and appends cancellation history only when that UPDATE returns a row. This preserves the payment-expiry invariant and closes the read/write gap.
- FIN-DSH-28 test is now deterministic: it commits an order transition to ACCEPTED before expiry attempts its conditional update, then verifies payment expiry does not overwrite the order or append cancellation history. The test title reflects this exact ordering; no false claim of a controlled mid-transaction race.
- Current head before this correction: `82b5d29c099241324fb7a30044060f93d80f74aa`. New code/test changes are not yet CI-verified. PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 remains protected and unmerged. No reviewers, no staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, deployments, restarts or releases.


## CI #1701 FIN-DSH-28 fixture correction — 27 November 2026

- Run #1701 (`46035005436`) on head `70b67f6158b1355b01986e472d66483452ce6992`: lint/typecheck, Flutter, E6, Web/Admin, and Migration Full Apply passed. Unit/Coverage failed one FIN-DSH-28 assertion; integration result was still running at the time of this note.
- The remaining unit failure showed the test's payment retained `CASH_ON_DELIVERY` from `createDeliveredOrder`. Production correctly returns early for COD payments, so the test never exercised expiration and payment stayed AWAITING_PAYMENT. Correct the fixture to `BANK_TRANSFER` when resetting payment status to AWAITING_PAYMENT. This is a test setup correction; production COD protection remains intact.
- Production expiry now uses the atomic conditional order UPDATE and writes cancellation history only if a PAYMENT_PENDING row was actually transitioned. Current test fixture and implementation require a new exact-head validation run.
- PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 remains protected and unmerged. No reviewers, no staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, deployments, restarts or releases.


## CI #1702 runtime smoke finding — notification/realtime import cycle — 27 November 2026

- Run #1702 (`46036124557`) passed Lint & Typecheck, Flutter, Unit/Coverage, Integration, Web/Admin, Migration Full Apply, E6, Contract/Codegen, and Build. Container Build & Smoke failed at API startup with `ReferenceError: Cannot access 'NotificationsService' before initialization` from compiled `notifications.controller.js`.
- Root cause is the static import cycle: NotificationsService imports RealtimeGateway; RealtimeGateway imports OrdersModule; OrdersModule imports NotificationsModule and OrdersService imports NotificationsService. This makes the controller's service reference execute while NotificationsService is still initializing.
- Break the runtime cycle with a narrow notification realtime port/token. NotificationsService now injects the interface via `NOTIFICATION_REALTIME_EMITTER` without importing RealtimeGateway; RealtimeModule binds that token to its existing RealtimeGateway using `useExisting` and exports it. IN_APP persistence and live emit behavior remain intact.
- This grouped code change is UNVERIFIED until exact-head CI, especially container startup and health checks, pass. No merge/deploy/staging operation.
- PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 remains protected/unmerged. No reviewers; no staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, deployments, restarts or releases.


## CI #1703 container smoke follow-up — second circular barrel import — 27 November 2026

- Run #1703 (`46038700205`) passed Lint/Typecheck, Flutter, Unit/Coverage, Integration, Web/Admin, Migration Full Apply, E6, Contract/Codegen and Build. Container startup progressed past the NotificationsService cycle but failed on a second runtime cycle: `ReferenceError: Cannot access '_ordersservice' before initialization` at `modules/orders/index.js`, imported by `shipping/carrier-webhook-routing.js`.
- Root cause: `carrier-webhook-routing.ts` imports `OrdersService` through the `../orders/index` barrel. That barrel eagerly re-exports OrdersModule, which imports ShippingModule, which imports CarrierWebhookRoutingService, creating the class initialization cycle. Change only this type/provider import to the direct `../orders/orders.service` module path, bypassing the OrdersModule barrel. Existing `forwardRef(() => OrdersService)` injection remains in place.
- The previous NotificationsService → RealtimeGateway cycle has been removed using the notification realtime port. The current direct-import correction is not yet verified; rerun exact-head CI and require the container health endpoints to pass.
- PR #170 remains OPEN / DRAFT / UNMERGED; PR #138 remains protected/unmerged. No reviewers, staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, deployments, restarts or releases.


## CI #1704 runtime smoke follow-up — realtime gateway barrel import — 27 November 2026

- Exact PR head `2a98fdd33b1645848df674466af4b64f5388c878`; CI run #1704 (`46041178822`). Lint & Typecheck, Flutter, API Unit/Coverage, API Integration, Web/Admin, Migration Full Apply, E6 Boundary Lint, Contract/Codegen and Build all PASSED. Both Vercel preview checks are SUCCESS. Only Container Build & Smoke failed during API module initialization; k6 and staging-release were skipped.
- Container log: `ReferenceError: Cannot access '_orderrealtimeaccessservice' before initialization` from `modules/orders/index.js`, reached via `modules/realtime/realtime.gateway.js`. This is the same barrel-export cycle pattern already fixed for CarrierWebhookRoutingService. RealtimeGateway imported OrderRealtimeAccessService through `../orders/index`; the barrel eagerly re-exports OrdersModule, which imports ShippingModule and brings the gateway path back into initialization.
- Corrected the gateway to import `OrderRealtimeAccessService` directly from `../orders/order-realtime-access.service`. Constructor injection and the existing authorization checks remain unchanged; this only bypasses the eager barrel re-export. No production business logic or tenant policy changed.
- Current correction is not yet verified. Run one consolidated exact-head CI after source-level cycle review; require Container Build & Smoke health checks to pass. Do not rerun Vercel previews unnecessarily.
- PR #170 remains OPEN / DRAFT / UNMERGED against `develop` at `118174a644a197d72a033c22f0ee5af430617f44`. PR #138 remains OPEN / DRAFT / UNMERGED and preserved at source/preservation SHA `81f30f5c30654b233ef373c15fd3f2cb867aba01`; never merge it wholesale. No reviewers. No staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, Render changes, deployments, restarts or releases.


## CI #1705 runtime smoke follow-up — IdentityModule barrel cycle — 27 November 2026

- Exact-head run #1705 (`46043968375`) on `85b3099df844e83a1c5a1a941fbf913817fcc3cd`: Lint/Typecheck, Flutter, API Unit/Coverage (312 passed, 6 skipped), API Integration, Web/Admin, Migration Full Apply, E6 Boundary Lint, Contract/Codegen and Build all PASSED. Container Build & Smoke failed at module initialization with `ReferenceError: Cannot access 'IdentityModule' before initialization` from `identity/index.js`, imported by `shipping.module.js`. k6/staging release were skipped.
- Root cause is the eager barrel-export pattern: ShippingModule imports IdentityModule through `../identity/index`, which also re-exports IdentityService and evaluates the barrel while the Nest module graph is loading. The correction uses direct module/service file imports across the affected startup graph: ShippingModule → IdentityModule/MerchantModule, RealtimeModule → OrdersModule/MerchantModule, RealtimeGateway → MerchantService, and CarrierWebhookRoutingService → MerchantService. Existing direct imports for OrdersService and OrderRealtimeAccessService remain. This removes barrel side effects without changing providers, constructor injection, route authorization, or tenant policy.
- This grouped import-graph correction is UNVERIFIED until exact-head CI confirms container startup and liveness/readiness. All non-container checks passed on #1705; do not repeat CI per file.
- PR #170 remains OPEN / DRAFT / UNMERGED against `develop` at `118174a644a197d72a033c22f0ee5af430617f44`. PR #138 remains OPEN / DRAFT / UNMERGED and protected at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; never merge wholesale. No reviewers, staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, Render changes, deployments, restarts or releases.


## CI #1706 runtime smoke follow-up — deferred IdentityModule reference — 27 November 2026

- Exact-head run #1706 (`46046356695`) on `92faf963dff173e9f9a85a32bedbe14ab2f4b918`: Lint/Typecheck, Flutter, Unit/Coverage (312 passed, 6 skipped), Integration, Web/Admin, Migration Full Apply, E6, Contract/Codegen and Build all PASSED. Container Build & Smoke failed during startup with `ReferenceError: Cannot access 'IdentityModule' before initialization` while OrdersModule loaded ShippingModule.
- The direct-import cleanup removed barrel re-exports but confirmed a module initialization cycle remains between the Orders → Shipping startup path and Identity's module graph. ShippingModule retains the real IdentityModule dependency and now wraps it in Nest's `forwardRef(() => IdentityModule)`, deferring resolution until the module graph is assembled. No provider was removed, mocked, or bypassed; IdentityService remains the production dependency for organization lookups.
- This module-reference correction is UNVERIFIED until exact-head CI passes Container Build & Smoke and both liveness/readiness checks. All other gates passed on #1706. Avoid per-file CI retries.
- PR #170 remains OPEN / DRAFT / UNMERGED against `develop` at `118174a644a197d72a033c22f0ee5af430617f44`. PR #138 remains OPEN / DRAFT / UNMERGED and protected at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; never merge wholesale. No reviewers, staging/production writes, migrations, RLS/grant changes, provider calls, worker activation, Render changes, deployments, restarts or releases.


## CI #1707 — full validation passed — 27 November 2026

- Tested implementation head: `5ba67eb00810d4419b0dfb901596a1eb948b8595`; workflow run #1707 / `46048745793` completed with all mandatory jobs SUCCESS: Lint & Typecheck, Flutter, Migration Full Apply, E6 Boundary Lint, API Unit/Coverage, API Integration, Web/Admin, Build, Contract/Codegen, and Container Build & Smoke.
- API Unit/Coverage passed 312 test files; 6 tests were skipped. API Integration passed. No remaining API test failures.
- Container Build & Smoke passed. API container remained running; `/v1/healthz` returned `{"status":"ok"}`; `/v1/readyz` returned `{"status":"ok"}` with PostgreSQL and Redis both `up`. The IdentityModule deferred reference resolved the final observed startup cycle.
- Vercel Web and Admin status checks are SUCCESS. k6 Smoke Test and Trigger Staging Release were SKIPPED by workflow conditions; no staging deployment or release was performed.
- PR #170 metadata at validation: OPEN / DRAFT / UNMERGED, 638 changed files, 167 commits, base `develop` at `118174a644a197d72a033c22f0ee5af430617f44`, mergeable=true, no requested reviewers. The current PR branch may receive this documentation-only checkpoint; the tested code SHA remains `5ba67eb00810d4419b0dfb901596a1eb948b8595`.
- PR #138 remains OPEN / DRAFT / UNMERGED. Source branch `remediation/phase-0-1-tenant-security` and preservation branch `preservation/pr138-remediation-2026-11-25` were rechecked and are identical at `81f30f5c30654b233ef373c15fd3f2cb867aba01`. Keep this source protected; never merge PR #138 wholesale.
- No staging/production DB writes, migrations, RLS/grant changes, provider calls, worker activation, Render changes, deployment, restart or release occurred. Keep PR #170 draft/unmerged until the user separately authorizes the staging-release/migration step; passing CI and GitHub mergeability do not provide that authorization.
- This checkpoint is documentation-only and uses `[skip ci]`; no redundant code CI should be launched for this note.


## Latest continuation — PR #171 merged; PR #172 implementation prepared (27 November 2026)

- PR #171 was merged into `develop` at `f37ebaf97e2ce6330e69ded9b41d58c7229f4c40`. Exact head `9202bfac403e0bb8480b6b1fe90f06d4055d8845` passed all 10 mandatory jobs in CI #1710 (run `46056460442`), including API unit/coverage, PostgreSQL integration, migration full apply, E6, build and container smoke. k6 and staging release were skipped.
- PR #138 remains OPEN / DRAFT / UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; source and preservation refs remain identical. Never merge PR #138 wholesale or rewrite its refs.
- [PR #172](https://github.com/nabeel2323/scs-platform/pull/172) is MERGED into `develop` at `825f19b9214af97d34b4abdea1ff104325104361`. Its implementation head was `a3a0d1199a08e62f6382c710006aa3e794d862ca`.
- PR #172 implementation batch now includes: (1) carrier webhook retries fail closed whenever credential_id is absent, even if shipment_id is already linked; (2) migration 0077 detaches legacy uncredentialed shipment links for manual review without changing processed/processed_at, with a PostgreSQL integration test; (3) migration 0074 preflights dangling, cross-scope, non-monotonic, branching and duplicate-version history before rewriting pointers, with PostgreSQL tests proving valid three-version chain conversion and rollback on invalid history; (4) PaymentProofCleanupWorker is registered but only schedules when PAYMENT_PROOF_CLEANUP_WORKER_ENABLED=true, with bounded interval, overlap protection and unit tests. The cleanup service continues checking all payment references before object deletion and uses existing leases/backoff.
- Exact-head CI #1713 (run `46062206421`, attempt 2) passed all 10 mandatory jobs for PR #172, including unit/coverage, PostgreSQL integration, migration full apply, E6, build and container smoke. The initial container-smoke attempt encountered a transient PostgreSQL shutdown during disposable-service setup; only that failed job was rerun, and it passed. k6 and staging-release jobs were skipped. No staging/production migrations, database writes, worker activation, provider calls, Render changes, deployments, restarts or releases occurred.
- G-002 remains IN PROGRESS / NOT VERIFIED overall. Previously confirmed protected read-only migration identity was postgres with BYPASSRLS, CREATEROLE and CREATEDB; latest historical API runtime evidence was also postgres with BYPASSRLS and TLS disabled. Migration TLS has not been confirmed. Do not enable RLS or deploy fail-closed guards until least-privilege role ownership/ACL and TLS transition are separately prepared and authorized.
- G-001 independent security review remains PARTIAL; G-007 buyer journey/order-detail UAT remains pending. No reviewers are required. Keep PR #138 protected and batch related changes to avoid redundant CI.


## Latest continuation — PR #173 carrier provider binding and CI correction (28 November 2026)

- PR #173 targets `develop` and contains the G-002 carrier-configuration provider-binding fix. The source requires provider-scoped configuration lookup, checks that the linked credential is active and matches both organization and provider, rejects mismatched credential/provider pairs on creation, and makes the Aramex adapter request only the Aramex configuration.
- Exact PR head `5acd0d5822f947a08524527e48eb531c1b778378` ran CI #1716 (`46069073203`). Lint/typecheck, mobile, PostgreSQL integration, E6, Web/Admin and full migration apply passed. API Unit/Coverage failed one stale assertion in `shipping-tenant-context.spec.ts`: the Aramex provider now correctly calls `resolveForStore(orgId, storeId, 'aramex')`, while the test expected only two arguments.
- Corrected all three legacy call/expectation sites in that unit spec. Fix commit: `bb2b7edc4d045d25daf3c8de1e7b07f818c74303`. This is test-only; provider/tenant validation remains unchanged. The correction is **NOT YET VERIFIED** by a new exact-head CI run.
- PR #173 branch compares 3 commits ahead / 0 behind `develop` at base `bb39cb6488acd958a6079b60c2da4a2cfdbcab28`. PR remains OPEN / DRAFT / UNMERGED. Do not merge until a consolidated exact-head CI passes.
- PR #138 remains OPEN / DRAFT / UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its preservation branch is identical. Never merge or rewrite either ref.
- No reviewers, no per-fix CI, and no Vercel retry for the admin build-rate-limit status. No staging/production DB writes or migrations, RLS/grant/default-ACL changes, provider calls, worker activation, Render mutations, deployments, restarts or releases.


## 28 November 2026 — PR #173 integration CI triage

- CI #1717 (46074130374) on code/test head bb2b7edc4d045d25daf3c8de1e7b07f818c74303 passed lint/typecheck, Mobile, Web/Admin, E6, API Unit/Coverage and Migration Full Apply. API Integration had one failure in cross-instance-throttling.spec.ts: the test asserted that the last Promise.all input had the threshold-crossing count, which is invalid because Promise.all preserves input order, not Redis execution order.
- Reviewed the atomic Redis Lua script and corrected the test to assert the maximum observed count is exactly limit + 1, with at least one blocked result. This checks the intended atomic behavior without depending on scheduling.
- Test-only correction commit: 442d993e569eb77c435256ac0300c322600bb9d8. It is NOT YET VERIFIED. Continue grouped source review and run one consolidated exact-head CI only after the batch is complete.
- PR #173 remains OPEN / DRAFT / UNMERGED. PR #138 and its preservation branch remain identical at 81f30f5c30654b233ef373c15fd3f2cb867aba01; never merge PR #138 wholesale. No reviewers, extra Vercel builds, or staging/production operations.


## PR #173 merged — 28 November 2026

- PR #173 (G-002 carrier provider-binding integrity) was merged into `develop` at merge commit `6ba7e575648bdffeacf12050bc5e040d72c73853`. Exact PR head `545f0015f1b5b0a44ad583bbeb0df2e27ae138f4` passed all 10 mandatory CI jobs in CI #1720 (run `46077477944`): Lint & Typecheck, Mobile, API Unit/Coverage, API Integration, Web/Admin, Migration Full Apply, E6 Boundary Lint, Contract/Codegen, Build, and Container Build & Smoke. k6 Smoke Test and Trigger Staging Release were skipped; no staging release was performed.
- Implementation constrains carrier configuration lookup by requested provider, requires the credential to be active and match both organization and provider, rejects mismatched credential-provider assignments, and makes the Aramex adapter request only Aramex configuration. No migration was introduced.
- The CI correction replaced an invalid Promise.all completion-order assumption in the Redis throttling test with assertions on maximum observed atomic counter and at least one blocked request. This test-only correction was included in the exact validated head.
- PR #138 remains OPEN / DRAFT / UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its preservation branch remains identical. Never merge PR #138 wholesale or rewrite either ref.
- Next work: continue G-002 source-level raw SQL/function/trigger/partition inventory, ownership-predicate/FK crosswalk, and worker/bootstrap/CLI/audit/realtime actor-context audit. Continue preparing the least-privilege API/migration role and verified TLS transition. Historical API runtime evidence reports `postgres` with BYPASSRLS and TLS disabled; do not enable RLS or deploy the fail-closed runtime guard until role ownership/ACL and TLS are reconciled and separately authorized.
- No staging/production DB writes or migrations, RLS/grant/default-ACL changes, provider calls, worker activation, Render changes, deployments, restarts or releases occurred. No reviewers were requested. Documentation checkpoint only; use `[skip ci]`.


## 28 November 2026 — G-002 bootstrap CLI database boundary follow-up

- Source review found the break-glass `bootstrap-issue-token.ts` CLI used a standalone PostgreSQL client without verified TLS enforcement, runtime role/ownership validation, or transaction-local operator actor context. This bypassed the safeguards already present in the API and migration runner.
- New bounded branch `remediation/bootstrap-cli-db-identity-context-2026-11-28` adds verified TLS (system trust store or explicit `PGSSLROOTCERT`) for staging/production, checks the exact issuing session for session/effective-role equality, superuser/BYPASSRLS/CREATEROLE/CREATEDB and public ownership, and sets a transaction-local `bootstrap` operator context before reading or writing bootstrap state. Failed connection attempts are closed safely.
- Added disposable-PostgreSQL regression coverage for production-like TLS fail-closed behavior and a trigger-based assertion that the audit insert sees the bootstrap operator context. The test-only trigger/function is created and removed inside the disposable test database; no production migration or database object is added.
- A targeted scan of migrations 0064–0077 found no CREATE FUNCTION/PROCEDURE/TRIGGER/RULE or PARTITION BY declarations. Explicit FK references in this range include device-trust user/session links, carrier credential linkage, and payment-proof upload-intent linkage. This supplements (but does not replace) the earlier 75-migration inventory.
- Superseded: PR #174 was subsequently verified on exact head and merged; see the merged checkpoint below.
- No staging/production DB writes or migrations, RLS/grant/default-ACL changes, provider calls, worker activation, Render changes, deployments, restarts or releases occurred. PR #138 remains protected and unmerged.


Superseded: PR #174 is merged into develop; see the exact-head CI and merge checkpoint below.


## PR #174 merged — 28 November 2026

- PR #174 (G-002 bootstrap CLI database identity and actor context) merged into `develop` at `4c5c755571385b346902c74c9f4f0578f48d9433`. Exact PR head `96c0276a7cd68a2125197d85d16b8e739d9cd5ef`; base was `57130a37a27a4d960f396b985c599274b91caa9e`.
- Exact-head GitHub Actions CI #1722 (run `46080913174`) completed successfully. All 10 mandatory jobs passed: Lint & Typecheck, Mobile, Migration Full Apply, E6 Boundary Lint, Web/Admin Tests, Integration Tests, Unit/Coverage, Container Build & Smoke, Build, and Contract/Codegen. k6 Smoke Test and Trigger Staging Release were skipped.
- Two external Vercel preview status contexts reported build-rate-limit failures; these are provider preview-build failures, not failures in the mandatory GitHub Actions test/build campaign. No preview deployment was triggered by this merge.
- The CLI now enforces verified TLS for staging/production, checks the exact database session/effective identity and unsafe privileges/ownership, and sets transaction-local bootstrap actor context before bootstrap-state reads/writes. Disposable PostgreSQL regression tests cover TLS fail-closed behavior and audit-trigger actor attribution.
- PR #138 remains OPEN / DRAFT / UNMERGED. Preserve its implementation and preservation branch; never merge it wholesale or rewrite either ref.
- G-002 is still IN PROGRESS overall: this bounded CLI fix does not authorize changes to runtime/migration roles, grants/default ACLs, RLS, or TLS environment. Continue the source inventory, ownership/FK crosswalk, worker/realtime/audit actor-context review, and prepare the least-privilege role/TLS transition as a separately reviewed and authorized step.
- No staging/production DB writes or migrations, grants/default-ACL changes, RLS enablement, provider calls, worker activation, Render changes, deployments, restarts or releases occurred. No reviewers were requested.


## G-002 source-audit continuation — 28 November 2026

- Reviewed the deployed API startup gate in `DatabaseService.onModuleInit`: production-like API startup already requires verified TLS and rejects missing identity, session/effective role mismatch, superuser, BYPASSRLS, CREATEROLE, CREATEDB, and ownership of public tables/schema. This is an API-pool check, not proof that the separate migration runner uses the same identity.
- Re-reviewed `apps/api/infra/drizzle/migrate-pg.ts` and `migration-identity.ts`: the migration runner still treats identity capture as diagnostic/non-fatal; it only configures verified TLS when `PGSSLROOTCERT` is explicitly supplied, otherwise node-postgres TLS is not forced. It also applies migrations through a direct PoolClient without transaction-local actor context. This remains a gated migration-role/TLS/ownership design item; do not make it fail-closed or change its privileges/TLS configuration until the migration principal and target DB ownership/ACL have been reconciled and the transition is separately authorized.
- Realtime review: WebSocket store/order room authorization wraps its DB work in `withSocketActor` using the authenticated JWT subject/role/org; room joins fail closed. Worker lease operations use `actorKind: worker` and stable process holder ID. The manual `forceExpire` recovery path uses an explicit `system` actor context, consistent with its operator-only runbook scope. No source change was made from this review.
- Next bounded audit: finish repository-wide raw PostgreSQL client/Pool callsite inventory, map migration-created ownership and FK references to runtime principals, and test the remaining realtime/worker actor-context boundaries. Keep runtime/migration role transition, grants/default ACLs, RLS and staging audit behind their existing authorization gates.


## G-002 raw database access and worker-context inventory — 28 November 2026

Scope reviewed: production API database startup, migration/seed/reset CLIs, manual staging bootstrap scripts, local Docker database utilities, worker entrypoints, audit writes and realtime room authorization. This is a source review only; no database connection, migration, seed, reset, provider call, worker activation or deployment was performed.

### Direct PostgreSQL entrypoints

- `apps/api/infra/drizzle/migrate-pg.ts`: standalone `PoolClient` migration runner. Identity metadata is diagnostic/non-fatal; verified TLS is configured only when `PGSSLROOTCERT` is present; no transaction-local operator actor context is established. This remains the highest-priority migration-boundary gap. Do not change runtime role, migration role, grants/default ACLs or TLS rollout until the actual migration principal, object ownership and target-environment TLS requirements have been reconciled.
- `apps/api/infra/drizzle/seed-pg.ts` and `seed-catalog.ts`: standalone pools; both establish a transaction-local `system` actor context for their seed transactions, but both treat `PGSSLROOTCERT` as optional and neither performs the production API's full session/effective role and ownership check nor an explicit environment/database target allowlist. Catalog seed defaults to the `production` profile. Treat as potentially mutating entrypoints; never invoke during audit. Design explicit environment/target/identity gates as a separate compatibility-reviewed change.
- `apps/api/infra/drizzle/reset-pg.ts`: standalone `Client`; requires a CA and verified TLS, restricts environment to development/test/staging, restricts dev/test to local hosts, checks exact target database, requires `DROP:<environment>:<database>`, and requires an additional exact staging approval. It does not establish operator actor context or validate session/effective role capabilities. The reset was not run.
- Manual staging bootstrap scripts (`bootstrap-staging-merchant.ts`, `-platform.ts`, `-rbac.ts`, `-staff.ts`, `-store.ts`) require `PGSSLROOTCERT` and verified TLS, use the shared explicit staging + exact database + confirmation + separate approval guard, and establish transaction-local `bootstrap` actor context before writes. The guard currently validates `current_database()` and `current_user`, but not `session_user`, role flags, ownership or `pg_stat_ssl` independently. This is a narrower manual-staging control, not a substitute for the API/migration identity gate.
- `verify-staging-bootstrap-target.ts` is read-only preflight and uses the same staging guard with verified TLS.
- `apps/api/src/scripts/bootstrap-issue-token.ts` was addressed by merged PR #174: verified TLS, exact connection identity/privilege/ownership checks and transaction-local bootstrap actor context.
- `apps/api/src/scripts/seed.ts`, `infra/drizzle/migrate.ts` and `infra/drizzle/reset.ts` use fixed local Docker container/user/database via `docker exec psql`, not arbitrary `DATABASE_URL`. They are local utilities; keep their use limited to disposable/local DBs.
- `infra/catalog-import-cli.ts` only reads/writes XLSX files and does not connect to PostgreSQL. `infra/pg-proxy.ts` is a local development proxy.

### Runtime actor-context coverage

- Worker DB work reviewed in `auto-complete.worker.ts`, `return-expiration.worker.ts`, `shipping-carrier.worker.ts`, and payment proof cleanup (`PaymentProofCleanupWorker` / `PaymentsService.cleanupStaleProofUploads`) uses `actorKind: worker` with a worker-specific ID around DB operations. Auto-complete claim/process/release calls are scoped by `withActorContext`; payment cleanup wraps claim, reference checks, and state transitions in worker context.
- `WorkerLeaseService` uses `actorKind: worker` for lease operations; the manual force-expire operation uses explicit `system` context. `worker-count-monitor.ts` has no direct SQL client.
- Audit service writes use `actorKind: audit`; the deferred response-finish middleware wraps its deferred write explicitly. Realtime store/order room authorization uses `withSocketActor` derived from authenticated socket identity and fails closed on authorization errors.
- No worker/realtime/audit code change was required by this bounded review.

### Migration observations

- Repository currently contains 77 numbered SQL migrations (0001–0077).
- Migration 0076 explicitly revokes table/sequence privileges from Supabase `anon` and `authenticated` roles and alters default privileges for the migration's `current_user`. Its comments state that server-only `service_role` and the configured API database role are untouched; it does not enable RLS. Treat its default-ACL scope as migration-principal-dependent and include it in the ownership/default-privilege crosswalk; do not replay or modify it as part of this audit.
- Migration 0077 is a bounded DML quarantine of carrier webhook rows missing credential binding; it detaches the shipment link and preserves processed state.
- Previously completed targeted review of migrations 0064–0077 found no CREATE FUNCTION/PROCEDURE/TRIGGER/RULE or PARTITION BY declarations in that range. This does not establish that the full 0001–0077 set has no such objects; the full migration DDL/FK/ownership crosswalk remains open.

### CI and protected remediation work

- PR #174 merge commit `4c5c755571385b346902c74c9f4f0578f48d9433` has CI run #1723 (`46085878528`) in progress at this checkpoint. Mobile, Lint/Typecheck, Web/Admin, Migration Full Apply and Boundary Lint had succeeded; Integration Tests and Unit/Coverage were still running. This push CI is on the merge commit; the following documentation-only `[skip ci]` commits are not part of that run.
- PR #138 remains OPEN / DRAFT / UNMERGED at exact head `81f30f5c30654b233ef373c15fd3f2cb867aba01`. Its preservation branch remains present. Never merge it wholesale or rewrite either ref.
- Next: complete the full 0001–0077 migration DDL/FK/ownership/default-ACL crosswalk; finish direct PostgreSQL import/client inventory beyond the reviewed API CLI entrypoints; prepare a least-privilege migration principal and verified TLS rollout plan without applying it; then batch the necessary source changes into one reviewable PR and one exact-head CI campaign.


## PR #138 preservation and mergeability reassessment — 28 November 2026

A fresh GitHub compare against current `develop` confirms PR #138 is not a safe merge candidate:

- PR #138 remains OPEN / DRAFT / UNMERGED. Its exact head is still `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its PR base SHA is `f74eb588cc58fc99b105e749d39dbfbacb4f9775`, while current `develop` has advanced to `e0244b49303c1f76b0812ebf5765e4fd5718cf9d`.
- `develop...81f30f5c30654b233ef373c15fd3f2cb867aba01` reports DIVERGED: 3,044 commits ahead and 315 behind. The PR metadata reports 1,943 changed files, 108,107 additions and 414,514 deletions. The compare endpoint returns a capped file list, so these counts are repository metadata, not a full manual diff review.
- The original source branch `remediation/phase-0-1-tenant-security` and preservation branch `preservation/pr138-remediation-2026-11-25` are both at the unchanged SHA `81f30f5c30654b233ef373c15fd3f2cb867aba01`.
- The older `integration/pr138-bulk-remediation-2026-11-26` branch is at `a249d7368aefa715d32e8480452e8aff61535af6`; compare against current develop reports 0 ahead / 46 behind. It contains no unique commits to bring forward and is not a current integration candidate.
- Do not merge PR #138 or move either source/preservation ref. Treat the PR branch as read-only recovery source. The next safe PR #138 work is a deliberate logical-area salvage: enumerate changed production source/test/docs files, exclude scratch/archive deletions and unrelated history, compare each selected implementation against current develop, then cherry-pick or reimplement only verified deltas onto a fresh branch from current develop with focused tests. Group by cohesive remediation area and run one exact-head CI campaign per grouped PR.


## PR #138 three-way extraction reconciliation — 28 November 2026

A three-way Git tree comparison was run using merge base `f74eb588cc58fc99b105e749d39dbfbacb4f9775`, preserved source head `81f30f5c30654b233ef373c15fd3f2cb867aba01`, and current `develop` head `91795390cff5115dee475e07fd87d0c870a6e821`. The comparison excludes `.m73b6-scratch/`, `__tests__/scratch/`, and token-like artifacts; all three trees were complete (not truncated).

- 533 paths are byte-identical between PR #138 and current develop.
- 109 paths changed on both sides since the merge base and differ: 81 tests, 22 source files, 3 docs, 2 migrations and 1 workflow.
- 95 of those 109 paths were already part of the merged PR #170 file set. Of the remaining 14, twelve are covered by focused merged follow-ups: PR #157 (database actor context/runtime identity/tenant scope), #159 (orders schema), #169 (cancel/reject actor context tests), #171 (migration runner/lock test), and #174 (bootstrap CLI). The focused PR file list also confirms the relevant paths for #158/#172/#173 as appropriate.
- The two remaining differences are intentionally not copied: current develop's `outbox-dispatcher.service.ts` is safer than PR #138's old polling implementation (the source version logs events and marks them DISPATCHED without a real delivery adapter; current develop leaves events PENDING and disables polling). The source version of `catalog-governance-roundtrip.spec.ts` uses a random fixture UUID, while current develop uses its fixed isolated fixture.
- 60 paths are develop-only and must remain untouched.
- The 20 paths changed only on PR #138 are ten legacy migration verification/apply scripts, the old migration `0070_public_access_and_function_search_path_hardening.sql`, and ten historical project-memory files. None is a missing application source file. The old 0070 collides with current develop's `0070_normalize_arabic_search_path.sql` and overlaps security/default-ACL hardening now represented by develop migration 0076; do not import or apply it. Keep historical project-memory and shell evidence on the preserved source branch unless a specific document is deliberately promoted after review.

### PR #138 integration decision

- PR #170 (the 574-path non-conflicting extraction) merged at `d078fe0124ac04fb0da3fc26f3ff02306c45a33f` on 27 November. Current develop contains this merge commit (compare reports 0 ahead / 47 behind from the merge commit).
- Focused follow-ups #157, #158, #159, #169, #171, #172, #173 and #174 are also merged. Their exact changes replace/reconcile the overlapping actor-context, identity, order, worker, carrier, migration-audit and bootstrap paths.
- No further bulk extraction from PR #138 is justified by the current tree comparison. Its substantive application changes have been extracted or superseded by safer current-develop implementations. The residual PR-only files are historical project-memory/legacy verification artifacts and the colliding 0070 migration.
- PR #138 remains OPEN / DRAFT / UNMERGED at unchanged head `81f30f5c30654b233ef373c15fd3f2cb867aba01`; preservation ref is verified identical. Do not merge, rebase, reset, delete or force-push either source or preservation ref. Keep PR #138 as the preserved evidence/source archive. Any genuinely missing behavior must be raised as a new bounded PR from current develop with exact file provenance and focused tests.


## PR backlog reconciliation and new ISO reference-data PR — 28 November 2026

- Closed as already integrated/superseded without merging stale branches: PR #139 (merchant-offer tenant authorization / identity diagnostic), #143 (historical docs sync), #144 (merchant-offer tenant authorization), #148 (digital payment rejection), #149 (per-currency checkout totals), #150 (truthful notification status), #151 (country/currency selector source branch), #160 (outbox dispatch safety refresh), and #162 (HTTP credential redaction/audit evidence). The source branches were not rewritten or deleted.
- Evidence for closures: current develop has stronger merchant offer org/store membership and governance checks; OTP/HTTP log redaction; explicit payment method whitelist plus regression test rejecting DIGITAL before provider calls/inserts; `computeCheckoutTotalsByCurrency` and mixed-currency tests; notification external-channel `NOT_CONFIGURED` status rather than false SENT; and outbox polling disabled until a real delivery adapter exists, with unknown carrier events dead-lettered. PR #162's four files were byte-identical to develop. PR #160's outbox files/docs were identical and its worker/test were superseded by newer actor-context-aware versions.
- PR #151's useful 12-file ISO reference-data feature was ported to current develop as draft PR #175: https://github.com/nabeel2323/scs-platform/pull/175. Branch `feat/iso-country-currency-selectors-2026-11-28`, one grouped commit `b48e2a463c28eb7bcb1c880634c4f4f388ad5b5b`, base `6a89b471329a22dce239b17873063f8eabf15b9f`. Adds 249 country options and 155 currency options for web/mobile, currency-specific 0–4 minor-unit formatting and offer price conversion, and web/Flutter tests. No DB/schema/FX/provider/deployment changes. PR #175 remains DRAFT pending exact-head CI #1724; Lint/Typecheck and Mobile were in progress at last poll. No reviewers requested.
- PR #151 is closed as superseded by #175; its original source branch remains unchanged. PR #138 remains the only other open PR and remains protected OPEN/DRAFT/UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`.
- PR #174 merge commit CI #1723 (`46085878528`) has all jobs passed except Container Build & Smoke Test still in progress; k6 was skipped. No staging release was triggered. Exact-head PR #174 run #1722 passed all ten mandatory jobs.
- Current open PR backlog is intentionally reduced to #138 (preserved source archive) and #175 (current-base country/currency feature). Continue with the G-002 migration-principal/TLS evidence gate; do not change staging/production DB roles, grants/default ACLs, RLS, Render settings, deploy or activate workers before protected read-only catalog evidence and explicit approval.


## CI completion update — 28 November 2026

- Post-merge CI run #1723 (`46085878528`) on PR #174 merge commit `4c5c755571385b346902c74c9f4f0578f48d9433` has now COMPLETED SUCCESSFULLY. All ten mandatory jobs passed, including Container Build & Smoke Test, Build, Mobile, Web/Admin, Integration, Unit/Coverage, Migration Full Apply, Contract/Codegen and E6 Boundary Lint. k6 was skipped on develop; the staging release gate remained disabled. No staging deployment occurred.
- PR #175 CI run #1724 (`46087426872`) is still running on exact head `b48e2a463c28eb7bcb1c880634c4f4f388ad5b5b`. Lint & Typecheck and Mobile analyze/test have passed; Web/Admin tests, API Unit/Coverage, Integration Tests, Migration Full Apply and Boundary Lint were still in progress at last poll. Keep PR #175 draft until every mandatory job passes.


## PR #175 CI progress — 28 November 2026

- Exact-head run #1724 (`46087426872`) on `b48e2a463c28eb7bcb1c880634c4f4f388ad5b5b`: Lint & Typecheck, Mobile analyze/test, Web & Admin App Tests, Migration Full Apply and E6 Boundary Lint have passed. API Unit Tests/Coverage and Integration Tests remain in progress. Build/container/contract gates have not yet reported at this poll. PR #175 stays draft; do not merge until all mandatory checks complete successfully.


## G-002 migration object crosswalk — 28 November 2026

- Added [G-002 Migration Object and Tenant-Ownership Crosswalk](../docs/remediation/G-002-MIGRATION-OBJECT-CROSSWALK.md), source-reviewed against all 77 numbered migrations on develop. The scan found the single application-defined function `public.normalize_arabic(TEXT)` in 0007 (IMMUTABLE, not SECURITY DEFINER); migration 0070 pins its function-local search_path to pg_catalog and verifies the catalog config. Analytics partitioning is introduced in 0002 and re-established/configured with pg_partman in 0013, with retention in 0018.
- No CREATE TRIGGER, CREATE PROCEDURE, CREATE RULE, explicit OWNER TO, or migration-authored SECURITY DEFINER declaration was found in the numbered migrations. This is source evidence only; it does not prove the live catalog contains no externally-created objects or ownership overrides.
- Migration 0076 is the only numbered migration changing table/sequence grants and default ACLs; it revokes anon/authenticated privileges and applies future-object revocations for object-creating roles. Actual object creators/owners and the migration principal still require protected read-only catalog verification.
- The migration FK scan shows predominantly single-column references; these provide referential integrity but do not by themselves enforce same-tenant ownership. Complete the sensitive operation→authoritative tenant predicate matrix before any RLS/role transition.
- Reconfirmed source-level entrypoint distinctions: API runtime pool has a fail-closed production-like identity/TLS gate; standalone migrate-pg remains diagnostic/non-fatal with optional CA TLS and no transaction-local migration actor; seed/catalog, reset, and five manual bootstrap scripts have distinct guard/actor-context behavior. Do not execute seed/reset/bootstrap scripts during this audit.
- PR #175 exact-head CI #1724 (run 46087426872) is now SUCCESS: all 10 mandatory jobs passed (lint/typecheck, mobile, Web/Admin, unit/coverage, integration, migration full apply, E6, build, container smoke, contract/codegen); k6 and staging release skipped. It remains a separate draft PR; no merge or staging action was taken.
- Current develop documentation update starts from the previously verified develop baseline. No application code, staging DB, Render configuration, role, credential, grant, RLS, worker, provider or deployment state was changed.


## G-002 live staging catalog and access-predicate review — 28 November 2026

- Added live read-only catalog evidence to `docs/remediation/G-002-MIGRATION-OBJECT-CROSSWALK.md`. Supabase SQL-tool session was `postgres` over TLS, with BYPASSRLS/CREATEROLE/CREATEDB; this is the SQL tool's identity and must not be confused with Render API or migration-runner identity.
- Staging catalog: 114 ordinary public tables, one partitioned parent and one sequence owned by postgres; 115 public tables/partitioned relations have RLS disabled and none forced; 182 public FKs; no non-internal public triggers; application function `normalize_arabic(TEXT)` owned by postgres, not SECURITY DEFINER, search_path pinned to pg_catalog; pg_partman 5.3.1 is owned by postgres and analytics_events uses monthly partitions/12-month retention.
- Privileges: anon/authenticated have zero table CRUD/TRUNCATE access across 115 relations; postgres owns all app relations. service_role has zero CRUD but has TRUNCATE/REFERENCES/TRIGGER (and MAINTAIN where supported) across all 115 relations, granted by postgres; treat as highly privileged/server-only. Postgres-owned-object default ACLs exclude anon/authenticated, but retain service_role Dxtm. Supabase_admin public default ACL still grants broad table/sequence privileges to anon/authenticated/service_role; no current app relations are owned by supabase_admin, but this is a future-object risk if that role creates public app objects. No ACL changes made.
- Source callsite review confirmed direct pools/clients in DatabaseService, standalone migrate-pg, seed-pg, seed-catalog, reset-pg, five staging bootstrap scripts, read-only audit-db-access, local-only create-admin-user and bootstrap-issue-token. The five staging bootstrap scripts require CA TLS and exact target confirmation but their shared helper only checks database/current_user and does not enforce role flags/ownership/TLS itself. No seed/reset/bootstrap script was run.
- `audit-db-access.ts` is read-only by design but has optional CA TLS and reports unsafe identity rather than rejecting; it was not executed through Render's actual DATABASE_URL. The Supabase catalog SELECTs were separate and use the SQL tool's own connection.
- Spot-checked domain predicates: merchant offers assert store/org and store membership; inventory verifies store/org, warehouse/variant same-store; shipping validates org membership and driver/store assignment; carrier credentials are org-scoped with explicit context; payment and cart paths validate order/store/buyer and resolve store from persisted product/offer. This is a positive spot-check, not complete route-level proof.
- TenantDatabaseContextInterceptor remains opt-in/not globally registered. AppModule globally registers audit middleware only. Explicit withActorContext exists in a subset of catalog/orders/payments/merchant/carrier flows; several services rely on caller arguments and service-level predicates without transaction-bound actor context. Do not enable RLS until every route/service/worker/raw SQL path is inventoried and tested.
- No database mutation, grants/default ACL change, role/credential change, RLS, Render env change, deploy/restart, worker activation, seed/reset/bootstrap or provider call was performed. PR #138 refs remain protected; PR #175 remains separate and draft despite its successful exact-head mandatory CI.


## Latest continuation update — 28 November 2026 (G-002 source audit)

- PR #138 remains OPEN/DRAFT/UNMERGED at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its source and preservation refs remain protected. The completed three-way reconciliation is final for bulk extraction; do not reimplement already integrated work.
- PR #170 and #174 are merged. PR #175 exact-head CI #1724 (run `46087426872`) passed all ten mandatory jobs; k6 and staging release were skipped. Keep #175 separate and draft: it is 1 commit ahead / 26 behind the current develop comparison baseline and is not part of G-002. Do not merge it as part of this remediation.
- The latest develop mandatory CI run #1723 (`46085878528`) passed all ten mandatory jobs on merge commit `4c5c755571385b346902c74c9f4f0578f48d9433`; later handoff/documentation-only commits were not covered by that run. Current Vercel Web free-plan rate-limit failure is external; do not trigger redundant builds.
- Read-only source review details and exact file hashes are recorded in `docs/remediation/IMPLEMENTATION-PROGRESS.md`. Key follow-ups: complete direct PostgreSQL client/pool inventory; trace carrier credential/configuration internal helper callers where activeOrgId may be null; complete per-shipment worker organization attribution and operation-to-table ownership predicates; reconcile audit/worker actor-context nesting.
- Keep migration runner identity/TLS hardening behind the separate migration-principal, object-ownership and rollback plan. Preserve advisory-lock and per-migration transaction semantics. No database/RLS/grant/credential/Render/deployment/worker/provider changes and no CI were performed for the source audit.
- Next: finish the grouped G-002 source and focused-test batch, then run one consolidated exact-head mandatory CI campaign. Do not dispatch protected staging audits or release workflows automatically; no reviewers are required.
 

## PR #176 continuation — 28 November 2026, 08:26 UTC

- PR #176 remains OPEN/DRAFT, targets `develop`, and contains four commits on `fix/g002-bootstrap-identity-guard-20261128`. It changes the shared staging bootstrap guard, its unit tests, and the CI container-smoke PostgreSQL readiness sequence. Do not merge until the latest exact-head mandatory CI run passes.
- First CI run #1725 (`46109661958`) passed Lint & Typecheck, Mobile Flutter analyze/tests, Migration Full Apply, Unit Tests + Coverage Gates, Web & Admin App Tests, Boundary Lint (E6), Integration Tests, Contract Spec & Codegen, and Build. Only Container Build & Smoke Test failed; k6 and staging release were skipped.
- Failure evidence: smoke job #140873148300 showed `pg_isready` caught the temporary PostgreSQL server started by the official Docker entrypoint during first-time initialization. That temporary server then shut down before the role-creation command (`FATAL: the database system is shutting down`). The failure occurred before the API container was started; do not classify it as an application startup defect.
- Workflow correction committed in PR #176: wait for `PostgreSQL init process complete; ready for start up.`, fail with container logs if PostgreSQL exits, then require three consecutive successful `pg_isready` probes before creating the least-privileged API smoke role. This avoids accepting the transient init server.
- New PR #176 head is `dc7572e53b09a38cd9979cd76d0b22717c0f35cb`; follow-up CI status must be checked on this exact SHA. Vercel pending/success checks are external preview deploys and are not substitutes for GitHub Actions mandatory CI.
- No database/staging access, migration execution, role/grant/RLS change, Render/deployment operation, or reviewer request was made. PR #138 preservation remains unchanged; PR #175 remains separate.
- Next: inspect exact-head CI #176 follow-up; if the workflow fix validates and all mandatory jobs pass, perform a final source/diff check and merge PR #176 into develop. If smoke still fails, inspect the PostgreSQL container logs before any further retry. Then continue G-002: inventory all raw pg clients/pools and bootstrap scripts; test carrier internal-helper org binding and worker lineage/actor attribution; complete operation-to-table ownership matrix. Batch related changes and run CI once.


### Additional G-002 finding — carrier actor context

The 28 November source review also identified null-org actor-context reuse in the internal credential/configuration helpers and Aramex provider helper. See the detailed callsite analysis and required test/refactor sequence in `docs/remediation/IMPLEMENTATION-PROGRESS.md` under “G-002 follow-up: carrier helper actor-context edge cases”. Treat this as a high-priority tenant-boundary correctness gap pending focused regression tests; do not claim exploitability without proof. The refactor must separate unscoped store-owner discovery from org-bound credential access because nested actor switching is intentionally forbidden by DatabaseService.

- Follow-up audit completed after the checkpoint above: `OutboxDispatcher` is intentionally non-polling and never marks rows DISPATCHED; `publish` only writes PENDING rows, using a supplied transaction client or the shared DatabaseService handle. Carrier retry outbox writes are credential-/org-scoped; reconciliation retry rows are written in the resolved org context with explicit organization/store attribution. Generic publish caller/transaction-context inventory remains open. Detailed evidence and corrected worker-lineage findings are in `docs/remediation/G-002-MIGRATION-OBJECT-CROSSWALK.md` (commit `aaa0bc697694bebb6dab525cfd14ff3205c748ee`).


## Latest source continuation — staging diagnostic hardening

- Added a separate exact-target read-only staging audit guard, focused regression tests and a safer `check-staging-users.ts` diagnostic on the G-002 branch. It now requires explicit staging environment/database approval, verifies restricted session/effective role and TLS identity, uses a read-only transaction with audit actor context, and emits aggregate counts without personal data.
- The guard/test/script changes are source code; tests have not yet been run. No DB connection or diagnostic execution occurred. Do not treat this as live staging verification.
- The bootstrap helper remains unchanged and retains its separate mutating-bootstrap approval contract. PR #181 remains unmerged pending exact-head validation and the separate release authorization gate. PR #138 remains protected and untouched.


## Exact-head source checkpoint — 28 November 2026, 21:22 UTC

- PR #181 current head after the staging diagnostic hardening batch: `803ce6fe9f5a13c31e62429297b5b89a52e15a9c`; base `develop` remains `5356cd182cb41fc8f2266a0b75eb60056c43675d`. Exact compare: 38 commits ahead, 0 behind, nine changed paths. PR #181 remains open, non-draft, and GitHub reports mergeable=true; it is not merged.
- New source files: `apps/api/scripts/staging-read-only-audit-safety.ts` and `.spec.ts`. Updated `apps/api/check-staging-users.ts` to use the purpose-specific exact-target guard, verified CA TLS, restricted role identity, explicit `BEGIN READ ONLY`, transaction-local audit actor context and aggregate-only output. Connection cleanup and rollback are guarded if pool connection acquisition fails.
- The guard tests cover non-staging environment, exact database/approval, wrong target, role switching, privileged roles, ownership, TLS, successful restricted identity and audit actor setup. These tests have **not** been executed. No exact-head GitHub Actions run is associated with `803ce6f`; do not treat CI #1753 as validation of these later additions.
- CI #1753 / run `46163157475` remains successful for all 10 mandatory jobs on earlier source/test head `f6be9ca18157c391842b55168616975c10f3b67e`; k6 and staging-release jobs were skipped. The latest source head reports only the two external Vercel free-plan preview rate-limit failures. Do not retry previews or start duplicate CI runs.
- PR description now records the new scope and explicitly marks exact-head validation pending. Keep PR #181 unmerged until the new source/test batch has one consolidated exact-head CI and the separate staging-release authorization gate is resolved. No reviewers requested.
- PR #138 remains open/draft/unmerged and untouched at `81f30f5c30654b233ef373c15fd3f2cb867aba01`; its preservation branch remains protected. PR #175 remains separate.
- No database connection or script execution, staging/shared DB write, migration, seed/reset/bootstrap, grants/default ACL/RLS change, Render mutation, deployment, provider call, credential change, worker activation or release occurred.


## CI continuation checkpoint — 28 November 2026, 21:22 UTC

- The consolidated GitHub Actions CI #1758 / run ID `46175778823` is associated with the new staging-diagnostic source/test head `803ce6fe9f5a13c31e62429297b5b89a52e15a9c`. At the latest poll, `Lint & Typecheck` and `Mobile (flutter analyze · test)` were both `in_progress`; no completion result is claimed. Recheck this same run rather than dispatching another CI campaign.
- The run was discovered from the source/test commit. Later `[skip ci]` documentation commits do not change the code being tested. Current PR #181 head at this memory checkpoint is `8b978b061a8f550034e46fe7d464d365d106f0bd`, with code/test head `803ce6f`; compare to `develop` is 41 commits ahead / 0 behind with nine changed paths.
- PR #181 description now records the diagnostic hardening and CI #1758 in-progress status. PR remains open, non-draft and unmerged; GitHub last reported mergeable=true. Do not merge until the consolidated run completes and the separate staging-release authorization gate is resolved.
- No database connection/script execution, staging mutation, migration, seed/reset/bootstrap, grants/default ACL/RLS, Render mutation, deployment, provider call, credential change, worker activation or release operation occurred. PR #138 remains protected and untouched.


## Non-HTTP worker caller-chain follow-up — 28 November 2026

- Reviewed `OutboxDispatcher` implementation and its delivery-boundary unit tests: `publish()` is a writer only, persists `PENDING`, accepts optional transaction client, and does not poll, ack, retry or dispatch generic events. The carrier worker remains the separately owned consumer for `shipping.carrier.*` only.
- Reviewed `AutoCompleteWorker`: order claim and completion are both run inside `DatabaseService.withActorContext({ actorKind: 'worker', workerId })`; the claim-release call is nested in the same awaited completion scope. No unscoped write gap was confirmed in this path.
- Reviewed `PaymentProofCleanupWorker` → `PaymentsService.cleanupStaleProofUploads`: worker activation is explicitly opt-in; DB claim and each state transition use the dedicated `runWithProofCleanupActor` scope. Provider object head/delete calls occur outside DB actor transactions; no DB actor context is required for those external calls.
- Reviewed `ReturnExpirationWorker`: lease operations, pause checks, claim, per-item processing and escalation are enclosed in worker actor context and fenced by the P13 lease epoch. No new actor-context gap confirmed in this sample.
- Reviewed `WorkerLeaseService`: lease writes and reads use worker actor context; `forceExpire` uses explicit system actor context. These are platform worker/lease operations, not tenant business writes.
- This is a bounded worker sample, not a complete all-source caller graph. Continue tracing every outbox publisher and indirect DB connection factory before calling the audit exhaustive. No worker was enabled or run; no database/provider call occurred.


## PR #138 extraction reconciliation — 28 November 2026

- Verified PR #170 merged on 27 November 2026 (merge commit `d078fe0124ac04fb0da3fc26f3ff02306c45a33f`) and is an ancestor of current `develop` `5356cd182cb41fc8f2266a0b75eb60056c43675d`. PR #170's exact code head passed CI #1707: all 10 mandatory jobs passed; k6 and staging release were skipped. PRs #157, #158 and #169 are also merged. Do not reimplement their actor-context, identity or worker foundations.
- Current PR #138 remains OPEN/DRAFT/UNMERGED, source head `81f30f5c30654b233ef373c15fd3f2cb867aba01`, and GitHub reports mergeable=false. Preserve the source and preservation refs; never merge this broad PR wholesale.
- Reconciled the current 1,943 changed paths against PRs #170/#157/#158/#169: 622 paths overlap those already merged. The residual 1,321 paths include 1,280 scratch paths; 41 non-scratch paths remain in the bounded path-set review. Those 41 consist of 19 API/workflow paths, 11 migration/verifier paths, nine historical project-memory files and one token-named artifact.
- Within the 19 API/workflow paths, the workflow file and 14 API/test files are blob-identical to current `develop`. The remaining four differences are not candidates for blind extraction: the PR #138 OutboxDispatcher reintroduces generic polling/false DISPATCHED acknowledgement (keep develop's safe writer-only implementation); its bootstrap-token issuer is weaker than develop's current runtime identity/TLS/role guard (keep develop); its orders schema differs only by a one-character normalized formatting/token delta with no additional schema field identified; and its catalog-governance integration test differs only in fixture construction (review as a test-only reconciliation, not a new feature).
- The two remaining SQL migrations are superseded: PR #138's 0070 combines G-020 function search-path hardening with broad client-role revocations, while current develop has the canonical narrow `0070_normalize_arabic_search_path.sql` plus `0076_public_api_role_privilege_hardening.sql`; PR #138's 0071 lease DDL is duplicated by canonical develop `0071_auto_complete_claim_leases.sql`. Current develop also contains migrations 0072–0076. Do not import duplicate/colliding 0070/0071 files.
- Extracted the remaining nine verification-script safety/runner paths into this G-002 branch: `assert-verification-target.sh`, `_p12_verify_runner.sh`, `a2_apply_migrations.sh`, `a2_verify_all.sh`, `a2_verify_part2.sh`, `run_all.sh`, `verify_aggregation.sh`, `verify_m73a.sh`, and `verify_m73a_v2.sh`. They now require `SCS_ENVIRONMENT=test`, exact `SCS_MIGRATION_VERIFY_CONFIRM`, local host/server address and exact connected database/user. The legacy `run_all.sh` delegates to the guarded atomic runner; the P12 runner wraps each migration transactionally and removes its temporary file on failure.
- Added a fake-psql regression suite that proves wrong environment, missing/wrong confirmation, remote routing, wrong database/user/server are rejected before real DB access and a confirmed local disposable target is accepted. It never opens a real DB. CI #1769 is the consolidated exact-head run for these changes; wait for its result.
- Historical project-memory files on PR #138 are not copied because their snapshots are stale and conflict with the current `project-memory/START-HERE.md` handoff. The token-named artifact and all scratch paths remain excluded. No database/script execution or staging operation occurred.


## Latest continuation — 29 November 2026 (G-002 unique/index/CHECK first pass)

- After completing FK source reconciliation, began the next G-002 constraint family: unique constraints, partial indexes and CHECK constraints.
- Exact SQL reviewed so far: migrations 0001, 0004, 0005, 0009, 0017, 0038 and 0074; corresponding inspected Drizzle files include identity, catalog, cart, inventory and returns financial schemas.
- Findings include migration-owned composite uniques for org membership, category/store slug, product/store slug, variant/product SKU, inventory variant/warehouse, saved supplier user/store and product-source identity; identity single-column uniques and brand slug have inline Drizzle `.unique()` mappings.
- Confirmed partial query indexes in migrations 0001/0004/0005/0009. Migration 0009's original cart-item unique constraint is superseded by migration 0039's two offer-aware partial unique indexes, as documented in cart.schema.ts; exact 0039 SQL/drop history is still pending direct reinspection.
- Confirmed 0001 CHECK predicates for user status, organization type/verification state and membership status. Prior crosswalk identifies further CHECK constraints in 0020, 0051 and 0055; exact predicate/line and application evidence remains pending.
- Migration 0074 creates a unique reconciliation version index with `NULLS NOT DISTINCT`; preserve uniqueness in the NULL legacy/global org scope. Product variant `combination_key` partial uniqueness is documented in catalog.schema.ts; exact migration predicate remains pending.
- This is a bounded first pass, not a complete 77-migration/25-schema inventory. No runtime/DDL changes, DB operations, CI, staging changes or deployment. PR #182 remains draft; PR #138 remains protected and must never be merged wholesale.
- Next: re-open exact migrations 0016, 0020, 0025, 0039, 0051 and 0055; enumerate all unique/index/check and subsequent drop/alter statements; then inspect every schema module for matching Drizzle declarations. Keep CI batched until a meaningful source/test change exists.


## Latest continuation — 29 November 2026 (G-002 unique/index/CHECK history expanded)

- Re-opened exact migrations 0016, 0020, 0025, 0037, 0039, 0051, 0055, 0057, 0061, 0062, 0063, 0064, 0066 and 0074 on develop, plus 0001/0004/0005/0009/0017/0038.
- Confirmed 0039 drops the initial 0009 cart-item unique constraint and replaces it with offer-aware partial unique indexes. Confirmed 0025 partial unique GTIN/EAN/variant-combination indexes; 0037 favorites unique; 0055 import chunk composite unique; 0061 commission reversal idempotency and adjustment-approval pair uniques; 0063 ops alert dedup and split org/store allowlist partial uniques; 0064 normalized email partial unique; and 0074 final reconciliation version unique.
- Reconciliation index history is important: 0062's four-column unique index is dropped by 0074 and replaced by the org-scoped five-column unique index with NULLS NOT DISTINCT. Do not assess only the intermediate 0062 definition.
- Confirmed CHECK constraints in 0020, 0051, 0055, 0061, 0062, 0064 and 0066. 0055 deliberately omits qty_reserved <= qty_on_hand because the migration documents a concurrency/locking concern; do not add it without proving the race is fixed.
- 0064 makes phone nullable, adds a dual-identifier CHECK, and enforces normalized email uniqueness with LOWER(BTRIM(email)) and a non-null/nonblank partial predicate. The simple Drizzle .unique() on email does not represent this normalized index. 0066's credential hash unique is represented by Drizzle .unique(); its CHECK constraints are migration-owned.
- Updated detailed G-002 audit document and PR #182 checkpoint with exact SQL findings. Still a bounded pass, not exhaustive across every migration/schema module. No DB, staging, DDL, runtime-code or deployment action.
- CI run #1799 passed every mandatory job; k6 and staging release were skipped. PR #182 remains draft; PR #138 remains protected and must never be merged wholesale.
- Next: enumerate all migration unique/index/CHECK DDL and later drops/replacements, then inspect all 25 schema modules for ORM builders and finish final source/ORM/test ledger.


## Latest continuation — 29 November 2026 (all Drizzle schema-builder scan)

- Scanned all 25 schema modules re-exported by apps/api/src/drizzle/schema.ts on develop for .unique(), uniqueIndex(), index() and check(): 15 column unique() calls, two uniqueIndex() declarations, two ordinary index() declarations, and zero check() declarations.
- The uniqueIndex declarations on store_members(store_id,user_id) and carrier_webhook_events(credential_id,external_delivery_id) with credential_id IS NOT NULL match migrations 0054 and 0072. The two ordinary store-member lookup indexes also match 0054. Corrected earlier notes to remove store_members from the migration-only composite-unique list.
- Additional mapped matches include 0010 order idempotency and one-to-one financial breakdown; 0023 attribute-definition code and attribute-group name; 0067 bootstrap token digest; 0075 payment-proof storage key. Migration 0072's global dedup index is dropped and replaced by credential-scoped partial uniqueness.
- The remaining unique/index and CHECK mapping is documented in the G-002 audit. No Drizzle check() declaration exists in any of the 25 modules; DB CHECK rules remain migration-owned.
- Builder presence is now scanned across all 25 modules, but exhaustive per-object mapping of all unique/index/CHECK DDL across 77 migrations and later replacement/drop history remains open. No DB access, DDL, migrations, staging changes, runtime code changes, deployments or releases.


## Latest continuation — 29 November 2026 (77-migration constraint candidate scan complete)

- Completed a source candidate scan of all 77 numbered SQL migrations for CREATE INDEX/CREATE UNIQUE INDEX, UNIQUE, CHECK, ADD CONSTRAINT and DROP INDEX/DROP CONSTRAINT patterns, and scanned all 25 Drizzle schema-barrel modules for .unique(), uniqueIndex(), index() and check().
- Exact Drizzle builder count: 15 column .unique(), two uniqueIndex(), two ordinary index(), zero check(). Full object and lifecycle mapping is in the G-002 audit document.
- Major unique-index lifecycle replacements recorded: 0009 cart unique replaced by 0039 offer-aware partial unique indexes; 0041 shipment-label unique dropped by 0043; 0041 carrier-webhook global unique replaced by 0072 credential-scoped partial unique; 0043/0045 shipment-event non-unique indexes replaced by 0046 partial unique event dedup; 0062 reconciliation unique replaced by 0074 org-scoped NULLS NOT DISTINCT unique; 0063 open-alert index predicate revised by 0073.
- CHECK constraints appear across identity/platform/reviews, stock movement, variant weight, store membership, import/inventory, payments/refunds/settlements, returns/business calendar, financial workflows, email identity, device trust and payment proof. No Drizzle check() builder exists in the 25 modules; DB CHECKs remain migration-owned.
- No live catalog parity is asserted; the 182-FK catalog snapshot remains historical. No database query/mutation, migration, DDL/schema change, staging mutation, deployment, worker activation or release.
- Next: focused consistency review of highest-risk unique/CHECK predicates against exact service behavior and tests; only evidence-backed source/test fixes, batched into one campaign. Avoid redundant CI and preserve PR #138.


## Latest continuation — 29 November 2026 (automatic cart-offer uniqueness fix)

- Focused consistency review found a concrete mismatch: CartService.addItem/addItems looked up NULL-offer cart rows before resolveOfferPrices automatically selected an offer with a price list. The inserted row then carried that offer ID, so repeated adds could collide with migration 0039's offer-aware partial unique index instead of increasing the existing line.
- Fixed both paths by resolving the same automatic offer identity (variant-level precedence, then product-level) before looking up the cart line. Added a safe retry/skip if offer identity changes during pricing.
- Added regression tests for repeated automatic-offer single and batch adds; they assert existing rows are updated and no duplicate insert is attempted.
- Code commit 000c418f5c4d85c60c245e62a27ffabbeef0dad3; test commit b2c1d4503cd8ee7e5b8e6cdbb2939f11c4633ba5.
- CI #1807 / run 46239276502 is running on the combined code/test head; no manual dispatch. Wait for exact-head results.
- No DB access/mutation, migration, DDL, staging change, deployment, worker activation or release. PR #138 remains preserved and must never be merged wholesale.


## Latest continuation — 29 November 2026 (high-risk constraint/service/test crosswalk)

- Completed a bounded service/test review of cart offer uniqueness, merchant offer uniqueness, variant combination keys, inventory quantity locks, normalized email, refund idempotency, active returns, carrier webhook dedup and reconciliation version scope.
- Found and fixed the automatic-offer cart lookup mismatch in addItem/addItems; new tests assert repeat additions update the existing offer-backed line and do not insert a duplicate.
- Existing evidence reviewed: catalog-offer.spec.ts duplicate offer rejection; catalog-taxonomy.spec.ts order-independent combination key; stock-lifecycle.spec.ts reserve/release; migration-0064-email-identity.postgres.spec.ts normalized email CHECK/index; p13-returns.postgres.spec.ts active return and ESCALATED behavior; m723c-carrier-operations.postgres.spec.ts C-07/C-08 webhook/tracking dedup; migration-0074-reconciliation-integrity.postgres.spec.ts fail-closed version history.
- Service predicates align in the bounded paths: inventory uses row locks/available quantity; PaymentsService checks refund idempotency under payment lock; ReturnsService rechecks idempotency/active-return/cumulative limits under payment lock; webhook uses atomic credential-scoped insert and 23505 duplicate recovery; reconciliation uses scope-specific advisory locks.
- No further confirmed gap found in this sample. 0055 deliberately omits qty_reserved <= qty_on_hand pending proven concurrency hardening. No DB/catalog access, migration, staging change, DDL or deployment.
- CI #1809 / 46239344433 is the final exact-head run; at last check Mobile, Lint/Typecheck, Web/Admin, Migration Full Apply and Boundary Lint passed, while Integration Tests and Unit/Coverage were still running. No manual rerun. Earlier automatic runs #1806/#1807 were superseded/cancelled.
## Latest continuation — 29 November 2026 (Aramex platform-only discovery scope)

- CI #1809 / run `46239344433` passed all 10 mandatory jobs on the cart offer-identity source/test head and documentation-only descendants. k6 and staging release were skipped; they are not passes. Superseded #1806–#1808 runs were cancelled.
- Confirmed carrier credential/configuration internal helpers already require a worker actor context bound to the exact organization and have focused rejection tests for null-org users, mismatched workers and non-worker actors.
- Found and fixed a remaining Aramex exception: generic null-org worker contexts could be reused for cross-tenant store-owner discovery. That lookup now requires the exact named platform-system actor `aramex-store-owner-resolution` with null org; all tenant credential reads still require exact org-bound worker context. Added tests for creation/reuse and rejected null-org worker, user, anonymous/authentication, unrelated system and mismatched tenant scopes.
- Source commit `a6f3c2bc58cffdb1d97ea85f46868efe0a4bfe16`; test commit / exact combined head `3617b1354bdd48de7a0c09d73daaf4cc5e1317d2`.
- CI #1810 / run `46243674066` completed SUCCESS on exact source/test head `3617b1354bdd48de7a0c09d73daaf4cc5e1317d2`; all 10 mandatory jobs passed, while k6 and staging release were skipped.
- PR #182 remains draft; PR #138 remains protected and must not be merged wholesale. PR #153 and #154 are closed unmerged, but their outbox pending-only and durable auto-completion lease/fencing behavior is present in current develop.
- No database, migration, staging, deployment, worker activation or release operation was performed.
- Next: complete the G-002 caller inventory for every `OutboxDispatcher.publish` call, recording whether a transaction client is passed and whether the caller already has the correct user/worker actor context. Then finish the operation-to-table ownership matrix before any RLS/role design.

## Outbox producer caller/transaction-context audit — 29 November 2026 (first pass)

- Rechecked current-develop producer paths and controller/worker entrypoints rather than treating the 25 November inventory as complete.
- Confirmed explicit transaction-client propagation in the reviewed paths: PaymentsService checkout/refund/settlement operations; ReturnsService lifecycle transitions; CommissionReversalService; SettlementAdjustmentService; DisputesService; StoreMembershipService; order cancellation/rejection/completion paths; MerchantService store creation and verification review. Carrier worker remains a consumer, not a producer.
- Confirmed caller actor-context coverage for the reviewed API entrypoints: InventoryController class-level interceptor; StoreMembershipController and DisputesController class-level interceptors; ReturnsController and ReviewsController interceptors; MerchantController route-level interceptors; CatalogController route-level interceptors plus CatalogService user actor wrappers; payment and order service actor wrappers. Worker operations must retain their explicit worker contexts.
- DatabaseService.db resolves to the active AsyncLocalStorage transaction handle while an actor context is active. OutboxDispatcher.publish therefore inherits that handle when no txClient is passed; however, relying on ambient context is weaker than explicit tx propagation and is only safe when the entire business operation is inside the same actor transaction.
- Found a follow-up atomicity candidate in CatalogService product publication: several update paths commit the product update in one withUserActorContext call, then publish catalog.product.published in a separate withUserActorContext call. That is not one atomic state+outbox transaction. Review exact branches and add focused tests before changing.
- Inventory stock-adjust/transfer events are emitted after their local transaction callback, but the reviewed HTTP entrypoints are wrapped by InventoryController's actor-context interceptor. Verify any internal callers before classifying these as gaps.
- ReviewsService emits review.created without explicit txClient; its API controller has the tenant interceptor. Confirm there are no non-controller callers before changing.
- Commission/settlement/dispute paths were inspected: they pass the transaction client to publish; their HTTP routes are actor-context wrapped. No generic consumer is enabled, and non-carrier events remain PENDING.
- CI #1810 / run `46243674066` completed SUCCESS on exact source/test head `3617b1354bdd48de7a0c09d73daaf4cc5e1317d2`; all 10 mandatory jobs passed, while k6 and staging release were skipped.
- No database, migration, staging, Render, worker activation, deployment or release action.

**Next:** complete caller tracing for catalog publication and all internal Inventory/Reviews/Payments/Orders callers, then implement only confirmed state/outbox atomicity fixes in one grouped source/test change. Do not enable generic outbox polling.

## Latest continuation — 29 November 2026 (CI #1810 green; outbox caller audit)

- CI #1810 / run 46243674066 completed SUCCESS on exact source/test head 3617b1354bdd48de7a0c09d73daaf4cc5e1317d2. All 10 mandatory jobs passed: Mobile, Lint/Typecheck, Unit/Coverage, Boundary Lint, Web/Admin, Migration Full Apply, Integration Tests, Contract/Codegen, Build, and Container Build/Smoke. k6 and Trigger Staging Release were skipped.
- PR #182 remains OPEN / DRAFT against develop. Its eight changed files include the cart automatic-offer identity fix and regression tests, Aramex named-system-scope hardening and tests, shipment schema ownership comment, G-002 migration/Drizzle crosswalk, and project-memory checkpoints. Branch head is 1c1dae955c20a06a81c88ac9c962ef88c76ac5d3 after documentation-only audit updates; no new CI is required for those docs.
- Completed a bounded outbox producer-context review across ProductGovernance, Orders, Payments, Returns, SettlementAdjustment, Disputes, StoreMembership, Merchant, Inventory, Catalog, Pricing, Reviews and CommissionReversal. Reviewed writes are either passed an explicit transaction client or run inside a verified actor/request transaction. No confirmed atomicity gap was found in this sample.
- TenantDatabaseContextInterceptor awaits the full HTTP handler inside DatabaseService.withActorContext, so DatabaseService.db resolves to the same transaction-bound handle. This explains safe ambient outbox writes in the reviewed Inventory/Pricing/Reviews/Merchant/Catalog request paths. Do not mechanically rewrite them or enable generic outbox polling.
- Updated G-002 crosswalk with producer-context findings and corrected CI status. No runtime source change, DB access, migration, staging mutation, worker activation, deployment or release.
- PR #138 remains OPEN / DRAFT / UNMERGED and protected. Do not merge it wholesale. Next priority remains finish G-002 evidence, then continue file-by-file extraction of only unique still-needed PR #138 behavior into develop without duplicating merged work.

## PR #138 current-tree extraction reconciliation — 29 November 2026

- Verified PR #138 source branch `remediation/phase-0-1-tenant-security` and preservation ref `preservation/pr138-remediation-2026-11-25` are synchronized at exact SHA `1eab3800d59c07f3c99605ea7c80601d4ffb4129`. PR #138 remains OPEN / DRAFT / UNMERGED; GitHub reports mergeable=false / dirty. Do not merge it wholesale or rebase/force-push it.
- Recomputed recursive Git tree comparison against current develop head `fc5e077e8043926db65732f3f6f1bcf204a5997e`: 209 blob-different paths excluding `.m73b6-scratch/` (includes three `apps/api/src/__tests__/scratch/` suites and token-named artifacts, which remain excluded from extraction). This replaces the stale 165-path count for the current source head; counts are path/blob differences, not unique implementation count.
- Branch-only path inventory has 13 entries: 11 project-memory documents, one legacy `apps/api/infra/drizzle/migration-lock.ts` helper, and one migration `0070_public_access_and_function_search_path_hardening.sql`. No branch-only test file was found. All reviewed API/Web/Admin source and test paths exist on develop, though some blob contents differ.
- The branch-only migration 0070 is not safe to extract: it combines public-role privilege revokes/default ACL changes with normalize_arabic search_path hardening. Current develop separates these as `0070_normalize_arabic_search_path.sql` and `0076_public_api_role_privilege_hardening.sql`; copying the branch file would collide with the current migration sequence and duplicate/alter the intended rollout. No migration action taken.
- PR #138 migration 0074 is materially weaker than develop: its older file rewrites reconciliation predecessor links without preflight checks. Current develop 0074 includes fail-closed checks for dangling, cross-scope, non-monotonic, branching, cyclic and duplicate-version history before any rewrite. Keep develop's safer migration; do not copy PR #138's older file.
- PR #138 migration 0071 differs only in comments in the inspected SQL; both schemas already expose auto_complete_claimed_at/by. Current develop worker and schema implementations are newer and retained.
- The PR-only migration-lock helper is superseded by `apps/api/src/common/database/migration-lock.ts` in develop; PR #138's `migrate-pg.ts` imports the old infra helper while develop uses the compiled `src/common/database` boundary. Keep develop's package boundary.
- Additional targeted source comparison confirms PR #138's NotificationsService direct RealtimeGateway dependency is superseded by develop's NotificationRealtimeEmitter port; CarrierTrackingPoller on develop adds org-bound worker context absent from the PR branch; Orders schema has the same auto-completion lease columns; realtime gateway behavior is equivalent in the inspected actor-context paths.
- Result: no safe, unique PR #138 application source/test slice was identified in this pass. Preserve the branch as evidence; do not manufacture a cherry-pick. Continue only if a specific still-needed behavior is proven absent from develop and can be extracted without replacing newer implementations.
- No DB access, migration, staging mutation, DDL, grant/default-ACL/RLS change, provider call, worker activation, deployment, restart or release.

## Latest continuation — 29 November 2026 (PR #182 merged; PR #138 reconciliation)

- PR #182 was marked ready and squash-merged to develop with expected head `5b024774d130c93e20d5ec6f660a9df2f53e3e8b`. Merge commit/current develop head: `b6a575033f870259efd52e509449a0a0463bdf75`.
- The exact runtime source/test head `3617b1354bdd48de7a0c09d73daaf4cc5e1317d2` passed CI #1810 / run `46243674066` with all 10 mandatory jobs green. The commits after that tested source/test head were documentation-only `[skip ci]`; no runtime source changed. No Actions run was associated with the squash merge commit at verification, so do not claim merge-commit CI.
- Merged PR #182 delivers: CartService automatic offer identity correction and single/batch regression tests; Aramex named platform-system actor scope for cross-tenant store-owner discovery and rejection tests; shipment schema migration-owned FK comment; G-002 migration/Drizzle crosswalk and bounded outbox transaction-context evidence.
- PR #138 remains OPEN / DRAFT / UNMERGED and its source/preservation refs remain synchronized at `1eab3800d59c07f3c99605ea7c80601d4ffb4129`. GitHub reports mergeable=false / dirty. Do not merge wholesale or rewrite the source branch.
- Current tree comparison from PR #138 head to previous develop `fc5e077e8043926db65732f3f6f1bcf204a5997e` found 209 blob-different paths excluding `.m73b6-scratch/`, but only 13 branch-only paths: 11 memory files, one legacy migration-lock helper and one conflicting combined migration 0070. No branch-only tests exist. The rest of the source/test paths are already on develop, with current develop versions in many cases newer/safer.
- PR #138 migration 0070 combines public-role privilege revokes with normalize_arabic search-path hardening; develop already splits those responsibilities into 0070_normalize_arabic_search_path and 0076_public_api_role_privilege_hardening. PR #138 migration 0074 lacks develop's fail-closed reconciliation-history preflight. PR #138 carrier tracking poller lacks develop's org-bound worker context. Do not copy these older versions.
- No DB access, migration, staging mutation, DDL, grant/default-ACL/RLS change, provider call, worker activation, deployment, restart or release.

**Next:** continue G-002 operation-to-table ownership evidence using current develop; keep PR #138 preserved. Only extract additional PR #138 behavior if a concrete missing feature is demonstrated, not from raw blob-difference counts.

## Latest continuation — 29 November 2026 (direct PostgreSQL CLI boundary refresh)

- Refreshed `docs/remediation/G-002-DIRECT-POSTGRES-ENTRYPOINT-AUDIT-2026-11-28.md` against current develop. `seed-pg.ts` and `seed-catalog.ts` still accept only DATABASE_URL at the CLI boundary and make CA TLS optional; the staging package wrapper preflights `seed-pg`, but direct `db:seed` can bypass that wrapper. `seed-catalog` defaults to production profile. `migrate-pg.ts` still treats identity diagnostics as advisory and makes CA TLS optional. `audit-db-access.ts` is read-only and actor-attributed but optional-CA. `reset-pg.ts` has stronger explicit target/approval and required CA checks.
- These are source-level assurance gaps, not proof of an unsafe live connection. Do not add a generic CLI guard until the intended dev/test/staging/production target policy and required migration/seed principal capabilities are defined. No CLI, database or script was executed.
- Bounded outbox producer audit found reviewed writes covered by explicit transaction client or verified active actor/request context. No confirmed atomicity gap; generic dispatcher remains writer-only and disabled for polling.
- PR #182 is squash-merged at `b6a575033f870259efd52e509449a0a0463bdf75`; exact code/test head passed CI #1810. Later commits are documentation-only. No CI run was associated with the squash merge commit.
- PR #138 source and preservation refs remain synchronized at `1eab3800d59c07f3c99605ea7c80601d4ffb4129`; no branch-only tests or safe unique application source slice found in current tree review. Keep protected and unmerged.
- Next: complete all-source direct pg.Client/pg.Pool constructor scan and operation-to-table tenant predicate matrix. Prepare one bounded source/test PR only for proven target/identity gaps after explicit CLI policy is defined. No DB/staging/migration/role/grant/RLS/deployment/worker action.


## Latest continuation — 29 November 2026 (direct PostgreSQL scan reconciliation)

- Confirmed current `develop` head `bbe3dcf092a3a0c1ae2bcc723897f7b0a67b8f39`; PR #182 is merged at `b6a575033f870259efd52e509449a0a0463bdf75`. PR #138 remains OPEN/DRAFT/UNMERGED and preserved at source SHA `1eab3800d59c07f3c99605ea7c80601d4ffb4129`; never merge wholesale.
- Revalidated the direct PostgreSQL constructor findings and added a targeted entrypoint matrix to `docs/remediation/G-002-DIRECT-POSTGRES-ENTRYPOINT-AUDIT-2026-11-28.md`. Additional paths explicitly accounted for include DatabaseService runtime/dev bootstrap pools, bootstrap issue-token Client, local create-admin Pool, M5/M6 guarded UAT/cleanup pools, demo-data Docker/psql subprocess, and read-only migration-ledger/RBAC diagnostics.
- Important distinction: DatabaseService production-like runtime already requires verified TLS and fails closed on unavailable/unsafe runtime identity; the bootstrap-token issuer has explicit environment/production confirmation and production-like identity/TLS checks; reset-pg has strict target/approval/TLS checks; local admin and M5/M6 scripts are restricted to local development/test. Do not duplicate or weaken these purpose-specific guards.
- Confirmed remaining CLI assurance gaps: standalone migrate-pg and seed-pg/seed-catalog require DATABASE_URL but have optional CA and no exact target/role gate; migration identity is diagnostic-only. audit-db-access and verify-migration-ledger are read-only but do not authenticate an exact target and permit optional CA; check-merchant-rbac is read-only with CA but lacks exact target/role preflight. These are source-level assurance gaps, not evidence of an unsafe live connection.
- Do not add a generic guard. First define supported invocation policy for development/test, disposable CI, staging and production, including exact target approval, migration/seed principal capabilities and TLS. Standalone commands must be evaluated separately from the staging wrapper script.
- Inventory remains targeted, not exhaustive: 3,144 repository blobs and 308 non-scratch API JS/TS non-test files were enumerated; not every source blob or indirect/dynamic factory was inspected. Continue constructor/import alias, subprocess and indirect factory search.
- The operation-to-table tenant ownership/predicate matrix remains a separate unfinished source task. Do not claim every query predicate or nested transaction boundary is reconciled.
- No DB connection/script execution, staging/production DB write, migration, seed/reset/bootstrap, grant/default-ACL/RLS change, deployment, provider call or worker activation. Minimize CI; docs-only updates use [skip ci]. No reviewers required.

**Next:** finish the non-test source/indirect connection-factory scan, then continue the operation-to-table matrix. Only implement a bounded source/test change after the CLI invocation policy is explicit and a concrete target/identity defect is proven. Keep PR #138 preserved.


## 29 November 2026 — tenant-context audit continuation and concrete remediation

- Branch `fix/shipment-rts-actor-scope` created from develop head `24bda7f0bc4c539ed3d864a5ad19ce8261651f7f`.
- Found a real actor-scope gap in `ShipmentOperationsController.requestRTS`: the admin LOST special-case branch queried `shipments` through `DatabaseService.db` without caller actor context and without first checking the shipment → store → order same-store relationship. The route has no class-wide tenant interceptor. Patched the lookup to execute inside `withCallerDatabaseContext(user, ...)` and call `assertShipmentAccessible` before selecting the LOST transition.
- Added unit regression tests verifying actorKind=user, caller id/role/activeOrg, successful LOST dispatch only after ownership validation, and fail-closed behavior when ownership validation rejects. Files: `apps/api/src/modules/shipping/shipment-operations.controller.ts` and `apps/api/src/__tests__/unit/shipping/shipment-operations-context.spec.ts`.
- Expanded `docs/remediation/G-002-DIRECT-POSTGRES-ENTRYPOINT-AUDIT-2026-11-28.md` with a bounded controller/service actor-scope map and operation-to-table ownership/transaction matrix. It explicitly distinguishes reviewed paths from exhaustive all-SQL proof.
- Other inspected surfaces use method/class tenant interceptors or explicit service actor scopes: admin exception paths, catalog/import, inventory, merchant/store-membership, orders, payments, operations controls, carrier admin/webhook, shipping, returns, reviews/disputes, pricing/promotions and identity routes. Continue the remaining indirect constructor/query caller scan; do not claim full repository-wide closure yet.
- CI workflow currently triggers for pull requests targeting `develop`; create one PR and let that single run validate the grouped code/test change. Do not dispatch the read-only staging DB audit workflow; it uses protected staging secrets and is outside the authorized task.
- No database connection, staging or production mutation, migrations, seeds, reset, grants/default ACL/RLS changes, deployment, provider call or worker activation. No reviewers required. PR #138 remains open/draft/unmerged and preserved.

**Next:** open PR to develop, wait for its single CI run, fix any failures in one grouped pass, then merge only if all required checks pass and no release/database side effects are triggered. After merge, continue the remaining full query/constructor inventory without reimplementing existing PR #138 functionality.


## 29 November 2026 — expanded shipment operations actor-scope remediation

- Deeper call-chain review found the issue extended beyond the LOST discriminator query: eight routes in `ShipmentOperationsController` delegated DB-backed OrdersService operations without a caller actor transaction because the controller has no class-level tenant interceptor.
- Fixed all eight: report exception, authorize retry, request RTS (including LOST special flow), approve RTS, reject RTS, complete RTS, get return eligibility, and record return. Each now wraps the full DB-only service operation in `withCallerDatabaseContext(user, ...)`; the LOST lookup and transition share one scope.
- Hardened `OrdersService.assertShipmentAccessibleForException`: merchant callers must still have an active organization membership after store/org ownership is established. The assigned-driver check remains separate; privileged platform roles retain the intended bypass. This prevents stale activeOrg JWT claims from being treated as proof of current membership.
- Tests now cover actor context for all delegated route paths, missing caller rejection, LOST cross-tenant fail-closed behavior, and inactive/missing merchant membership denial.
- One PR CI run is expected for the final grouped PR head. Do not dispatch staging DB audit, release, migration, or seed workflows.


## 29 November 2026 — expanded shipment operations actor-scope remediation

- Deeper call-chain review found the issue extended beyond the LOST discriminator query: eight routes in `ShipmentOperationsController` delegated DB-backed OrdersService operations without a caller actor transaction because the controller has no class-level tenant interceptor.
- Fixed all eight: report exception, authorize retry, request RTS (including LOST special flow), approve RTS, reject RTS, complete RTS, get return eligibility, and record return. Each now wraps the full DB-only service operation in `withCallerDatabaseContext(user, ...)`; the LOST lookup and transition share one scope.
- Hardened `OrdersService.assertShipmentAccessibleForException`: merchant callers must still have an active organization membership after store ownership is established. The assigned-driver check remains separate; privileged platform roles retain the intended bypass. This prevents stale activeOrg JWT claims from being treated as proof of current membership.
- Tests cover actor context for all delegated route paths, missing caller rejection, LOST cross-tenant fail-closed behavior, and inactive/missing merchant membership denial.
- One final consolidated PR CI run is expected for the current grouped head. Do not dispatch staging DB audit, release, migration, or seed workflows.


- Additional constructor/subprocess pass found legacy `apps/api/src/scripts/seed.ts` using direct `docker exec psql` with no environment/confirmation guard. It was not the package's supported `db:seed` mapping; that maps to `infra/drizzle/seed-pg.ts`. Disabled the legacy script as a fail-closed compatibility stub pointing to the supported command. No Docker or database command was executed.


- Additional CLI scan found an unguarded root `b1-migration-test.js` duplicate that drops local test databases. Retired it as a fail-closed stub. Maintained API migration harnesses require development/test plus `SCS_UAT_CONFIRM=true`; `pg-proxy.ts` is loopback-only.
- Confirmed release workflow staging DB contract: passes `NODE_ENV=staging`, staging DATABASE_URL and PGSSLROOTCERT, then runs migrate/seed/ledger verification; it does not currently pass exact target/approval variables used by purpose-specific staging guards. Staging release remains explicitly disabled. Do not add a generic CLI guard until release contract and migration principal capability policy are designed together.


## 29 November 2026 — PR #183 merged and exact-head CI verified

- PR #183: https://github.com/nabeel2323/scs-platform/pull/183 — `fix(security): scope shipment routes and retire legacy seeder`; merged 2026-11-29 10:54:29Z into develop. Merge commit `7a72353d54ecde8affd9edb1d68c8db64e749357`; 8 files changed (+352/-439).
- Final scope is broader than the initial LOST RTS finding: all eight shipment exception/retry/RTS/return routes now execute their full DB-backed OrdersService path inside `withCallerDatabaseContext(user, ...)`. LOST lookup and transition share the same actor transaction. Merchant shipment access also revalidates active organization membership after checking shipment/order/store lineage; stale activeOrg JWT claims alone do not authorize membership.
- Regression tests cover all eight route actor contexts, LOST cross-tenant fail-closed behavior and inactive/missing merchant membership. Inventory-return fixture includes the new membership query dependencies.
- Retired legacy `apps/api/src/scripts/seed.ts` direct Docker/psql seed and root `b1-migration-test.js` unguarded drop-database harness as fail-closed stubs. Supported seed command remains `pnpm --filter @scs/api db:seed` -> `infra/drizzle/seed-pg.ts`. No Docker/psql/database/migration command was run.
- CI PR-head run 46253300000 succeeded on `29725d3963fad45da4119f49672c0470d6c76c20`, all 10 mandatory jobs passed. Post-merge develop run 46254596601 succeeded on exact merge commit `7a72353d54ecde8affd9edb1d68c8db64e749357`, all 10 mandatory jobs passed. k6 Smoke Test and Trigger Staging Release were skipped in both runs.
- PR #138 remains OPEN/DRAFT/UNMERGED. Preservation ref `preservation/pr138-remediation-2026-11-25` still points to `1eab3800d59c07f3c99605ea7c80601d4ffb4129`; keep preserved, do not merge wholesale or duplicate work already in develop.
- The G-002 operation-to-table matrix is bounded, not exhaustive per-query proof. Direct PostgreSQL/indirect factory and tenant predicate/caller inventory remain active follow-up tasks. Staging release remains disabled because the release workflow does not yet provide the exact target/approval policy expected by purpose-specific CLI guards.
- No DB connection or state mutation, migration, seed, reset, grants/default ACL/RLS change, deployment, provider call or worker activation. Minimize CI; docs-only checkpoint commits use [skip ci]. No reviewers required.

**Next:** continue the repository-wide direct PostgreSQL constructor, alias, subprocess and raw-query/caller inventory from merged develop; resolve only concrete source gaps in one grouped PR. Keep database/release actions on hold.


## 29 November 2026 — demo-data remote Docker context hardening in progress

- New branch `fix/demo-data-docker-target-guard` created from develop `6de3609d9a6110e2183d4e6dd2743632472b8295` after PR #183 merge and exact-head CI success.
- Found `apps/api/src/scripts/demo-data.ts` / package `db:demo` performs bulk psql writes via `docker exec scs-postgres`. Its previous environment/confirmation check did not constrain Docker context; it did not use DATABASE_URL for the actual target. A remote Docker context could bypass the apparent local-only intent.
- Added local Docker endpoint validation to shared `assertLocalUatExecution`: accept local Unix socket, Windows named pipe, or loopback TCP only; reject remote SSH/TCP, unsupported protocol and malformed endpoints. Resolve explicit DOCKER_CONTEXT first (takes precedence over DOCKER_HOST); otherwise respect DOCKER_HOST or inspect the active context. `db:demo` now requires SCS_ENVIRONMENT=development|test, SCS_UAT_CONFIRM=true and existing SCS_DEMO_SEED_CONFIRM=true.
- Unit tests cover accepted local endpoints and rejected remote/unsupported endpoints. No Docker daemon, psql or database command executed.
- Remaining CLI gaps deliberately not patched: migrate-pg identity is advisory and CA optional; platform/catalog seed CLIs lack purpose-specific exact-target gate and CA is optional; read-only audit and migration-ledger verifier lack exact-target guard and CA is optional. Define the local/CI/staging/production invocation and migration-principal policy first; do not add generic guards or run these scripts.
- One grouped PR/CI run after final source/test/doc update; no staging-release workflow. PR #138 remains preserved and unmerged.


## 29 November 2026 — local Docker database tools hardening (PR pending)

- Further source/package audit confirmed `apps/api/package.json` maps `db:reset` to legacy `infra/drizzle/reset.ts`, not the separately guarded `reset-pg.ts`. The actual package reset runner previously dropped all public tables/types with no environment, Docker target or destructive confirmation.
- On `fix/demo-data-docker-target-guard`, `db:reset` now requires development/test, `SCS_UAT_CONFIRM=true`, a validated local Docker endpoint and exact `SCS_DB_RESET_CONFIRM=DROP:<environment>:scs_platform` before any Docker operation.
- Guarded the older `infra/drizzle/migrate.ts` manual runner with development/test + UAT confirmation + local Docker endpoint + exact `SCS_LOCAL_MIGRATION_CONFIRM=APPLY:<environment>:scs_platform`. Current package `db:migrate` remains mapped to `migrate-pg.ts`.
- Guarded `infra/pg-proxy.ts` / `dev:proxy` so it cannot tunnel through a remote Docker context and requires explicit local UAT confirmation before listening.
- Shared `getActiveDockerEndpoint()` reads Docker context metadata only (no daemon connection), respects DOCKER_CONTEXT-over-DOCKER_HOST precedence, and is validated by the local endpoint guard. Demo-data, reset, legacy migration and proxy use the same endpoint resolver.
- Source/tests/docs are grouped for one PR CI run; no Docker, psql, database connection, migration, seed, reset or proxy was executed.


## 29 November 2026 — manual CLI and legacy probe follow-up on PR #184

- Additional package/entrypoint scan confirmed db:reset maps to legacy infra/drizzle/reset.ts; guarded it with exact local destructive token. Also guarded legacy infra/drizzle/migrate.ts and infra/pg-proxy.ts against remote Docker contexts.
- check-merchant-rbac.ts was direct pg read-only but lacked target approval and read-only transaction. It now uses assertStagingReadOnlyAuditTarget, audit actor context, and a READ ONLY transaction with rollback/release cleanup.
- Retired _p12_d01_leak_check.js and _p12_d01_verify.js as fail-closed stubs; they used hard-coded localhost DB endpoints and inserted/deleted test rows without a disposable-target confirmation. Maintained P12 integration specs remain the supported regression path.
- Remaining unresolved source policy gaps are deliberately documented: migrate-pg identity diagnostic nonfatal/optional CA; seed-pg and seed-catalog no exact target/role preflight and optional CA; audit-db-access and verify-migration-ledger are read-only but lack exact target gate and optional CA. Release workflow staging DB invocation does not currently provide the dedicated guard variables, so policy/contract must be designed together before hardening these commands.
- PR #184 has been expanded to include these changes; wait for final head CI and merge only if required checks pass. No DB, Docker, psql, migration, seed, reset, staging or deployment action executed.


## 29 November 2026 — PR #184 merged

- PR #184 `fix(db): guard local Docker database tools` merged to develop at 11:44:21Z. Squash merge SHA: `18ea04dfee43d69f33a86db7004c04676b70ce6e`.
- Final PR CI run 46257142187 succeeded on exact PR head `becef48b63db94403a8fcb24c93f1550b46956e4`; all 10 mandatory jobs passed. k6 Smoke Test and Trigger Staging Release were skipped. Post-merge develop run 46258717324 was queued on exact merge SHA at checkpoint; confirm before claiming merge-commit CI success.
- Merged: local Docker endpoint validation for db:demo, db:reset, legacy local migrate runner and dev:proxy; explicit UAT/destructive confirmation; staging read-only target guard for check-merchant-rbac; retired unsafe P12 direct DB scripts.
- Vercel PR preview attempts for web/admin failed because free daily API deployment quota exceeded (>100/day). These were preview failures, not staging/production releases.
- PR #138 remains open/draft/unmerged at SHA `1eab3800d59c07f3c99605ea7c80601d4ffb4129`; preservation branch points to the same SHA.
- Remaining source policy gaps: migrate-pg identity diagnostics remain advisory and CA optional; seed-pg/seed-catalog lack exact target/role preflight and CA optional; audit-db-access and verify-migration-ledger are read-only but lack exact target approval and optional CA. Design purpose-specific policy alongside release workflow before changing these.
- No database connection/state mutation, Docker, psql, migrations, seeds, reset, role grants/default ACL/RLS, deployment, provider calls or worker activation. Docs-only updates use [skip ci].


## 29 November 2026 — G-002 CLI policy design handoff

- Added `docs/remediation/G-002-CLI-TARGET-POLICY-2026-11-29.md` defining separate environment/target/approval/TLS/role policies for migrations, RBAC seed, catalog seed, read-only audits, migration-ledger verification and bootstrap token issuance.
- Key design decision: do not use one generic permissive guard. Migration needs a controlled DDL migration-owner role; bootstrap and audit roles must remain non-privileged and purpose-limited. Catalog seed must require an explicit profile; standalone production seeding is denied by default.
- Staging release must remain disabled until exact DB target, purpose-specific approval, TLS CA and least-privilege principal contracts are supplied to the release workflow. Do not infer secret names/values or execute against Supabase.
- PR #183 and PR #184 are merged; PR #138 remains open/draft/unmerged and preserved. Final PR #184 CI run 46257142187 passed all 10 mandatory jobs; post-merge develop run 46258717324 is queued on merge SHA 18ea04dfee43d69f33a86db7004c04676b70ce6e as of this checkpoint.
- Remaining CLI assurance gaps are explicitly open in the policy document. G-002 CLI target assurance is not yet fully closed until those policy-specific source/test changes are implemented.


## 29 November 2026 — full API PostgreSQL source-pattern scan and legacy probe retirement

- Scanned all 305 non-scratch/non-test JS/TS source files under `apps/api` at develop base `d2c447ea23c5a9d515190b7a5b23b4ad8d7a4f5d` for direct pg imports/requires, Pool/Client construction, psql subprocesses and child-process execution. All 305 blob fetches succeeded. This is a source-pattern scan, not an AST proof or whole-repository scan.
- Confirmed direct constructor families and purpose guards: DatabaseService runtime/bootstrap pools; migration/seed/catalog CLIs (policy gaps remain); local Docker migrate/reset (local endpoint + explicit confirmations); staging bootstrap scripts (exact target/approval/TLS); read-only staging diagnostics; M5/M6 UAT scripts (local UAT guard); disposable migration harnesses (development/test + explicit confirmation); local admin and bootstrap-token CLIs; read-only audit/ledger verifier.
- Found two overlooked, unguarded historical P12 scripts `apps/api/_p12_d01_rv.js` and `apps/api/_p12_rc_http.js`. Both hard-coded a local DB URL and seeded test orgs/users/orders/payments/refunds without the current local-UAT target guard; neither is a package script. Branch `fix/retire-legacy-p12-db-probes` replaces both with fail-closed compatibility stubs. Do not run them or restore their old code.
- PR #183 shipment actor-scope remediation and PR #184 local Docker guard/legacy retirement are merged. PR #183 CI run `46253300000` passed all 10 mandatory jobs; k6 and staging-release jobs skipped. Latest post-merge develop run `46258717324` was separately checked successful on its commit. Current develop head at start of this scan: `d2c447ea23c5a9d515190b7a5b23b4ad8d7a4f5d`.
- Remaining CLI policy gaps stay open: `migrate-pg.ts`, `seed-pg.ts`, `seed-catalog.ts`, `audit-db-access.ts`, `verify-migration-ledger.mjs`, plus exact staging DB confirmation for bootstrap-token issuance. See `docs/remediation/G-002-CLI-TARGET-POLICY-2026-11-29.md`. Do not invent secret names, role names, grants, or enable staging release. A policy guard must be coordinated with release workflow and purpose-specific least-privilege principals.
- No database/Docker/psql connection or command, migrations, seeds, resets, staging/production operations, grants/default ACL/RLS, deployment, provider call or worker activation occurred. No reviewers required. PR #138 remains open/draft/unmerged and preserved.

**Next:** open one grouped PR for the two retired P12 probes and audit/memory update; let one CI run validate it. Then continue policy implementation only when role/grant and release-workflow contracts are explicit; do not claim G-002 CLI target assurance fully closed yet.


## 29 November 2026 — service-level tenant context inventory

- Enumerated and fetched all 53 `apps/api/src/modules/**.service.ts` files. Recorded structural markers for query operations, transactions, explicit actor contexts, ownership helpers and external I/O, then compared the principal service families with controller scopes.
- Confirmed `TenantDatabaseContextInterceptor` is opt-in, not globally registered. It must be attached to reviewed controllers/methods; it binds the verified JWT user and revalidates non-null active-org membership before the full handler. Services without their own actor helper rely on the upstream interceptor or an already active actor context. Do not call them from new jobs/workers without an explicit worker/system scope.
- Explicit actor-context families include Catalog, Catalog Import/Executor, Identity, Merchant, Audit, Orders, Payments, Operations controls/monitor/worker lease, Carrier Configurations/Credentials/Reconciliation, Catalog Search and Bootstrap. Request-scoped families include Analytics, Inventory, Cart, Returns, Reviews/Disputes, Pricing, Promotions, Store Membership, Notifications and reviewed Admin/Catalog/Shipping routes.
- Confirmed Analytics controller derives userId/orgId from the JWT rather than request body; Promotions public active/nearby projections are distinct from ownership-checked merchant mutation paths.
- PR #183 LOST RTS remediation on develop wraps both discriminator lookup and complete OrdersService state transition in one caller actor context; the shipment→store→order lineage check is enforced before privileged dispatch. Do not invoke `requestAndApproveLostRTS` from an unscoped caller.
- Audit docs updated with scope-preservation rules and remaining CLI policy dependencies. Structural inventory does not prove every SQL predicate or all non-HTTP callers.
- PR #185 merged at `aa160cacbc4f83067e1f369e655e55d88f3869f3`; its PR CI `46269989874` passed all 10 mandatory jobs, k6 and staging-release skipped. Post-merge develop CI `46273379814` was still running at the time of this note; verify final result.
- PR #138 remains open/draft/unmerged. No DB connection, migration, seed, reset, role/grant/default ACL/RLS change, staging release, deployment, provider call or worker activation. Do not infer Supabase database name/role/grants or create new secrets/vars without a verified repository/environment contract.

**Next:** verify run `46273379814`; continue CLI target-policy work only where existing contracts and actual role grants are evidenced. Keep staging release and all database execution disabled pending the required target/role configuration.


## 29 November 2026 — read-only audit CLI target guard (PR pending)

- Branch `fix/g002-readonly-audit-target-guard` created from develop head `f4cd98ee1b4c45e3e7e9d296106efa96ad9db5b1`.
- Hardened `apps/api/scripts/audit-db-access.ts` with pre-connect checks for explicit staging environment, exact expected database, exact approval token, DATABASE_URL and mandatory CA. After connect it verifies actual target, session/effective role, no superuser/BYPASSRLS/CREATEROLE/CREATEDB, no ownership of public schema/tables, and verified TLS via the already-tested read-only audit helper. The inspection remains inside BEGIN READ ONLY and uses the dedicated audit actor.
- Updated manual `.github/workflows/db-access-audit.yml` to pass `SCS_STAGING_READ_ONLY_AUDIT_DATABASE` and `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL` from staging environment variables and shell-check them before running the CLI. Missing config fails before a database connection. Required values must be set to the actual database name and `I_APPROVE_STAGING_READ_ONLY_AUDIT:<actual-db-name>`; they were not inferred or configured.
- Existing `staging-read-only-audit-safety.spec.ts` tests the helper's missing/wrong env/target/approval, wrong DB, unsafe roles, TLS and actor context. No DB connection or staging workflow was executed.
- This closes only the read-only audit entrypoint gap when its staging environment variables are configured. Migration, RBAC seed, catalog seed and release ledger-verifier policies remain open because exact migration/seed roles, grants and workflow contract are not evidenced.

**Next:** run one consolidated PR CI; merge only if all required jobs pass. Do not dispatch the read-only staging workflow. Continue purpose-specific migration/seed policy only after actual role grants and staging environment configuration are established.


## 29 November 2026 — read-only staging audit guard merged

- PR #186 `fix(db): enforce exact staging target for read-only audit` was squash-merged to develop at `bbb41230d5c1722f727cb67214f3a295a7b4da56`.
- PR CI run `46274133882` completed SUCCESS on exact PR head `7584649a8830bfdf00764b9161027e73de13f8b2`: all 10 mandatory jobs passed (Mobile, Lint/Typecheck, Unit/Coverage, Boundary Lint, Web/Admin, Migration Full Apply, Integration, Contract/Codegen, Build, Container Build/Smoke); k6 and staging release were skipped. No post-merge run was returned for the merge commit at the time checked.
- `audit-db-access.ts` now requires explicit staging environment, exact target database, exact approval token, DATABASE_URL and verified CA before connecting; after connection it validates the actual database/session/effective role/role flags/schema ownership/TLS, then begins READ ONLY and sets the audit actor. The manual read-only audit workflow validates both protected staging environment variables before invoking the CLI.
- Required staging environment variables are `SCS_STAGING_READ_ONLY_AUDIT_DATABASE` and `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL=I_APPROVE_STAGING_READ_ONLY_AUDIT:<actual-database-name>`. They were not inferred or configured. The workflow was not dispatched; no staging database connection was made.
- This closes only the standalone read-only audit entrypoint policy gap once the actual environment variables are configured. Migration, RBAC seed, catalog seed, migration-ledger verifier/release contract and bootstrap-token exact staging target remain open. Do not invent database/role/grant values or enable staging release.
- PR #183 shipment actor-scope remediation remains merged; PR #138 remains OPEN/DRAFT/UNMERGED and preserved. No database, deployment, worker, provider or staging mutation occurred.

**Next:** define purpose-specific migration and seed principal grants from actual repository migration/seed operations and verified environment contracts. Implement fail-closed checks only where role/target values are evidence-backed; otherwise retain the blocked release path and document the exact missing configuration. Keep the migration-ledger verifier coupled to the release workflow's separate read-only principal.


## 29 November 2026 — bootstrap-token staging target guard (PR pending)

- Branch `fix/bootstrap-token-staging-target-guard` from develop head `8362a39d7971b264fecd35ca7817a09895a273fa`.
- Hardened `apps/api/src/scripts/bootstrap-issue-token.ts` so staging token issuance calls the existing `assertStagingBootstrapTarget` on the same connected Client before BEGIN/lock/token/audit writes. This requires `SCS_STAGING_BOOTSTRAP_CONFIRM=true`, exact `SCS_STAGING_BOOTSTRAP_DATABASE`, exact `SCS_STAGING_BOOTSTRAP_APPROVAL=I_APPROVE_STAGING_BOOTSTRAP:<database>`, verified TLS, matching session/effective identity, non-superuser/non-BYPASSRLS/non-CREATEROLE/non-CREATEDB and no public schema/table ownership.
- Extracted the check as exported `assertBootstrapTokenTarget` and added `apps/api/src/__tests__/unit/scripts/bootstrap-issue-token.spec.ts` for successful approval, missing approval, wrong connected database, and unsafe role/TLS. Updated CLI help/docs with the staging variables.
- No new secret or variable was created and no actual database name was inferred. No DB connection, token issuance, migration, seed, staging workflow, deployment or production operation occurred.
- PR #186 read-only audit guard is merged at `bbb41230d5c1722f727cb67214f3a295a7b4da56`; its PR CI run `46274133882` passed all 10 mandatory jobs; no staging workflow dispatched. PR #138 remains open/draft/unmerged and preserved.

**Next:** validate this grouped code/test/doc change with one PR CI run. Then continue purpose-specific migration and seed target/identity gates; actual migration/seed role names, grants, and protected staging environment configuration must remain external prerequisites, not guessed values.


## 29 November 2026 — PR #187 merged; ledger verifier target guard in progress

- PR #187 `fix(bootstrap): require exact staging target for token issuance` merged to develop at `57be24ebb34733cc5be5c9fe8ee243435e43d651`. Its exact PR head `16b2ebb6504481b8694e86ebfc08428409e978ed` CI run `46279426136` passed all 10 mandatory jobs; k6 and staging release were skipped. Post-merge develop push CI run `46281792071` was in progress at the time of this checkpoint. The staging release trigger in `ci.yml` remains explicitly hard-disabled by `false &&`.
- Bootstrap token staging now reuses the exact same-session staging bootstrap target check: explicit target name and approval, verified TLS, matching session/effective role, and restricted role/ownership. No database or token operation was executed.
- Current branch `fix/g002-readonly-ledger-target-guard` adds target-bound, transaction-bound read-only checks to `verify-migration-ledger.mjs`: staging requires existing read-only audit target/approval variables and mandatory CA before connection; test mode requires explicit confirmation, exact database and loopback host. The verifier begins READ ONLY, validates the same session's database/role/TLS, sets audit actor, and uses one checked client for every ledger query.
- Updated `.github/workflows/release.yml` so the read-only validate job checks the existing staging audit database/approval variables before database-release and passes them to the verifier. Missing/mismatched values fail closed before a database connection. No new secret or variable value was invented or configured.
- Updated integration tests to pass explicit disposable test target data and cover missing staging approval without a connection. Need inspect script/test details, then run one PR CI, fix all failures in one grouped pass, and merge only if all mandatory jobs pass.
- Remaining G-002 closure items: purpose-specific migration runner DDL capability/identity contract; standalone platform RBAC seed target/role/table privileges; catalog seed target/profile/role policy. Migration 0013 pg_partman and migration 0076 anon/authenticated role creation mean the migration policy cannot assume ordinary non-owner/no-CREATEROLE privileges. Need reconcile migration preconditions and supported Supabase role contract from source/config evidence; do not guess DB names, role identities, grants or protected variables.
- No staging/production DB connection, migration, seed, reset, token issuance, deployment, provider call, worker activation, role/grant/default ACL/RLS change or staging release. No reviewers required; PR #138 remains open/draft/unmerged and preserved.


## PR #188 review correction — separate read-only audit credential

- Final cross-check found the release workflow was still passing `STAGING_DATABASE_URL` (migration credential) to the ledger verifier, which correctly rejects owner/privileged roles. Fixed the current PR branch to require a separate protected staging secret `STAGING_READ_ONLY_AUDIT_DATABASE_URL` and explicitly use it for both `verify-migration-ledger.mjs` in `release.yml` and the manual `db-access-audit.yml` workflow.
- The secret is not configured/inferred. Release validation checks presence before DB operations; the read-only script then validates exact DB/approval, role flags, ownership and TLS. This avoids falsely describing the migration credential as a dedicated audit principal.
- No staging workflow, database connection or mutation occurred.


## PR #188 final safety correction — explicit audit role

- Strengthened the dedicated read-only audit contract: staging now requires `SCS_STAGING_READ_ONLY_AUDIT_ROLE`; connected `session_user` and `current_user` must both equal it. The helper unit tests cover missing and mismatched role values.
- Passed the exact role variable through both `db-access-audit.yml` and the release validate/database jobs. The separate `STAGING_READ_ONLY_AUDIT_DATABASE_URL` secret is used for ledger verification and the manual audit; it is never substituted with the migration credential.
- No role name or secret value was inferred/configured. Missing values fail before DB connection. No staging audit/release was dispatched.


## 29 November 2026 — integration plan reaffirmed; PR #188 merged; PR #189 validation checkpoint

The owner reaffirmed the ordered integration plan and authorized continuation without step-by-step approval requests. Standing sequence:

1. Complete the current G-002 work, starting with PR #188 and its dependent migration/seed protections.
2. Finish the remaining G-002 target/identity/privilege policy gaps with source-evidenced role contracts.
3. Preserve PR #138; extract only genuinely unique and safe implementation in bounded slices. Never merge PR #138 wholesale or reimplement changes already merged to develop.
4. Consolidate completed, validated work on develop and run one grouped mandatory CI campaign rather than many CI runs for tiny changes.
5. Stabilize develop and review main-only commits/migrations/production readiness.
6. Only then create a dedicated develop-to-main release PR. Do not merge develop into main before the release candidate is validated and the four main-only commits are reconciled.

PR #188 status correction:
- PR #188 `fix(db): bind migration ledger verifier to approved target` is CLOSED/MERGED into develop.
- Exact PR head: `5f22ae6159f652854a3fd233a17dcbb293deedbd`; merge commit: `fde82cc95f6b217a9ad7e58556569761eac4016c`.
- Post-merge develop CI run `46282881756` completed SUCCESS; all 10 mandatory jobs passed (Lint/Typecheck, Mobile, Integration, Boundary Lint, Web/Admin, Migration Full Apply, Unit/Coverage, Build, Contract/Codegen, Container Build/Smoke). k6 and staging release were skipped as expected.
- Dedicated read-only audit URL is `STAGING_READ_ONLY_AUDIT_DATABASE_URL`; exact role variable is `SCS_STAGING_READ_ONLY_AUDIT_ROLE`; these are separate from the migration credential. Do not invent or configure the actual protected secret/variable values.
- Vercel web/admin commit statuses reported deployment-rate-limit failures; these are external preview-provider failures and do not negate the passing mandatory GitHub Actions jobs.

PR #189 current status:
- PR #189 `fix(db): enforce migration and seed CLI target policies` is OPEN, non-draft, base `develop`, head branch `fix/g002-migration-rbac-catalog-target-guards`.
- Exact head: `234868e19d640aa0d07b15253c225ca262d599c3`; base is the PR #188 merge commit `fde82cc95f6b217a9ad7e58556569761eac4016c`.
- Branch comparison against develop: 31 commits ahead, 0 behind; 15 changed paths.
- Exact-head CI run `46287745589` (run #1860) completed SUCCESS. All 10 mandatory jobs passed; k6 and staging release skipped. No staging/production DB connection, migration, seed, deployment, provider call or worker activation was performed.
- Scope includes a shared purpose-specific target guard for migration/RBAC seed/catalog seed, explicit staging/test/development target and role configuration, exact approvals, verified staging TLS, same-session database/role checks, migration prerequisites (anon/authenticated/pg_partman), RBAC/catalog table privilege allowlists, explicit catalog profile, and coordinated CI/release workflow configuration.
- Do not merge PR #189 solely because CI is green. Continue code review against actual migration/seed SQL and migration capability requirements. In particular, verify the catalog seed's actual table/privilege needs, migration DDL ownership/capability assumptions and any role membership/inherited privileges; ensure release workflow's per-purpose credentials and target variables fail closed. No protected values or database grants should be guessed.
- The staging release remains hard-disabled in `.github/workflows/ci.yml` (`false &&` safety hold). Keep it disabled. PR #189's workflow configuration is a guard contract, not permission to activate staging.

PR #138 preservation:
- PR #138 remains OPEN / DRAFT / UNMERGED. Never merge it wholesale. Keep its source and preservation refs intact; review only genuinely unique, non-scratch changes against current develop.
- Latest PR metadata still shows draft/open. Do not recreate work already present in develop or the focused merged PRs.

Branch promotion checkpoint:
- Current comparison `main...develop` is DIVERGED: develop is 489 commits ahead of main, while main is 4 commits ahead of develop (300 file entries in compare response). These four main-only commits must be identified and reconciled before any release PR.
- No develop-to-main merge or release PR is authorized at this stage. Complete G-002, preserve PR #138, stabilize develop, then reconcile the four main-only commits and validate release/rollback readiness before proposing promotion.
- Keep the no-reviewer-request instruction. Batch source/test/workflow changes and avoid unnecessary CI runs for documentation-only or tiny edits.
## 29 November 2026 — PR #189 hardening review and project-memory update

- Project owner reaffirmed that the assistant should continue the ordered SCS integration plan without requesting approval for each routine step. Keep PR #138 preserved; complete G-002; consolidate validated work on develop; stabilize and reconcile main-only commits; only then prepare a develop-to-main release PR. No direct develop-to-main merge now.
- PR #188 was confirmed merged at fde82cc95f6b217a9ad7e58556569761eac4016c; post-merge develop CI run 46282881756 passed all 10 mandatory jobs. k6 and staging release were skipped. Vercel preview statuses showed external build-rate-limit failures.
- PR #189 fix(db): enforce migration and seed CLI target policies remains open, non-draft, base develop. Initial exact head 234868e19d640aa0d07b15253c225ca262d599c3 passed all 10 mandatory CI jobs in run 46287745589; this is not the latest head after subsequent security review edits.
- Review identified that target verification should also compare the database name in the PostgreSQL URL before opening a connection. Added assertDatabaseUrlTarget to apps/api/infra/drizzle/cli-target-guard.ts and a regression test that rejects a mismatched URL database path. This is pre-connect validation; connected-session database/role checks remain mandatory.
- Further least-privilege review found table-level allowlist checks alone do not explicitly detect column-level INSERT/UPDATE grants, public-schema CREATE capability, or public sequence privileges. The current PR #189 head additionally checks has_any_column_privilege, rejects public schema CREATE and public sequence privileges for RBAC/catalog seed principals, and adds unit regression coverage. The role must still be checked on the connected session; these checks do not create or grant any privileges.
- Current latest PR #189 head after these grouped edits: 401a527708d7c7ecae9558337f7117dd783687b6. Exact-head CI has not yet been returned for this newest commit. Do not merge PR #189 until exact-head mandatory CI passes and review of migration DDL ownership/capability, RBAC/catalog table and column privileges, sequence/schema rights, workflow secret/variable contracts and source SQL is complete.
- PR #189 remains ahead of develop by 31 commits as of its last compare before the two security follow-up edits; refresh comparison after CI. No protected staging values, credentials, role grants or DB target names were invented/configured.
- No staging/production DB connection, migration, seed, reset, deployment, provider call, worker activation, role/grant/RLS/default-ACL change or staging release was performed. The CI staging-release trigger remains hard-disabled.
- PR #138 remains OPEN/DRAFT/UNMERGED and protected. Current branch promotion compare remains diverged: develop 489 commits ahead of main, main 4 commits ahead of develop. Review those four main-only commits before any release PR.


## PR #189 branch memory synchronization

Latest develop project-memory content is incorporated below, followed by the PR-specific implementation history so that the PR branch does not overwrite newer develop handoff instructions during merge.

## 29 November 2026 — migration/RBAC/catalog CLI guard implementation in progress

- PR #188 `fix(db): bind migration ledger verifier to approved target` merged to develop at `fde82cc95f6b217a9ad7e58556569761eac4016c`; exact PR head CI run `46282881756` passed all 10 mandatory jobs. k6 and staging release were skipped. It uses a separate `STAGING_READ_ONLY_AUDIT_DATABASE_URL` and exact read-only role/database/approval; never substitute the migration credential.
- Branch `fix/g002-migration-rbac-catalog-target-guards` created from that develop head. Added shared purpose-specific target guard and applied to `migrate-pg.ts`, `seed-pg.ts`, `seed-catalog.ts`; added unit tests and CI/release workflow contracts.
- Staging migration target contract: `SCS_STAGING_MIGRATION_DATABASE`, `SCS_STAGING_MIGRATION_ROLE`, exact `I_APPROVE_STAGING_MIGRATION:<db>:<role>`; mandatory CA and same-session database/session/effective-role checks. Missing `anon`/ `authenticated`/ `pg_partman` prerequisites require connected role capability and a second exact elevated migration approval. This intentionally does not apply read-only role restrictions to a migration owner.
- Staging RBAC seed has separate `STAGING_RBAC_SEED_DATABASE_URL`, exact DB/role/approval vars, and helper checks non-privileged/non-owning role with SELECT/INSERT on only permissions, roles and role_permissions. Release validate job fails before database-release if any required value is missing/mismatched.
- Catalog seed requires explicit `CATALOG_SEED_PROFILE`; demo profile is denied on staging. Staging catalog role is exact-target checked and constrained to categories ownership plus catalog allowlist SELECT/INSERT/UPDATE grants; demo-only tables are added only for local/test demo runs.
- CI migration gate now supplies explicit test environment, exact disposable database `scs_test`, role `scs`, and confirmation.
- All staging names/role identities/approval variables and new RBAC seed URL are source contracts only, not configured. No DB connection or staging workflow; CI release trigger remains `false &&`. No migration, seed, deploy, provider or worker action.
- New unit suite `database-cli-target-guard.spec.ts` covers target/role/approval, loopback, elevated migration prerequisites, RBAC and catalog grants. One consolidated PR CI run is expected.
- PR #138 remains OPEN/DRAFT/UNMERGED and preserved. No reviewers required. G-002 remains open until protected staging environment config and actual migration/seed role capabilities are verified through approved paths.

**Next:** open one grouped PR, run its single CI, repair all failures together, merge only if all 10 mandatory jobs pass. Continue the all-query AST/caller matrix without touching DB or staging. Keep release hard-disabled.


## 29 November 2026 — PR #189 final grant and compatibility corrections

- Continued `fix/g002-migration-rbac-catalog-target-guards` after the initial CI run started. Added a full public-table grant inventory for RBAC and catalog seeding, rather than merely checking required grants: RBAC writes are restricted to permissions/roles/role_permissions; catalog DML is restricted to the explicit catalog table allowlist. Both roles are non-privileged and non-owning.
- Moved platform category partial unique index DDL from `seed-catalog.ts` to new migration `0078_platform_category_slug_uniqueness.sql`, with a duplicate-slug preflight. Catalog seed role no longer owns categories or performs DDL.
- Added local container hostname support only via explicit `SCS_LOCAL_DATABASE_HOSTS`; updated `.env.example` and local prod-like Compose migration service to identify local database/role/confirmation explicitly. Test targets remain loopback-only.
- Replaced the `db:bootstrap:staging` command chain with `scripts/bootstrap-staging.ts`: preflight uses bootstrap DATABASE_URL; RBAC seed uses separate `STAGING_RBAC_SEED_DATABASE_URL`; four existing bootstrap writers use original bootstrap URL. No database connection was made by the orchestrator.
- Added explicit `db:seed:catalog:production` script and staging target equality check for migration/RBAC/read-only audit. Release validate now requires same DB, three distinct role names and three distinct credential URLs.
- The first PR #189 CI run `46286259163` on earlier head `78d19f7048aa0ed1db4ca03d1319b01b67647c5f` had Lint/Typecheck, Mobile, Web/Admin, Migration Full Apply and Boundary Lint passing; Integration and Unit/Coverage were still in progress when this note was added. It does not validate the later compatibility/grant/migration changes; wait for the new head's consolidated CI.
- No staging variables/secrets/role grants were configured, no DB connection/migration/seed/reset/deployment/provider/worker action occurred. Release trigger remains hard-disabled. PR #138 remains open/draft/unmerged and preserved.

**Next:** inspect the latest PR #189 head and all CI runs, allow one consolidated CI for the final grouped diff, fix failures in one pass, then merge only if all 10 mandatory jobs pass. Verify post-merge develop CI. Continue only evidence-backed CLI closure; do not enable staging release.


## 29 November 2026 — PR #189 migration 0078 CI correction

- Corrected the TypeScript typecheck issue in `cli-target-guard.ts` by narrowing the privilege-key map to the SELECT/INSERT/UPDATE key union. The corrected head is `4d19f48c799df63b528fdb604ea2e7df438865b9` before this follow-up.
- CI run `46287352831`: Lint & Typecheck and Mobile passed; Boundary Lint passed. Migration Full Apply failed only at new migration 0078 because the current migration runner split the PL/pgSQL dollar-quoted DO block as an unterminated string. Its dry-run validated order but did not execute SQL. Changed 0078 to a single plain CREATE UNIQUE INDEX statement; duplicate global slugs will now raise PostgreSQL's native unique-index error and rollback.
- Reconciled stale CLI audit note: `audit-db-access.ts` and `check-merchant-rbac.ts` already use the exact staging read-only audit target/role/TLS helper and READ ONLY actor-scoped transactions. Do not report those as unguarded.
- No staging DB or external DB was connected to; failure was in disposable CI PostgreSQL only. No release/deploy/provider/worker action.

**Next:** allow one final consolidated CI run for the corrected migration 0078 and then merge PR #189 only if all 10 mandatory jobs pass. Keep release disabled and PR #138 preserved.

## 29 November 2026 — follow-up hardening

- Added pre-connect comparison of the database name embedded in DATABASE_URL against the exact approved database name; mismatched paths fail before opening a PostgreSQL connection.
- Extended RBAC/catalog seed privilege inventory to detect column-level INSERT/UPDATE grants, public schema CREATE privilege, and public sequence privileges. Added unit regression coverage for the newly checked boundaries.
- Latest exact-head CI must be obtained for the current PR head; the earlier green run 46287745589 was on the prior head and is not proof for these follow-up changes.
- PR #138 remains open/draft/unmerged. No staging release or database operation is authorized.

---

## Latest continuation checkpoint — 30 November 2026 (reset-target hardening CI green; worker branch deduplicated)

- Verified final GitHub Actions after the direct reset-target hardening:
  - Develop run #1902 (`46313448137`), exact head `4d3323c37eaab9a8f7c45ea01571b4da8ba8406e`, completed SUCCESS. All 10 mandatory jobs passed: Lint & Typecheck, Mobile, Web/Admin, Integration Tests, Unit/Coverage, Boundary Lint, Migration Full Apply, Contract/Codegen, Build, and Container Build & Smoke. k6 and staging release were skipped as expected.
  - Main run #1898 (`46313037020`), exact head `e0cd486ec5198d1a7b509a1d3d30142a4d2741db`, completed SUCCESS. All 10 mandatory jobs passed; k6 and staging release were skipped.
- The legacy direct PostgreSQL reset hardening is present on develop: `reset-pg.ts` now imports the isolated `reset-target-safety.ts` policy; staging/production and remote hosts are denied; exact local/test DB path, role and destructive confirmation are required; connected database and session/effective role are checked before any destructive transaction. Unit coverage is in `reset-target-safety.spec.ts`. No reset or database connection was executed.
- Reconciled the historical branch `fix/g002-carrier-worker-tenant-scope-20261128` against current develop. It is 8 commits ahead / 145 behind, but all eight changed source/test files are byte-for-byte content-equivalent to current develop (carrier reconciliation, tracking poller, tenant-context helper and related unit/integration tests). There is no unique implementation to cherry-pick or reimplement. Preserve the branch as historical evidence; do not merge it or create a redundant PR.
- Confirmed `seed-pg.ts` and `seed-catalog.ts` now call `resolveDatabaseCliTarget`, use purpose-specific pool options, and run `assertConnectedDatabaseCliTarget` before seeding. The previous notes about missing seed CLI target preflight are superseded. Staging role/grant policy is purpose-specific in `cli-target-guard.ts`; no seed was executed.
- Current read-only diagnostic entrypoints `check-staging-users.ts` and `check-merchant-rbac.ts` now use the shared exact staging read-only audit target guard, verified CA TLS, READ ONLY transaction and audit actor. The user diagnostic reports aggregate counts only; it no longer prints phone/email/name. No diagnostic was run against staging.
- Main manual audit workflow is now verified at `e0cd486ec5198d1a7b509a1d3d30142a4d2741db`: it pins the reviewed audit source to immutable commit `91165090639405e4d2aca4b0eb0f4906a2464a31`, uses the dedicated read-only audit URL and exact database/role/approval variables, requires CA TLS and invokes `pnpm --filter @scs/api exec tsx scripts/audit-db-access.ts`. Develop's workflow checks out the selected immutable dispatch revision and invokes the same guarded CLI. Neither workflow was dispatched; no database connection occurred.
- Branch ancestry is reconciled: main is an ancestor of develop; current compare is develop 519 commits ahead / 0 behind main. This is not release promotion. Do not merge develop wholesale into main.
- PR #190 remains OPEN / DRAFT / UNMERGED at head `7f4d8a4b7018f9512cd78cdc58d1381af1054970`; do not merge until the platform-wide money-scale policy and legacy-data compatibility plan are resolved. PR #175 remains CLOSED as superseded. PR #138 remains OPEN / DRAFT / UNMERGED at head `1eab3800d59c07f3c99605ea7c80601d4ffb4129`; never merge it wholesale.
- Next: continue the bounded G-002 review of worker/scheduled/listener actor context, remaining outbox publisher call chains and the direct PostgreSQL constructor/import inventory. Keep source-only/read-only boundaries. Do not activate workers, dispatch staging audit, query or mutate shared databases, run migrations/seeds/resets, change grants/default ACL/RLS, deploy/restart, call providers, rotate credentials or release. User requests autonomous progress without routine per-step confirmation; avoid redundant CI and no reviewers are required.


## 30 November 2026 — G-002 worker and outbox scheduled-caller review (source-only)

- Inspected all 12 worker/lease/outbox-named TypeScript source files in the current API tree: OutboxDispatcher/module, worker lease service/count monitor, auto-complete worker, payment-proof cleanup worker, return-expiration worker, carrier reconciliation service, carrier tracking poller and ShippingCarrierWorker, plus the worker lease constants.
- No new unscoped scheduled database write or outbox publisher was confirmed in this bounded worker pass:
  - AutoCompleteWorker wraps claim, completion processing and the claim-release finally path in DatabaseService.withActorContext; nested releaseClaim() runs before the enclosing worker actor scope exits.
  - WorkerLeaseService wraps lease create/acquire/renew/fence/read/release and metrics reads in worker actor context; its explicit operator forceExpire path uses a system actor context.
  - ReturnExpirationWorker wraps claim, heartbeat, alert, pause/control, processing and lease release in worker context. The nested return-row read occurs during processExpiration, which is invoked inside that worker scope.
  - CarrierReconciliationService and CarrierTrackingPoller use worker context for claim and per-shipment work. Shipment tenant resolution derives the authoritative org from the store and verifies order/store lineage before tenant-scoped processing.
  - ShippingCarrierWorker wraps outbox claim/recovery/ack/failure and shipment/credential/webhook operations in worker context; its carrier-only event ownership remains explicit.
  - PaymentProofCleanupWorker is disabled unless PAYMENT_PROOF_CLEANUP_WORKER_ENABLED=true; its PaymentsService cleanup method applies a dedicated proof-cleanup worker actor context to claim/commit/clean/retry database operations. No worker was enabled or activated.
  - PaymentProofCleanupWorker storage head/delete calls are external object-storage operations; the worker itself has no direct database client constructor.
  - WorkerCountMonitor is a pure evaluator; lease data is supplied by WorkerLeaseService. OutboxDispatcher remains a transactional writer and deliberately has no generic polling/dispatch consumer.
- seed-pg.ts and seed-catalog.ts source review confirms purpose-specific pre-connect target resolution, pool options and post-connect identity/privilege/grant validation. Their historical missing-guard note is superseded. No seed was run.
- Historical carrier-worker branch comparison was also verified: all 8 branch-only commits' changed files are content-identical to current develop; no cherry-pick is needed. The branch remains 8 ahead / 145 behind by commit graph only.
- This is a bounded named-worker review, not proof that every detached callback, direct service invocation, module lifecycle hook or dynamic import across all 648 API source files has been audited. Continue with remaining outbox publisher call chains and repository-wide direct connection factory inventory; do not claim exhaustive coverage.
- Safety: source inspection only. No staging/shared DB connection or query, seed/migration/reset, worker activation, external storage operation, provider call, deployment, restart, grant/ACL/RLS change or release occurred.


## 30 November 2026 — additional direct PostgreSQL CLI scan (M6 local UAT)

- Continued the direct pg.Pool/pg.Client constructor review across remaining M6 operational scripts. Confirmed m6-clean.ts, m6-diag.ts, m6-fix-cart-constraint.ts, m6-get-otp.ts, m6-restore-admin.ts, m6.1-inventory-concurrency.ts and m6.1-security-regression.ts all call assertLocalUatExecution before constructing their database pools. The guard requires explicit development/test environment and UAT confirmation and rejects remote DB/API/Redis/Docker targets as applicable.
- m6-env-check.ts and scripts/bootstrap-staging.ts contain no direct pg.Pool/pg.Client constructor in the inspected source; bootstrap-staging delegates to the separately guarded staging bootstrap path.
- Reconfirmed audit-db-access.ts invokes the exact staging read-only target helper before opening its read-only transaction, while verify-migration-ledger.mjs validates staging or disposable test target configuration before pool creation and verifies connected identity inside a READ ONLY transaction.
- This closes the listed M6 local-UAT constructor candidates only. The repository-wide direct connection factory/import inventory remains provisional; do not describe it as exhaustive until every source blob and dynamic/indirect factory is checked.
- No M6/UAT script, migration, seed, audit, reset or bootstrap was executed. No database connection, shared environment operation, worker activation, deployment or release occurred.


## 30 November 2026 — branch ancestry count refresh

- After the three documentation-only [skip ci] checkpoints added during this continuation, GitHub compare reports develop 522 commits ahead of main and 0 behind. Main remains an ancestor; this is not approval to promote develop. Latest code-validation run remains develop #1902 SUCCESS on code head 4d3323c37eaab9a8f7c45ea01571b4da8ba8406e; subsequent commits only append project-memory documentation and intentionally skip CI.


## 30 November 2026 — M5 UAT and staging-bootstrap entrypoint follow-up (source-only)

- Rechecked the live GitHub state before continuing. Develop CI run #1902 (`46313448137`) passed all 10 mandatory jobs on code head `4d3323c37eaab9a8f7c45ea01571b4da8ba8406e`; k6 and staging release were skipped. Main CI #1898 (`46313037020`) passed all 10 mandatory jobs on `e0cd486ec5198d1a7b509a1d3d30142a4d2741db`. The latest develop ref subsequently includes documentation-only checkpoint commits; no code-validation claim is made for a different source tree. Combined status on the current develop ref exposes only external Vercel free-plan build-rate-limit failures, not GitHub Actions failures.
- Reviewed the remaining named M5/M6 UAT PostgreSQL constructor candidates: `m5-roundtrip-check.ts`, `m5-uat-run.ts`, `m5-uat-verification.ts` and `m6-uat-run.ts` all invoke `assertLocalUatExecution` before constructing their Pool. The guard requires explicit development/test environment and `SCS_UAT_CONFIRM=true`, and validates local-only DB/API/Redis/Docker targets. This closes those listed candidates only; it is not an exhaustive repository-wide connection-factory proof.
- Rechecked staging bootstrap preflight paths: `verify-staging-bootstrap-target.ts` validates the connected client with `assertStagingBootstrapTarget`; `check-staging-merchant-bootstrap.ts` validates the connected pooled client and establishes the staging bootstrap actor context; platform/RBAC/merchant/staff/store bootstrap writers call the same exact staging target and actor-context helpers before writes. No script was run and no credentials or targets were configured.
- Existing seed/migration safeguards remain in place: `seed-pg.ts` and `seed-catalog.ts` perform purpose-specific pre-connect target resolution and post-connect identity/privilege validation; migration and reset paths retain their distinct target policies. No seed, migration, reset, bootstrap, audit or database connection/query was executed.
- Outbox follow-up: the current generic `OutboxDispatcher` remains writer-only and logs that polling is disabled; non-carrier rows must remain PENDING until a real adapter exists. `ShippingCarrierWorker` remains the sole owner of `shipping.carrier.*`. The 25-Nov event ownership inventory is a bounded publisher scan, not a complete repository-wide dynamic publisher/event-history reconciliation; do not enable a generic consumer or claim all publishers are mapped.
- PR #138 remains OPEN/DRAFT/UNMERGED and is not a merge candidate; the 28-Nov directional tree review found no demonstrated source-only runtime implementation to extract. PR #190 remains OPEN/DRAFT/UNMERGED because ISO minor-unit arithmetic conflicts with legacy fixed-/100 and *100 paths without per-record scale metadata. Main remains an ancestor of develop (latest live compare: 523 ahead / 0 behind); this is not release promotion. Do not merge develop into main.
- Next bounded work: continue the remaining repository-wide direct PostgreSQL constructor/import and indirect factory inventory, then reconcile every outbox publisher call chain against the ownership map. Keep the work source-only/read-only, batch meaningful changes, and avoid redundant CI. No reviewer request, staging/shared DB operation, worker activation, deployment, restart, grant/ACL/RLS change, provider call or release occurred.


## 30 November 2026 — PR #191 merged; post-merge CI queued

- PR #191 `fix(security): preflight operator database targets before connecting` was reviewed and squash-merged to `develop` at `88b65859f0cb7e278df359a81432b9d0bc817097`. It contains 16 files / 441 additions / 37 deletions and consolidates pre-connect guards for all staging bootstrap writers and verification, read-only staging audits, and the bootstrap-token CLI.
- Exact PR-head CI run #1911 (`46358685916`) completed SUCCESS on `9ea78dedd03c9a4b49c026b20becbf6c506ad467`: all 10 mandatory jobs passed (Lint & Typecheck, Mobile, Unit/Coverage, Migration Full Apply, Boundary Lint, Web/Admin Tests, Integration Tests, Build, Contract Spec & Codegen, Container Build & Smoke). k6 and staging release were skipped as expected.
- Review confirmed that pre-connect environment, explicit approval, exact URL database path and CA material checks run before Pool/Client construction; existing connected-session database/role/TLS/privilege/ownership and actor-context checks remain. Unit coverage was added for the new preflight policies.
- Post-merge develop CI run #1912 (`46361513111`) was created on exact merge commit `88b65859f0cb7e278df359a81432b9d0bc817097`; it was QUEUED at checkpoint time, with Lint & Typecheck queued and Mobile in progress. Recheck this exact run before claiming post-merge validation.
- No staging/shared DB connection/query, bootstrap, read-only audit, seed, migration, reset, grant/ACL/RLS change, worker activation, deployment, provider call, credential change or release occurred. Staging release remains disabled.
- PR #138 remains OPEN/DRAFT/UNMERGED and must never be merged wholesale. PR #190 remains OPEN/DRAFT/UNMERGED pending resolution of platform-wide monetary scale and legacy-data compatibility. Do not promote develop to main; main remains the release boundary.
- Next: verify post-merge run #1912, then continue the bounded repository-wide direct PostgreSQL constructor/import and indirect factory inventory and outbox publisher/consumer ownership reconciliation. Keep source-only/read-only boundaries, batch meaningful changes, and avoid unnecessary CI.


## G-002 continuation — 30 November 2026 20:18 (worker actor-scope spot check)

- Refreshed GitHub state: `develop` = `d3267d97625e40d456a41a15a313d02a9d8ead53`; `main` = `e0cd486ec5198d1a7b509a1d3d30142a4d2741db`. Keep the branches separate; no promotion or merge.
- PR #193 remains OPEN / DRAFT / UNMERGED; exact-head Actions run #46465491724 passed all 10 mandatory jobs (Lint & Typecheck, Mobile, Web/Admin, Unit/Coverage, Migration Full Apply, E6 Boundary Lint, Integration, Contract/Codegen, Build, Container Smoke). k6 and staging release were skipped.
- PR #195 remains OPEN / DRAFT / UNMERGED; exact-head Actions run #46451381524 passed the same 10 mandatory jobs. k6 and staging release were skipped. Do not mark either PR ready or merge automatically.
- PR #138 remains OPEN / DRAFT / UNMERGED and currently reports mergeable=false. Preserve it; do not rebase/merge/reset or duplicate its implementation. PR #182 is closed; PR #190 currency work and PR #192 outbox work remain separate open draft workstreams.
- Source-only G-002 spot check reviewed `PaymentProofCleanupWorker` -> `PaymentsService.cleanupStaleProofUploads`: service creates a dedicated proof-cleanup worker identity and wraps claim transaction, payment-reference lookup, intent updates and retry-state writes in `runWithProofCleanupActor` / `DatabaseService.withActorContext`. The timer itself does not bypass the actor-context boundary.
- Reviewed `AutoCompleteWorker`: claim, canonical completion processing and conditional claim release are invoked under worker actor context; the service's fenced completion path remains canonical. Reviewed `ReturnExpirationWorker`: lease acquisition/renewal, pause checks, fenced batch and release use its worker-context wrapper. Reviewed `ShippingCarrierWorker`: carrier namespace claim/recovery is platform-worker work; per-shipment handling remains the separate exact-org context boundary already covered by PR #179 and prior audit.
- `OutboxDispatcher` remains writer-only and deliberately non-polling; no generic delivery is inferred. Carrier events remain exclusively owned by `ShippingCarrierWorker`.
- No new confirmed actor-context defect was established in these sampled scheduled workers. This is a bounded spot check, not an exhaustive audit of every worker or every publisher call chain. Continue with the remaining direct/indirect PostgreSQL factory inventory and publisher caller-chain matrix; only implement proven gaps.
- No database or staging/production system was contacted; no migration, seed, reset, deployment, release, provider call, worker activation or DB backup was performed. No CI was dispatched by this audit; the cited PR CI runs already existed.


## G-002 continuation — 30 November 2026 22:5x (connection-factory and outbox source review)

- Refreshed baseline: `develop` was at `d3267d97625e40d456a41a15a313d02a9d8ead53`; `main` remains `e0cd486ec5198d1a7b509a1d3d30142a4d2741db`. Keep branches separate; no promotion or merge.
- Rechecked exact-head CI records: PR #193 code head `73b0561205246c6e0fa9242cdd748d7449922a5c` passed run #1925 (`46380102901`), and PR #195 code head `90d9261de0a772050d092b47e44516f91f68e5be` passed run #1949 (`46451381524`); all 10 mandatory jobs passed on each. PR #193 and #195 remain OPEN/DRAFT/UNMERGED. k6 and staging release remain skipped.
- Direct connection-factory source comparison: current develop `apps/api/src/common/database/database.service.ts` creates the application Pool and a separate development/test bootstrap Pool. The bootstrap connection currently performs only `SELECT 1` before acquiring the migration lock and applying migrations/seed. The matching PR #193 version adds `resolveRuntimeDatabaseTarget` before pool construction and `assertConnectedRuntimeDatabaseTarget` on both the application and bootstrap connections. This is a confirmed gap in develop, already addressed by the separate, exact-head-CI-green PR #193; do not duplicate the implementation or merge it automatically.
- The reviewed `DatabaseService.withActorContext` uses one transaction-bound Drizzle handle, transaction-local `set_config(..., true)`, AsyncLocalStorage scoping, identical-actor nested reuse, and rejects actor switching or use of a completed scope. It remains opt-in; it is not a global interceptor and does not itself establish full route/RLS coverage.
- Carrier worker follow-up: current develop's `carrier-shipment-tenant-context.ts` resolves the store's authoritative org in a short platform-worker scope, verifies the order belongs to that store under the resolved org, and returns exact `orgId/storeId/orderId`. Tracking-poller per-shipment event/status writes and delivery bridge use that org-bound worker context. Reconciliation create/cancel per-shipment writes and retry outbox+shipment update use the same exact-org context; global claim/lease scans remain explicitly platform-worker operations. No new defect was confirmed in these reviewed paths.
- Outbox caller-chain review: current `OutboxDispatcher` is writer-only; `publish` inserts PENDING events and accepts an optional transaction client. Carrier reconciliation writes `shipping.carrier.create` plus shipment retry state atomically under the resolved org. `ShippingCarrierWorker` remains the only consumer of `shipping.carrier.*`; unknown carrier events are not acknowledged. No generic non-carrier consumer is present or enabled.
- The current develop versions of catalog publication, inventory low-stock/transfer, merchant verification submission, pricing update/tier, review creation and carrier webhook retry still contain the atomicity gaps identified in PR #192. PR #192's code head `db5719fe3beb0e75c7219cd595e2a03e5876b6cf` passed all 10 mandatory jobs in run #1915 (`46373516343`); latest branch update `f691ff79642ec07efa7054c776638a26749cdcb7` is documentation-only. Keep PR #192 separate, draft and unmerged; do not duplicate its changes or treat them as present on develop.
- This was a bounded source review, not an exhaustive scan of every API source file, dynamic import or SQL factory. Remaining work: continue the direct/indirect PostgreSQL factory inventory and publisher callsite reconciliation, particularly helper-based/dynamic inserts and commission/settlement/dispute producers; only implement gaps not already covered by open PRs.
- Safety: no DB or staging connection/query, UAT/demo script, migration, seed, reset, deployment, provider call, worker activation, credential/grant/default-ACL/RLS change, release or backup occurred. No CI was dispatched; cited runs already existed. Continue avoiding redundant CI and keep all draft PR boundaries intact.


## G-002 continuation — 30 November 2026 23:0x (remaining outbox producer families)

- Continued the bounded producer call-chain review on develop for CommissionReversalService, SettlementAdjustmentService, DisputesService, StoreMembershipService, ReturnsService and PaymentsService.
- Commission reversal receives the caller transaction and passes it explicitly to `OutboxDispatcher.publish`. Settlement adjustment create/submit/approve/approval-added/reject/post paths pass the same transaction client. Dispute open/evidence/response/resolve paths likewise pass the transaction client. Store membership add/reactivate/remove/role-change/activate/deactivate paths pass their transaction client. Returns lifecycle publishers reviewed (request/reject/cancel/ship/inspect/refund/escalate/admin resolution) pass the transaction client. Payment create/proof/confirm/reject/COD/refund/settlement/cancel/expire paths reviewed pass the active transaction/executor explicitly; object-storage upload remains outside the DB transaction while the intent/payment/outbox commit is transaction-bound.
- No new outbox atomicity gap was confirmed in these six producer modules. These call paths do not imply an active downstream consumer: non-carrier events remain PENDING while generic delivery is disabled. PR #192 remains the separate atomicity remediation for its enumerated catalog/inventory/merchant/pricing/reviews/webhook gaps.
- No database or external provider/storage operation was invoked; this was source inspection only. Remaining G-002 work is to continue the direct/indirect PostgreSQL factory inventory and helper/dynamic outbox insert discovery without duplicating PR #193/#192/#195. No CI was dispatched.

 
## G-002 continuation — 30 November 2026 (PostgreSQL connection-factory inventory, CLI and runtime paths)

- Continued the direct/indirect PostgreSQL factory inventory on develop by inspecting the API package scripts and every identified first-party DB CLI/runtime entry point.
- Direct pg.Pool construction sites confirmed in the inspected paths:
  1. apps/api/src/common/database/database.service.ts: application runtime pool and separate development/test migration+RBAC bootstrap pool. Current develop validates deployed role/TLS identity on the app pool, but the development/test pool has only SELECT 1 before it acquires a migration lock and performs schema/data writes. PR #193 already adds exact local database/role preflight before pool creation and connected-target verification for both pools. No duplicate fix should be created.
  2. apps/api/infra/drizzle/migrate-pg.ts: standalone migration pool uses resolveDatabaseCliTarget('migration'), purpose-specific pool options, and assertConnectedDatabaseCliTarget before migration operations.
  3. apps/api/infra/drizzle/seed-pg.ts: RBAC seed pool uses the same guarded pattern for purpose rbac-seed and verifies the connected target before seed writes.
  4. apps/api/infra/drizzle/seed-catalog.ts: catalog seed pool uses purpose catalog-seed, explicit production/demo profile policy, guarded pool options and connected-target verification before seed writes.
  5. apps/api/scripts/audit-db-access.ts: separate audit pool requires explicit staging environment, exact database approval, CA certificate, and a connected read-only-role/TLS/ownership preflight before beginning a READ ONLY transaction.
- Indirect database entry points inspected: apps/api/scripts/bootstrap-staging.ts only orchestrates the separately guarded platform/merchant/store/staff scripts using distinct bootstrap and RBAC-seed URLs; it does not instantiate a client itself. apps/api/infra/drizzle/reset.ts and apps/api/src/scripts/demo-data.ts execute psql via local Docker only and call the explicit local-UAT safety gate before commands; they are not Node PostgreSQL pool factories. apps/api/infra/pg-proxy.ts is a TCP-to-local-Docker proxy, with an explicit local-UAT gate, not a PostgreSQL client. apps/api/infra/catalog-import-cli.ts contains no PostgreSQL client construction. Migration identity, operator actor-context and runtime identity helper modules accept existing clients or issue queries; they do not create pools.
- The API package manifest exposes guarded DB scripts for migrate, RBAC seed, catalog seed, staging bootstrap, access audit, reset and demo seed. The db:generate script delegates to drizzle-kit configuration rather than a first-party pg.Pool factory; no live command was run.
- Current source inventory is still bounded to the API package entry points and inspected helper modules. Repository-wide code search returned no indexed matches in this environment, so this is not yet a proof that no additional dynamic imports, alternate client libraries, test-only factories or app packages instantiate PostgreSQL connections. Continue by enumerating the remaining application package manifests and database adapter imports, then inspect direct pg, postgres and Drizzle node-postgres construction outside the API package.
- Safety: source inspection only. No DATABASE_URL was used to connect; no CLI, migration, seed, reset, audit, demo/UAT, staging or provider operation was executed. No CI was dispatched. Preserve PR #193 as the existing fix for the runtime/bootstrap local target gap; do not duplicate or merge automatically.


## G-002 continuation — 30 November 2026 (workspace-level adapter scope)

- Inspected root package.json and pnpm workspace declarations. Workspace packages are apps/*, packages/* and mobile/packages/* (with apps/scs-platform-b2-test excluded); mobile Flutter is a separate root-level project.
- Inspected apps/web and apps/admin manifests: their declared runtime dependencies do not include pg, postgres, drizzle-orm or a server-side database adapter. Inspected packages/contracts, packages/env and packages/ui-kit manifests: none declares PostgreSQL/Drizzle dependencies. The mobile Flutter manifest uses Drift for local app persistence and does not declare a PostgreSQL driver; remote API access is via Dio.
- This supports the current architecture assumption that direct PostgreSQL access is concentrated in apps/api, but package manifests alone are not a full source import scan and do not rule out unusual transitive or dynamically loaded clients.
- Inspected apps/api/drizzle.config.ts: drizzle-kit is configured with DATABASE_URL and a loopback development fallback. The exposed db:generate script invokes drizzle-kit generate (schema-to-migration generation, not a database mutation or connection step); do not run drizzle-kit push/studio/introspective commands from this config without a separate explicit target guard. No such command was run.
- Current direct first-party pg.Pool inventory across the inspected API paths remains: two pools in DatabaseService, plus one each in migrate-pg.ts, seed-pg.ts, seed-catalog.ts and audit-db-access.ts. The latter four have purpose-specific target policy and connected identity checks; the audit is staging-only and read-only. Local reset/demo use guarded Docker psql, and staging bootstrap orchestrates the guarded CLIs.
- Remaining work is now a source-level scan within apps/api for any alternate Pool/Client construction hidden outside the identified entry points, plus indirect helper/dynamic imports. Repository code-search indexing did not return source matches in this environment, so do not claim exhaustive repository coverage yet. Continue without live database access or redundant CI.


## G-002 continuation — 30 November 2026 (PR #193 guard and PostgreSQL test-factory review)

- Re-reviewed all PR #193 changed paths and its exact implementation. The runtime target guard requires SCS_ENVIRONMENT to match effective NODE_ENV, explicit local/test confirmation, exact expected database and role, loopback-only host, and rejects node-postgres host query overrides before a Pool is created. After connect it verifies current_database, session_user and current_user.
- PR #193 also passes the same target policy into the dedicated development/test bootstrap pool and verifies the connected target before acquiring the migration lock or running migration/seed writes. onModuleInit verifies the application pool first and refuses automatic development/test migration when no validated local target exists.
- PR #193's unit tests cover production/staging bypass of local-only policy, explicit development/test confirmation, host override rejection, remote-host rejection, environment mismatch, database mismatch and connected database/session/effective-role mismatch. Its PostgreSQL integration test uses Testcontainers as primary, refuses CI fallback, requires local-UAT confirmation for a local Windows fallback, and verifies the connected admin database and role before CREATE/DROP DATABASE. These controls are already implemented on that PR; no duplicate changes made.
- The bootstrap helper still catches/logs migration/bootstrap errors instead of failing API startup. The connected-target assertion occurs before migration lock or writes, so a mismatched bootstrap connection cannot perform the guarded migration/seed work; the operational trade-off is that API startup may continue with bootstrap incomplete. Record this as a startup/readiness behavior to evaluate separately, not as a bypass of the target guard.
- Test-only PostgreSQL pools were observed in the inspected M7.2.4-A.1 integration test; they are Testcontainers-backed, with a guarded local fallback, and verify connected identity before destructive database setup. This is a test harness, not a production runtime pool.
- No additional source modifications are needed in this PR review. PR #193 remains draft/unmerged; its CI was already green. No CI, DB, Testcontainers, Docker, migration, seed or staging command was run in this continuation.


## G-002 continuation — 30 November 2026 (latest CI and carrier/currency boundary verification)

- Refreshed open PR inventory: #138, #190, #192, #193, #194 and #195 remain OPEN / DRAFT / UNMERGED. Do not merge any of them automatically. PR #190 remains a mixed-scale compatibility blocker; PR #194 is its documentation-only source evidence.
- PR #193 latest security-correction commit 2cac3579a2ffc03617f0b40b8bbd10da62d8a15e has CI run #1950 (46465491724) completed SUCCESS. All 10 mandatory jobs passed: lint/typecheck, mobile, web/admin tests, unit/coverage, migration full apply, boundary lint, integration tests, contract/codegen, build and container smoke. k6 and staging release were skipped. PR #195 code commit 90d9261de0a772050d092b47e44516f91f68e5be has CI run #1949 (46451381524) completed SUCCESS with the same 10 mandatory jobs; k6 and staging release skipped.
- PR #194 source evidence cross-check on current develop: Shared web formatter still uses minor/100 and 2 decimals; mobile shared formatter still uses minor/100 and 2 decimals; admin formatter still uses minor/100. Aramex provider at apps/api/src/modules/shipping/aramex/aramex.provider.ts converts returned quote amounts with Math.round(major*100), and COD/customs outbound values with minor/100. These confirm the existing fixed-two-decimal provider/application boundary. No currency-specific persisted scale is inferred.
- Corrected an operational nuance in the outbox ownership inventory: ShippingModule is imported by AppModule and registers ShippingCarrierWorker as a Nest provider; ShippingCarrierWorker.onModuleInit schedules startPolling after 8 seconds, then polls every 5 seconds. Therefore the carrier worker is wired for automatic polling whenever the API module is running; "no worker activation performed" means no manual activation/deployment was performed during this work, not that the source worker is disabled. Aramex provider registration itself performs no HTTP calls; external calls occur only when a supported carrier event is processed. Generic non-carrier outbox polling remains disabled in OutboxDispatcher.
- The worker's current startup timer has no explicit environment/feature flag in the reviewed source. Treat that as a separate operational configuration review item before any release/worker policy change; do not change runtime activation as part of this source-only review.
- Source-only review; no provider call, worker command, deployment, database connection, migration, seed, reset or CI dispatch occurred. No release authorization inferred. Continue G-002 by checking remaining alternate DB adapters and outbox direct inserts; keep the draft PR boundaries unchanged.

---

## Latest checkpoint — 30 November 2026 (currency-scale audit PR opened)

- PR #194 — [expanded currency minor-unit compatibility audit](https://github.com/nabeel2323/scs-platform/pull/194) — OPEN / DRAFT / UNMERGED, documentation-only, based on current `develop`. It records the cross-surface fixed-two-decimal contract evidence, mobile offer/price-list editor gaps, Aramex provider `*100`/`/100` conversions and API scale-documentation gaps. No code or behavior changes, and no CI is expected for its `[skip ci]` documentation commits.
- PR #190 remains OPEN / DRAFT / UNMERGED; it is 13 commits ahead and 33 behind current develop. Its mixed ISO-scale arithmetic is not safe to merge. PR #194 is the review record for the blocker; do not merge #190 until the scale contract and historical compatibility are resolved.
- Compatibility-first recommendation: preserve fixed-two-decimal persisted `*_minor` values; treat ISO precision as reference metadata only until a versioned platform-wide migration and authorized historical-data audit are designed. No product decision or code change has been applied.
- PR #192 remains draft with exact code-head CI #1915 green (10/10 mandatory). PR #193 remains draft with exact code-head CI #1925 green (10/10 mandatory, including container smoke). Neither was merged. No database or staging operation, migration, seed, provider call, worker activation, deployment or release was performed.
- Continue the remaining source-only import/export/provider and money reader/writer inventory; do not run a historical data query or modify PR #190 arithmetic until the scale contract is decided. Keep PR #138 protected and do not merge it wholesale. Avoid redundant CI and routine per-step approval questions.

---

---

## Latest checkpoint — 30 November 2026 (currency-scale audit expanded; compatibility decision pending)

- PR #192 (outbox state/event atomicity) remains OPEN / DRAFT / UNMERGED at `f691ff79642ec07efa7054c776638a26749cdcb7`. Exact code-head CI #1915 (`46373516343`) passed all 10 mandatory jobs; only docs-only `[skip ci]` commits followed. Do not merge automatically.
- PR #193 (dev/test runtime DB target safety plus P7/M7.2.4 manual verifier guards) remains OPEN / DRAFT / UNMERGED. Exact code head `73b0561205246c6e0fa9242cdd748d7449922a5c` passed all 10 mandatory jobs in CI #1925 (`46380102901`), including Container Build & Smoke. The latest commit `043379f6013bd1f7ba47b7d975d5e8fb9263bbca` is a project-memory-only `[skip ci]` update. No database or manual verifier was run. No merge or release was performed.
- PR #190 (ISO reference selectors) remains OPEN / DRAFT / UNMERGED at `7f4d8a4b7018f9512cd78cdc58d1381af1054970`. It is 13 commits ahead and 33 behind current develop at `2162014c9dff34a9203364dc3aceb85b64ec56f2`; do not merge it directly or reimplement its selector feature.
- Currency audit expanded on branch `audit/currency-minor-unit-source-review-20261130`, latest audit commit `069b6f850a7060d50e8b9225313ba8340c4c7434` (provider review `b640127bd2ad412259f071ee81caaf66687943d0`; mobile review `dd2fc2719d16f443d2dc174fb429150815a80bb4`; initial follow-up `e967792b26fecd7b01660f7f59aec2af28f5827a`), in `docs/production/SCS-CURRENCY-MINOR-UNIT-COMPATIBILITY-AUDIT-2026-11-30.md`. The follow-up traced API cart/order/pricing/payment/promotion/return/settlement/shipping integer arithmetic and frontend offer, promotion and shipping entry paths. It confirmed the platform currently treats persisted `*_minor` values as fixed two-decimal units, with no per-record scale snapshot. PR #190 changes selected offer writers and shared web/mobile formatters to ISO scale but leaves admin formatters, return pages and several raw integer-entry paths on the old fixed-two-decimal assumption. This creates cross-surface disagreement and historical reinterpretation risk.
- Compatibility-first recommendation recorded in the audit: preserve fixed-two-decimal persisted amounts for existing `*_minor` fields; keep ISO precision metadata informational only until a separate versioned, platform-wide scale migration is designed. No product decision has been made and no PR #190 code has been altered. Keep #190 draft.
- Branch `audit/currency-minor-unit-source-review-20261130` is based on current develop and contains documentation only; the update uses `[skip ci]`. Continue the remaining API/web/mobile/admin writer-reader and import/export/provider payload inventory before implementing a money-contract change.
- Safety: no database was queried or modified; no migrations, seeds, manual verifiers, deployment, provider calls, worker activation or staging release occurred. Keep staging release disabled. PR #138 remains protected and must never be merged wholesale. Avoid routine approval questions, redundant CI runs, and reimplementation of already-merged work.

---

---

## 30 November 2026 — catalog import/export currency boundary follow-up (source-only)

- Continued the PR #190 compatibility audit against current `develop` at `2162014c9dff34a9203364dc3aceb85b64ec56f2`.
- Merchant CSV import requires `priceMinor`, documents prices as halalas (10.50 SAR = 1050), parses the field as an integer and persists it directly as `price_tiers.unit_price_minor`. Merchant CSV export serializes stored `unitPriceMinor` directly to the same `priceMinor` field. The interchange file has no currency or scale/version column.
- The import path's `getOrCreateDefaultPriceList` creates a missing default list with hard-coded `currency: 'SAR'`; the import mapping does not carry a currency or scale. If this path creates the default list for a non-SAR store, it can persist the supplied integer under SAR rather than the store's intended currency. Record this as a separate catalog-import currency correctness issue; do not patch it by guessing at store currency or data semantics.
- The separate full-catalog XLSX template/export uses taxonomy/catalog sheets and currently has no price field in its declared sheet headers. Do not confuse it with the price-bearing merchant CSV.
- Payment provider scope clarified: the registry's built-in/default provider is manual verification. It passes `amountMinor` and `currency` through without external major-unit conversion and has no webhook support. The provider interface is future-extensible, but this pass did not establish an active digital payment gateway. Aramex remains the confirmed active external integration with explicit `*100` and `/100` conversion.
- Updated `docs/production/SCS-CURRENCY-MINOR-UNIT-COMPATIBILITY-AUDIT-2026-11-30.md` on PR #194 with these findings. This was source-only and documentation-only; no database was queried, no CSV/XLSX was imported/exported against live data, and no provider was called.
- PR #190 remains OPEN / DRAFT / UNMERGED; preserve its reference-data selector work but do not merge its mixed ISO-scale arithmetic. PR #194 remains documentation-only. No database/staging operation, migration, seed, reset, deployment, worker activation, credential change, release or CI run was performed.
- Next: trace the catalog-import default price-list currency source and remaining admin/web/mobile money writer/reader edges; prepare a compatibility-safe implementation slice only after the fixed-two-decimal contract is formally adopted. Keep the work source-only and avoid redundant CI.

---

## 30 November 2026 — price-list currency default trace (source-only)

- Followed the merchant-import default SAR finding into the pricing module. `PricingService.createPriceList` stores `input.currency || 'SAR'`; the Drizzle `price_lists.currency` column also defaults to SAR; the catalog CSV import helper separately creates a missing default list with SAR.
- The generic price-list create input accepts an optional currency, but the reviewed path does not snapshot a scale/version or visibly validate the list currency against the store's configured currency. These defaults may be intentional for the current deployment; they are not proof that existing data is wrong. Before changing them, trace every caller and the authoritative store-currency source, then define explicit multi-currency behavior. Do not silently substitute store currency.
- Updated PR #194's audit document with this source trace. No code change, database query, import, provider call, or CI run was performed.

---

## 30 November 2026 — CI checkpoint refresh

- Rechecked the latest completed develop workflow: CI run #1912 (`46361513111`) completed SUCCESS on exact merge commit `88b65859f0cb7e278df359a81432b9d0bc817097`. This closes the previously queued post-merge check for PR #191.
- Reconfirmed PR #192 exact code-head run #1915 (`46373516343`) SUCCESS on `db5719fe3beb0e75c7219cd595e2a03e5876b6cf`, and PR #193 exact code-head run #1925 (`46380102901`) SUCCESS on `73b0561205246c6e0fa9242cdd748d7449922a5c`. Both have later documentation-only `[skip ci]` heads; these runs validate their code commits, not the later docs-only commits.
- PR #190, #192, #193 and #194 are all still OPEN / DRAFT / UNMERGED. PR #190 remains blocked by mixed money-scale behavior; PR #192 and #193 remain separate remediation drafts; PR #194 remains documentation-only. No merge was performed.
- The latest PR #194 docs/memory commits use `[skip ci]`; no redundant CI run was triggered. No database or staging operation, migration, seed, reset, deployment, provider call, worker activation or release occurred.

---

## 30 November 2026 — authoritative store currency and price-list defaults (source-only)

- Confirmed `stores.currency` is a required 3-character field with SAR database default in `apps/api/src/modules/merchant/merchant.schema.ts`.
- `PricingService.createPriceList` defaults omitted currency to SAR instead of resolving the owning store's currency; merchant CSV import's `getOrCreateDefaultPriceList` also creates missing lists with SAR. The generic controller checks store access but the reviewed create path does not compare the supplied/default list currency to the store currency.
- This is a source-level inconsistency for explicitly non-SAR stores, not proof of any mislabelled current rows. Before fixing it, decide whether price lists may intentionally use a currency independent of store currency (multi-currency price lists) or must inherit the store currency by default. If both are supported, default from the store but allow explicit validated overrides; keep API and import creation behavior consistent. Do not silently force equality without confirming product semantics.
- Updated PR #194's audit document. Documentation-only; no database read/write, import/export, CI, provider call or deployment.

---

## 30 November 2026 — store currency lifecycle trace (source-only)

- Store creation accepts an optional currency and defaults to SAR; store update can change `stores.currency` directly without cascading to price lists or rewriting price-tier amounts.
- Price-list creation separately accepts optional currency and defaults to SAR; catalog CSV import auto-creation also defaults to SAR. Pricing responses expose each price list's currency separately from the store's currency, supporting a model where a store's default currency and individual price-list currencies may differ.
- Recommended contract to resolve before implementation: treat store currency as default/display currency and each price-list currency as authoritative for its own tier amounts; default new price lists/import-created lists from the store currency unless an explicit list currency is provided. A store currency update must not silently mutate existing price lists or tier amounts. If the product instead requires single-currency-only, enforce it explicitly and plan a controlled transition. No code change applied.


## Latest continuation — 1 December 2026 (UI/API RBAC audit and branch reconciliation)

- Refreshed branch state from GitHub: `develop` source head before history reconciliation was `e1eb2123ceb02e55c72e8d00fea555e328983760`; `main` was `21757de1c6f3abda19683cb5c8b4755d12a3c253`. No open pull requests were present. PR #138 remains closed/unmerged; its preservation branch remains a required safeguard.
- The exact develop source head `e1eb2123ceb02e55c72e8d00fea555e328983760` passed GitHub Actions run #2007 (`46727648816`), all 10 mandatory jobs successful: Lint & Typecheck, Mobile, Boundary Lint, Migration Full Apply, Integration Tests, Web & Admin App Tests, Unit Tests + Coverage Gates, Build, Contract Spec & Codegen, Container Build & Smoke Test. k6 and staging release were skipped by workflow design.
- The earlier UI/RBAC CI failure on `cfd867246efc52b8e384f00ebc4400fa2f98b630` is superseded by subsequent develop commits and the successful exact-source-head run above. The failed historical merchant-import matcher failure was already corrected on develop; no duplicate source patch was necessary.
- UI/API/RBAC audit findings remain as documented in `UI-API-RBAC-AUDIT-2026-12-01.md`: merchant-scoped import API is not implemented (merchant UI now accurately shows unavailable; admin XLSX import is separate); old mobile merchant-import service methods are stale; access-token permission claims can remain effective until token expiry (15-minute access-token lifetime), so immediate role-permission revocation is a separate hardening task. User/role scoping, platform-role assignment constraints, permission editor and merchant navigation/action alignment have been implemented with tests.
- Reconciled the main-only promotion merge history into develop without force-pushing: created merge commit `99b972e4098b0afd38df530e3072aeec35a480d4` with parents `e1eb2123ceb02e55c72e8d00fea555e328983760` and `21757de1c6f3abda19683cb5c8b4755d12a3c253`, preserving the current develop tree. The ref update used an expected-head check. Main was not modified.
- The merge-ref update did not produce a new GitHub Actions run. This documentation checkpoint commit is being used to trigger CI on the reconciled develop head. Do not promote develop to main until that exact new head passes all mandatory jobs.
- No database was queried or changed; no migrations, seeds, resets, deployments, staging releases, production actions, worker activation, or provider calls were performed.


## 2 December 2026 — develop promotion and PR #138 preservation checkpoint

- Latest develop head `917ec9be075437738aa711941a33569ceb08037c` passed exact-head GitHub Actions run #2010 (`46744241798`): all 10 mandatory jobs successful (Lint & Typecheck, Mobile, Web & Admin Tests, Unit Tests + Coverage Gates, Boundary Lint, Integration Tests, Migration Full Apply, Container Build & Smoke Test, Build, Contract Spec & Codegen). k6 and staging release were skipped by workflow design.
- Created PR #197 (`develop` → `main`) only after the exact-head CI pass and verified PR checks. PR #197 was successfully merged using the merge method with expected head SHA `917ec9be075437738aa711941a33569ceb08037c`. Merge commit: `eea376a1cb9aba8652d312e86390f159e2e95c8b`.
- Verified refs after merge: `main` = `eea376a1cb9aba8652d312e86390f159e2e95c8b`; `develop` remains `917ec9be075437738aa711941a33569ceb08037c`. PR #197 is closed and merged. No force push.
- PR #138 preservation branches were not modified: `automation/format-pr138-20261123`, `automation/format-pr138-final2-20261123`, `integration/pr138-bulk-remediation-2026-11-26`, and `preservation/pr138-remediation-2026-11-25` remain available. Comparison shows the two formatter branches and preservation branch have very large divergent histories and include scratch/archive paths; the integration branch is fully behind develop. Do not merge any of them wholesale. Next step is a focused extraction of genuinely unique, production-relevant work from the preservation branch using targeted tree/content inspection and per-file comparisons against the newly promoted main/develop state.
- No staging DB changes, migrations, seeds, resets, deployments, staging release, provider calls, or production actions were performed. Staging release workflow remained skipped.


## 2 December 2026 — PR #138 source-branch extraction review

- Inspected the actual closed PR #138 source branch `remediation/phase-0-1-tenant-security` at its recorded PR head `1eab3800d59c07f3c99605ea7c80601d4ffb4129`, plus its preserved branch `preservation/pr138-remediation-2026-11-25`. Both refs remain available; PR #138 is CLOSED / UNMERGED.
- Compared the complete source tree with promoted `main`: source branch has 1,838 tracked files; 267 paths differ (including 16 source-only additions) and 1,347 current-main paths are absent from that historical snapshot. Most differences are older versions of code now superseded by later develop/main changes. Do not merge or overlay the source branch wholesale.
- Targeted source review confirmed main has stronger/current implementations than the PR #138 snapshot in critical areas: permission guard now supports all-of plus any-of permission metadata; admin service enforces current effective-permission and platform-role constraints; identity organization membership checks require ACTIVE membership; carrier configuration lookup validates provider identity; merchant import UI accurately reports the API as unavailable instead of exposing the stale workflow; merchant member UI enforces current role capabilities. The PR #138 snapshot would regress these if copied back.
- The branch-only migration `0070_public_access_and_function_search_path_hardening.sql` is already superseded by current main's `0070_normalize_arabic_search_path.sql` plus `0076_public_api_role_privilege_hardening.sql`. The latter retains the G-002 table/sequence/default-ACL revocations; G-020 function search_path remains in current 0070. Do not re-add the branch migration or create a duplicate migration.
- The old PR #138 bulk integration work is already reflected in current main (including migrations 0072–0075 and the later service/test implementations). The historical project-memory extraction map/ledger and scratch test artifacts remain available on the preserved branch; they are not production source changes to cherry-pick. Keep them as branch history rather than copying stale status snapshots into active project memory.
- Outcome: no additional production source patch or migration from PR #138 is justified by this comparison. The PR #138 source and preservation branches remain untouched. Continue any future extraction only when a specific current requirement is demonstrably absent from main and can be ported with focused tests.



## 2 December 2026 — post-promotion CI and access-revocation security audit

- Post-merge GitHub Actions verification is complete. Main merge commit `eea376a1cb9aba8652d312e86390f159e2e95c8b` run #2012 (`46755211812`) passed all 10 mandatory jobs: Lint & Typecheck, Mobile, Migration Full Apply, Integration Tests, Boundary Lint, Unit Tests + Coverage Gates, Web & Admin App Tests, Build, Container Build & Smoke Test, and Contract Spec & Codegen. k6 and staging release were skipped by workflow configuration. The corresponding develop run #2011 (`46755182338`) and project-memory checkpoint run #2013 (`46755245058`) also passed all 10 mandatory jobs.
- Began the next security-hardening item by tracing access-token validation and session/role mutation paths. Confirmed `JwtAuthGuard` verifies JWT signature/expiry and checks only the per-token Redis JTI denylist; it does not validate the token's `sid` against current session revocation state.
- Confirmed `switchOrg` explicitly deny-lists the prior token JTI, but logout, refresh-token reuse revocation, password-change session revocation, and revoke-by-device/session flows primarily mark rows in the `sessions` table. Because the request guard does not check the session row or a session-revocation cache key, an already-issued access token can remain accepted until its 15-minute expiry even after its session row is revoked.
- Also confirmed the admin RBAC mutation paths update role permissions, membership role assignments, and membership removals without an access-token invalidation mechanism. Existing permission claims are embedded in JWTs and `PermissionsGuard` trusts those claims. Therefore permission removals/demotions can remain effective in old tokens until expiry; the stale-claim window is not limited to 15 minutes after a user manually refreshes.
- This is a verified security gap, not merely a documentation concern. Do not mark immediate session or permission revocation complete. Before implementation, design one coherent invalidation contract covering: (1) per-session revocation on logout/reuse/password/device revocation; (2) all affected sessions when a role's grants change; (3) target user's sessions on role reassignment or membership removal/deactivation; (4) safe handling of Redis failure and multi-instance deployment; and (5) legacy tokens without `sid`. Add guard and service tests for every path.
- Avoid a quick JTI-only patch: current session records store refresh-token hashes, not access-token JTIs, so there is no reliable way to enumerate every live access JTI for a session. A session-level revocation marker/check or a durable auth/permission version mechanism is needed. Ensure the implementation is consistent with the existing tenant database actor-context/RLS model and does not silently fail open.
- No code, schema, database, or deployment changes were made during this audit pass. Main remains at `eea376a1cb9aba8652d312e86390f159e2e95c8b`; develop's existing post-promotion changes remain documentation-only. PR #138 and all preservation branches remain untouched.


## 2 December 2026 — execution and CI batching instruction

- User explicitly prefers related fixes to be grouped into one coherent implementation batch and one commit wherever practical, rather than many small commits that each trigger CI. Add the code, tests, documentation/parity updates, and project-memory checkpoint for a related task together; run focused tests before committing, then trigger CI once for the completed batch.
- Do not stop to ask for approval at every intermediate implementation step. Continue autonomously through inspection, implementation, focused tests, grouped commit, CI verification, and the next directly related cleanup. Ask only when a genuinely consequential product/security decision is ambiguous or an external action requires authorization.
- A task is complete only after implementation, tests, documentation/project-memory updates, commit, and required CI verification have been completed. Do not report a task as complete while its CI run is still pending.


## 2 December 2026 — session-revocation implementation CI follow-up

- First implementation CI exposed stale unit/integration harness assumptions: one older guard test constructed the guard with two dependencies and expected sid-less JWTs to pass; a real HTTP authorization fixture minted a shared synthetic sid without persisting a session; identity membership mocks lacked the transaction update/insert methods now required for atomic membership-plus-revocation writes.
- Adjusted the guard to perform its narrowly scoped session lookup through the existing root database handle (the same direct sessions-query path already used by identity session listing), while still failing closed with 503 if the database cannot verify the session. This avoids opening a nested actor-context transaction inside the global request guard.
- Updated the HTTP fixture to persist a distinct real session row for each minted test token, updated unit mocks for the transactional writes, and aligned the old token-denylist test with the new mandatory sid contract.
- No staging database or deployment actions were performed; these are test-fixture changes only.


- Follow-up CI diagnosis: the remaining HTTP authorization 503s were caused by this test harness's explicit Nest constructor metadata still declaring the old two-argument JwtAuthGuard constructor. Updated the metadata to include DatabaseService. The one remaining identity add-member unit assertion also needed to assert the now-transactional insert rather than the root DB insert. This is test harness alignment, not an application behavior change.


## 2 December 2026 — account suspension session-revocation follow-up

- Post-merge review of PR #198 found an adjacent lifecycle gap: `AdminService.updateUserStatus` changed a user's status but did not revoke existing sessions. Because `JwtAuthGuard` validates durable session state, suspension/deactivation must revoke sessions atomically with the status update.
- Follow-up PR #200 adds revocation of every unrevoked session for `SUSPENDED` and `INACTIVE`, preserves sessions when status becomes `ACTIVE`, and adds unit coverage for all three transitions.
- PR #199 was superseded because its project-memory file conflicted with the newer develop checkpoint. Its code was ported onto current develop without carrying forward stale memory content.
- Completion requires the full repository CI workflow on the final PR head; Vercel checks alone are not sufficient. No database or staging operations are part of this change.


## 2 December 2026 — PR #200 merged; post-merge CI trigger

- PR #200 (\u0060fix(auth): revoke sessions when admin suspends a user\u0060) was merged into \u0060develop\u0060 by squash at \u00608e5ff331cd4ef40b83b34a785507446a0511336d\u0060. The merge includes atomic revocation of all unrevoked sessions when an admin changes a user to \u0060SUSPENDED\u0060 or \u0060INACTIVE\u0060, preserves sessions on \u0060ACTIVE\u0060, and adds focused unit tests.
- The squash commit message included \u0060[skip ci]\u0060 (inherited from the project-memory-only source commit), so GitHub Actions did not start on the merge commit. This does not count as CI validation.
- This checkpoint is intentionally a normal develop push (no skip marker) to request the full \u0060.github/workflows/ci.yml\u0060 workflow against the merged develop tree. The workflow's staging-release job remains hard-disabled (\u0060if: false && ...\u0060); no staging release or deployment is authorized or expected.
- Do not describe PR #200 as CI-verified until the exact post-merge develop run completes with all mandatory jobs successful. No database, migration, seed, provider, worker, staging or production operation was performed.


## 2 December 2026 — UI/API feature workflow completeness audit started

- User's priority is a systematic completeness review of every feature workflow in both Web and Admin apps, with API parity checked for both. First priority is merchant registration and verification: Web registration, organization create/join, tenant switch, store/warehouse, document upload, submission, Admin queue/review, merchant feedback and resubmission. Do not move to the next feature until this workflow is closed or remaining policy decisions are explicitly recorded.
- Living HTML remediation register: `docs/audits/UI-API-WORKFLOW-REMEDIATION-REGISTER.html`. It records workflow maps, endpoint/permission inventory, findings, affected surfaces, fix status, evidence and a reusable checklist for subsequent features. Keep it synchronized with this project-memory file.
- Initial source review logged REG-001 through REG-012 in the HTML register. Confirmed issues include session revocation before tenant switch; legacy `/merchant/onboard` registering metadata without uploading file bytes; rejection reasons/revision notes being UI-only validation; Admin review lacking legal organization identity; organization verification status not synchronized for rejection/revision; duplicate verification submission check outside transaction and ignoring UNDER_REVIEW; non-atomic organization+owner creation; and missing organization-create DTO validation.
- Grouped remediation is being prepared on branch `audit/merchant-registration-verification-completeness-20261202`. Include regression tests, HTML register and this memory update in one coherent batch. Do not mark complete until focused tests and exact-head mandatory CI pass.
- Document policy remains unresolved: both registration UIs allow skipping and API accepts submission without documents. Do not invent required document types or block submissions until country/business-type requirements are defined. Onboarding recovery/resume and upload hardening remain open for deeper review.
- Additional source review found REG-013: store creation checked membership in the request body orgId but did not require it to match the active tenant whose write permission was checked. The grouped follow-up now rejects this mismatch and adds controller regression coverage. Store, warehouse, document and presign request DTOs are also being added to close runtime validation gaps.
- REG-014: merchant UI exposed correction/rejection feedback but did not provide a resubmit action for the same store; the old onboarding wizard would create a second store instead. The organization page now resubmits the latest request's store after corrections and refreshes status/history.
- REG-015: document upload was gated by organization-write permission despite the API requiring store-write; document download was visible to org members while its API required store-write. Align UI upload gating and change merchant download to read permission while retaining active-membership checks.
- No database or staging data was queried or changed; no migration, seed, deployment, provider call or worker activation was performed.


- Follow-up REG-011 detail: browser file inputs can return an empty or generic MIME type. The web client now resolves supported PDF/JPG/PNG/DOC/DOCX MIME types from the extension, rejects unsupported/mismatched files, and sends the same MIME through presign, object PUT and document registration. The API client now requires MIME, positive file size and storage key in its registration contract; the server DTO allowlists document MIME types and storage-key shape. No arbitrary max file size was imposed without a defined product/storage policy.


- REG-011 upload integrity follow-up: presigned keys are now scoped under the active organization and optional store. The presign endpoint validates active membership/store access; document registration rechecks scope, verifies the object exists in the uploads bucket, and compares object ContentLength/ContentType to the registered metadata before inserting the document row. The browser client passes org/store identity for presign requests. Remaining policy/security work: define maximum file size, inspect content signatures (not only object metadata), and design orphan cleanup/replacement versioning.


- The document presign membership/store check runs in a short user actor-context transaction before the external S3 presign call. Document registration verifies S3 object metadata outside the database transaction, then rechecks tenant/store scope and inserts/reads the document inside a short actor-context transaction. The upload route no longer wraps the external S3 HEAD request in a request transaction.


## 2 December 2026 — merchant registration/verification CI correction

- PR #201 (\u0060fix(merchant): complete registration and verification workflow parity\u0060) is open against \u0060develop\u0060 on branch \u0060audit/merchant-registration-verification-completeness-20261202\u0060. It currently contains the grouped Web/Admin/API workflow remediation, focused regression tests, HTML register and memory updates (31 changed files; 19 commits at the time of this checkpoint).
- Exact-head GitHub Actions run #2064 (\u006046844403406\u0060) passed Lint & Typecheck, Mobile, Migration Full Apply, Boundary Lint and Web/Admin App Tests. Unit/Coverage and Integration failed on the same regression: the organization verification CHECK constraint permits \u0060PENDING\u0060, \u0060IN_REVIEW\u0060, \u0060VERIFIED\u0060, \u0060REJECTED\u0060 and \u0060SUSPENDED\u0060; it does not permit the store-level \u0060REVIEW\u0060 state. Store revision remains \u0060REVIEW\u0060; organization revision must be \u0060IN_REVIEW\u0060.
- Corrected the organization status mapping to \u0060IN_REVIEW\u0060, aligned the unit test, and added a PostgreSQL integration assertion for both organization and store status after REJECTED/REVISION. The HTML register now records this exact CI finding and keeps the workflow marked in progress until a clean exact-head run.
- The same run's remaining 1,865/1,866 integration assertions passed; the only failing assertion was this invalid organization enum. Web/Admin tests and all static/build prerequisites that ran were successful. Vercel Admin returned a build-rate-limit failure; it is not a substitute for GitHub Actions.
- Do not merge PR #201 until exact-head mandatory CI passes. No DB, migration, seed, staging, production, provider or worker action was performed by this source remediation.


- Final Web UI review of the merchant correction banner caught a small presentation defect: the structured rejection reason was rendered once as a list and again as a duplicated inline sentence. Removed the duplicate and strengthened the Web regression test to assert each rejection reason appears exactly once. This is included in the same grouped PR and must pass the final exact-head CI.


- Additional workflow review found REG-018: Admin verification detail loaded documents only through the store-scoped endpoint, hiding organization-level legal documents (records with \u0060storeId = null\u0060) uploaded from the merchant organization page. The detail now loads the full organization document collection; an Admin regression fixture asserts that a legal-registration document with no storeId is visible. This is included in PR #201 and requires the new exact-head CI run.


## 2 December 2026 — merchant workflow post-CI source review

- PR #201 exact-head commit `fc5fee5be0d46d57538ba3fbfe9ecc92d749b417` passed GitHub Actions run #2067 (`46850585367`): all 10 mandatory jobs succeeded. This validates the merchant registration/verification remediation batch, including REG-018 Admin visibility of organization-level legal documents (`storeId = null`). k6 and staging release were skipped by workflow configuration.
- Updated the living register with exact-head CI evidence; earlier REG-001 through REG-008, REG-013 through REG-016 and REG-018 are marked implemented with run #2067 passing. Do not confuse CI pass with product-policy closure for REG-009 or design closure for REG-010/REG-011.
- Bounded source review confirmed REG-010 recovery gap in both `/merchant/register` and `/merchant/onboard`: wizard step, created IDs, form values and selected browser File objects live only in React component state. Refresh loses the wizard context. Server-side stores/warehouses may already exist, and sequential document upload may partially commit before a later file fails. A safe fix needs server-backed draft/resume states, idempotent step operations, per-file progress, ownership checks and an explicit cleanup policy. Do not put document bytes or sensitive form data in localStorage.
- Bounded source review confirmed REG-011 content-validation gap: API registration verifies object existence and compares S3 HEAD ContentLength/ContentType to client-submitted metadata, but does not inspect object bytes. A signed PUT can carry content inconsistent with its declared MIME type. StorageService supports GetObject, but robust validation for DOC/DOCX requires format-aware inspection (DOCX is a ZIP container) and decompression/resource limits. Do not add an incomplete magic-byte check that implies full Office-file validation.
- StorageService already clamps presigned PUT and GET URLs to 900 seconds (15 minutes); mark presign expiry as implemented, not outstanding. Maximum upload size remains undefined and must not be invented. Orphan cleanup and replacement/version lifecycle remain open pending product/storage retention decisions.
- REG-009 remains a policy hold: available document types are Commercial Registration, Tax Certificate, Bank Letter and National ID, but no authoritative country/business-type requirement matrix was found in the reviewed workflow. UI and API permit document-free submission. Keep this behavior until product policy is defined.
- No application source changed in this follow-up; it is documentation/project-memory only. No database, migration, seed, staging, production, provider, worker, deployment or storage object operation was performed.


- Documentation reconciliation: the living HTML register now records run #2067 as passed for the implementation head and distinguishes the later documentation-only commits from tested application source. REG-010 and REG-011 evidence is expanded; presigned URL expiry is correctly marked implemented (900-second cap), while content-signature validation, undefined file-size policy, orphan cleanup/versioning and onboarding draft/resume remain open.


- Final register reconciliation commit `adce6d57bd62f53f903bd31c268d88795f39b0e2` corrects REG-011: presign expiry is already implemented at 900 seconds; content-byte/signature validation, approved size policy, orphan cleanup and replacement/version semantics remain open. The branch's implementation source remains the CI-validated `fc5fee5be0d46d57538ba3fbfe9ecc92d749b417`; all later commits are documentation-only.


## 2 December 2026 — Admin verification queue parity review

- Reviewed the Admin queue config, ManagementPage data contract, API controller, generic admin table query builder/parser, verification schema, merchant review service and detail page.
- Queue contract is aligned: Admin UI calls the paginated `/v1/admin/verification-queue` route and expects `{data,total,limit,offset}`; API builds the same. UI filters/statuses, sort keys and date fields are allowlisted; parser rejects unknown query keys and validates pagination, sort/date fields, booleans and UUID filters. Persisted decision statuses APPROVED/REJECTED/REVISION match the filter values; SUBMITTED/UNDER_REVIEW are the pending states used in submission/review.
- Queue, detail and review actions require `merchant:verification:review`. The detail UI only shows the decision form for SUBMITTED/UNDER_REVIEW. It loads organization-level documents (including `storeId = null`) and the matching legal organization details. No confirmed Admin queue UI/API completeness defect was found in this bounded review.
- Recorded REG-019 in the living HTML register: legacy `GET /v1/admin/verifications` is guarded by `admin:merchants:read`, whereas canonical `GET /v1/admin/verification-queue` is guarded by `merchant:verification:review`; both call the same paginated query. The Admin UI uses the canonical route, and detail/review remain review-gated. This is a permission-contract clarification requiring confirmation against the platform's intended read-vs-review policy; do not change the guard without that policy.
- PR #201 is open, unmerged, and GitHub currently reports mergeable=true. Its current head is `4b145992fb83777a7e514e2419e80ca700b68e72`; implementation source remains `fc5fee5be0d46d57538ba3fbfe9ecc92d749b417`, covered by exact-head Actions run #2067 (`46850585367`), all 10 mandatory jobs successful. Later branch commits are documentation-only. No new application CI was triggered by this review.
- No database, migration, seed, staging, production, storage object, provider, worker or deployment operation was performed. REG-009/010/011 remain open as previously specified.


## 2 December 2026 — onboarding recovery and upload-integrity design review

- Re-read both registration UIs and merchant API implementation. REG-010 is confirmed: both wizards store step/form/IDs and selected browser File objects only in React state. Refresh loses context. `createStore` and `createWarehouse` generate new random IDs for every request and accept no idempotency key. Store slugs are unique, so retrying the same generated slug normally conflicts instead of replaying the original response; after a lost response the UI still cannot recover the created store ID, and changing the slug can create a second store. Warehouse creation has no equivalent idempotency key or natural unique constraint, so retries can create duplicate warehouses. The document loop creates a fresh presigned storage key, PUTs the object, then inserts a new business_documents row; failures midway leave earlier documents committed and may leave an unregistered object. There is no durable draft, server checkpoint, resumable API or per-file progress state.
- Safe target design: opaque server-issued draft ID bound to authenticated user + active org; explicit lifecycle and optimistic version; idempotency keys on each store/warehouse/document operation; durable per-file states INITIATED/UPLOADED/REGISTERED/FAILED/CANCELLED; retry reuses operation key and storage key; strict owner/org checks on every read/write; private object storage for bytes; expiry/revocation and controlled orphan cleanup. Do not create a draft schema or persist draft form fields yet: legal identity and manager contacts are personal/business-sensitive data, and no approved data inventory, consent/legal basis, draft expiry, retention period or deletion/recovery policy is recorded. Do not put sensitive form values or file bytes in localStorage.
- REG-011: StorageService has GetObject/HeadObject but no bounded range-read API; API package dependencies have no dedicated file signature detector or DOCX/ZIP parser. Existing API only checks S3 object existence, ContentLength and declared ContentType. A secure implementation needs bounded reads, format-aware PDF/JPEG/PNG/DOC/DOCX validation, ZIP expansion/count/depth limits for DOCX, resource/time limits and explicit unsupported/encrypted/polyglot handling. Do not treat filename extension, browser MIME or S3 ContentType as content validation. Maximum file size, accepted format policy, malware scanning, orphan retention and replacement/version semantics remain policy decisions; do not invent them. Presigned PUT/GET lifetime is already capped at 900 seconds.
- REG-019 permission distinction remains documented: canonical Admin queue and review/detail endpoints use `merchant:verification:review`; legacy `/admin/verifications` uses `admin:merchants:read`. Same data query, different guards. No guard change made pending read-vs-review policy.
- Updated the living HTML register with this evidence and safe design boundary. This is documentation-only; no app source, dependency, migration, database, object-storage object, staging, production or deployment was changed. No application CI was triggered.
- Latest documentation checkpoint before this entry: `3b4495c3c3a157cf98806fe60b200d0c694c96d1`. PR #201 is still open/unmerged; GitHub mergeability can fluctuate and must be rechecked before merge. Application source remains `fc5fee5be0d46d57538ba3fbfe9ecc92d749b417`, validated by run #2067 (10 mandatory jobs passed).


- REG-019 RBAC follow-up: built-in ADMIN and MODERATOR roles both contain `admin:merchants:read` and `merchant:verification:review`; SUPER_ADMIN receives all permissions. No built-in read-only verification queue role exists in the seed. Custom platform role composition may still provide read-only access. Keep as a policy clarification: decide whether queue readers need a dedicated read permission/role. Do not change endpoint guards or role seeds until the read-vs-review access matrix is approved.


## 2 December 2026 — organization verification enforcement and multi-store lifecycle fixes

- REG-020 confirmed: the Web organization page routes verified legal-detail changes through the Admin-approved update-request flow, but the API `PATCH /v1/organizations/:id` path did not enforce that rule. `IdentityService.updateOrg` previously allowed direct edits regardless of `verificationStatus`, and `requestOrgUpdate` accepted requests before verification. Fixed at the service boundary: direct update now locks the organization row and rejects VERIFIED organizations; update requests require VERIFIED status. Added focused IdentityService regression tests for direct-edit denial, pre-verification edits, verified update-request success and unverified request denial.
- REG-021 confirmed: submitting another store unconditionally reset the organization status to PENDING, temporarily reopening the direct-edit UI for a previously verified legal entity. Submission now locks the organization row after the store row and preserves VERIFIED while the new store is awaiting review. Important scope distinction: the review workflow includes organization-level legal documents, so its APPROVED/REJECTED/REVISION decision must remain authoritative for the organization status; review locks the same org row and applies the decision rather than blindly preserving VERIFIED. Added tests for submission preservation and for all review decisions when org was previously VERIFIED.
- Source/test commit: `ee3acf0035119b319b4aee0a97d3c302dc9fcd44`. Exact-head CI must run and pass before marking REG-020/021 complete. No schema/migration change; no DB/staging/production/deployment action.
- REG-009, REG-010 and REG-011 remain open for document policy, privacy/retention approval for server-backed drafts, and secure content validation/upload lifecycle policy. REG-019 remains a read-vs-review permission contract clarification.

- Follow-up semantic correction in commit `b64ad215d9c6dbecf68aaa7450a8ed87bc19d94d`: do not preserve VERIFIED across a reviewer decision. Because the review page includes organization-level documents in the reviewed document set, the reviewer may legitimately reject or request revision of those documents. Only the in-flight store submission preserves the prior organization status; the review decision intentionally remains authoritative.


## 3 December 2026 — PR #201 CI regression follow-up

- Rechecked PR #201 and exact-head GitHub Actions run #2072 on `d1df0a007e30d2a1009ed390a5b61a79c2adcc32`. Unit Tests + Coverage failed in three assertions in `identity.org-update-request.spec.ts`; the other evaluated jobs (Mobile, Lint & Typecheck, Boundary Lint, Integration Tests, Migration Full Apply, Web/Admin Tests) succeeded. Build, Contract Spec & Codegen, Container Build & Smoke Test, k6 and staging release were skipped after the unit-test failure.
- Root cause: the legacy `activeOrg` test fixture omitted `verificationStatus: VERIFIED`, so the new REG-020 guard correctly rejected the requests before the tests could assert request creation, non-member authorization and empty-payload validation. The service also checked verification status before membership, allowing a non-member to distinguish an unverified organization.
- Grouped correction: update the fixture to VERIFIED; add a focused PENDING-organization rejection test; check membership before active/verification state in `requestOrgUpdate`. No permission was broadened and no schema or migration changed.
- Update the HTML register with run #2072 and this remediation. REG-020/021 remain pending exact-head CI; do not mark complete based on the earlier #2067 result because that run predates these source changes.
- Next: run the focused API unit tests, then obtain a fresh exact-head mandatory Actions run. Continue merchant registration/verification audit; REG-009, REG-010, REG-011 and REG-019 remain policy/design gates. Keep fixes/tests/register/memory grouped to minimize CI runs. No database, migration, seed, staging, production, deployment, provider or worker action was performed.


## 3 December 2026 — CI run #2073 follow-up

- Exact-head run #2073 on `16d1286cfa066d90b6d9f251e95e27d451494652` passed Mobile, Lint & Typecheck, Boundary Lint, Integration Tests, Migration Full Apply and Web/Admin Tests. Unit Tests + Coverage failed on one stale assertion in `organization-verified-update-guard.spec.ts`; 5,294 API tests passed and one failed. Build, Contract Spec & Codegen, Container Build & Smoke Test, k6 and staging release were skipped.
- The test for an unverified organization expected no membership lookup. The service intentionally checks membership before exposing verification state, so update the test to expect one membership lookup and no insert. This validates the privacy-safe ordering and preserves the expected ConflictException.
- Group this test correction with the living HTML register and project-memory update in one commit; rerun exact-head mandatory CI. REG-020/021 remain pending until mandatory CI passes.


## 3 December 2026 — CI #2074 and upload authorization ordering

- Exact-head Actions run #2074 (`46974634179`) on PR #201 commit `e2ac278f78458a58b46cb643dcca6c99cc4af127` completed. Lint & Typecheck, Mobile, Web & Admin App Tests, Integration Tests, Boundary Lint and Migration Full Apply passed. Unit Tests + Coverage failed with four assertions in two identity unit-test files; Build, Contract Spec & Codegen, Container Build & Smoke Test, k6 and staging release were skipped.
- Root cause in the checked-out branch: `activeOrg` did not include `verificationStatus: VERIFIED`, and `requestOrgUpdate` still read organization state before checking membership. Correct the fixture and move membership authorization ahead of `getOrg` and active/verification checks. A non-member should be rejected without an organization-state lookup. REG-020/021 remain pending a clean exact-head mandatory CI run.
- REG-023: `MerchantService.uploadDocument` performed S3 `headObject` before enforcing caller active-org/store scope. This could expose cross-tenant object metadata through differing responses. Validate caller scope first inside a short actor-context transaction, then perform HEAD outside the DB transaction, and retain the existing scope recheck inside the final insert transaction. Add a regression asserting a caller whose activeOrg differs from input.orgId is rejected before HEAD and before insert.
- REG-022 remains open: presigned PUT URLs can be reused until their 900-second expiry, so a registered object may be overwritten during that interval. A safe fix needs a staging key and server-controlled promotion to a distinct immutable final key, plus content validation and lifecycle cleanup. Do not treat S3 HEAD metadata as proof of byte integrity.
- REG-010 remains open: registration flows lack durable server-side drafts/idempotent checkpoints and can partially commit stores, warehouses and documents. Do not add persistent sensitive draft storage until legal basis, data inventory, expiry, retention and deletion policy are approved.
- Keep REG-022/023 and REG-010 evidence in the living HTML register. No schema/migration/database/seed/staging/production/deployment/provider/worker/storage-object action was performed. PR #201 remains open and unmerged.


## 3 December 2026 — CI #2075 follow-up and source correction

- Exact-head CI #2075 (`46977836925`) on `6d442108cba3894075fd3a843b3c7d384d9bc473` passed Mobile, Lint & Typecheck, Integration Tests, Web & Admin App Tests, Migration Full Apply and Boundary Lint. Unit Tests + Coverage failed with four assertions in two identity test files; 5,290 passed, 4 failed, 110 skipped. Build, Contract Spec & Codegen, Container Build & Smoke Test, staging release and k6 were skipped.
- The failures showed the preceding commit did not yet contain the intended source edits. Corrected in `f345fb7fbc1fd2325ea82bdb42725af1aed1d828`: `requestOrgUpdate` now checks membership before organization state; the shared activeOrg fixture now includes `verificationStatus: VERIFIED`; non-member test asserts no organization lookup; the PENDING-org guard test expects membership lookup before verification state.
- REG-023 source correction is now present in the same commit: `MerchantService.uploadDocument` checks caller tenant/store scope before S3 HEAD and retains the second check before insertion. A cross-tenant regression test asserts no HEAD and no insert. Await exact-head CI before marking complete.
- HTML register updated with CI #2075 evidence. REG-022 immutable upload/content validation and REG-010 durable onboarding recovery remain open. PR #201 stays open/unmerged; no DB, migration, seed, staging, production or deployment operation.


## 3 December 2026 — CI #2077 coverage follow-up

- Exact-head GitHub Actions run #2077 (`46981520354`) on `1c8ff0c03499fb43aee313e3030244313566cc64`: Mobile, Lint & Typecheck (including format check), Migration Full Apply, Boundary Lint, Integration Tests and Web & Admin App Tests passed. API unit suite passed all executed tests (5,295 passed; 110 skipped), but identity-module branch coverage was 84.98% versus 85%; this is a coverage-threshold failure, not a failing test.
- Add a focused `IdentityService.updateOrg` missing-organization regression to exercise the `NotFoundException` guard and assert no update write. Keep the 85% threshold unchanged. Run focused identity tests and a fresh exact-head mandatory CI before declaring REG-020/021 and REG-023 fully validated.
- REG-022 immutable upload/content validation and REG-010 durable onboarding recovery remain open. PR #201 remains open/unmerged. No database, migration, seed, staging, production, deployment or storage-object operation was performed.


## 3 December 2026 — merchant registration exact-head CI #2078

- Refreshed PR #201 on `audit/merchant-registration-verification-completeness-20261202`; exact current head `a92e5683f9871e277928a5f7c726acea144b47bc` passed GitHub Actions run #2078 (`46985158779`). All 10 mandatory jobs succeeded: Mobile, Lint & Typecheck, Unit Tests + Coverage Gates, Integration Tests, Web & Admin App Tests, Migration Full Apply, Boundary Lint, Contract Spec & Codegen, Container Build & Smoke Test, and Build. k6 and staging release were skipped by workflow configuration.
- The missing-organization guard regression closes the previous identity-module branch coverage shortfall (84.98% against 85%) without lowering the threshold. REG-020 and REG-021 fixes and REG-023 pre-S3 tenant/store authorization plus regression coverage are included in the exact-head CI pass.
- Updated `docs/audits/UI-API-WORKFLOW-REMEDIATION-REGISTER.html` to record the final CI result. REG-009 required-document policy, REG-010 durable onboarding recovery, REG-011 format/size/orphan/replacement hardening, REG-019 legacy permission contract, and REG-022 immutable upload design remain open. PR #201 remains open and unmerged pending completion of the merchant registration/verification audit and its remaining policy/security gates.
- No database, migration, seed, staging, production, deployment, provider, worker or storage-object operation was performed.


## 3 December 2026 — adopted merchant onboarding policy defaults

- Created `docs/policies/MERCHANT-ONBOARDING-VERIFICATION-POLICY.md` and updated the living HTML remediation register. These are engineering/operational defaults, not legal determinations or an approved jurisdiction-specific document matrix.
- REG-009: no universal hard-coded document list. Existing document types are evidence categories only. Permit submission while the matrix is pending, prohibit auto-approval, require manual reviewer rationale, and introduce a versioned country × legal-form × business-activity matrix only after compliance approval.
- REG-010: server-side checkpoints contain resource IDs, current step, idempotency keys and timestamps only. Do not persist document bytes, tokens or sensitive form payloads. Expire checkpoint metadata after 30 days; never cascade-delete organization/store/warehouse/document/verification business records on checkpoint expiry.
- REG-011: adopt a configurable 10 MiB per-document maximum; accept PDF/JPEG/PNG/DOC/DOCX; validate signatures and parse with bounded resource use; quarantine every upload; fail closed until an isolated malware scanner (ClamAV adapter recommended) passes. Scanner deployment, signature updates, monitoring and operational runbooks are prerequisites to production enablement.
- REG-019: `admin:merchants:read` grants read-only queue/detail access; `merchant:verification:review` grants decision mutations only. Keep document downloads separately permissioned and tenant-scoped.
- REG-022: presigned PUT targets staging/quarantine only. Server validates/scans and copies to a random final key never exposed through client PUT; DB references only final key. Replacement creates a new version; cleanup staging. Verify copy/metadata/checksum/delete semantics for AWS S3, MinIO and Backblaze B2 before rollout.
- Implementation order: (1) read/review permission separation and API-enforced 10 MiB size cap, (2) cohesive staging → validation/scanning → immutable finalization pipeline, (3) idempotent onboarding checkpoints with 30-day metadata TTL. Do not ship a partial upload pipeline that treats unscanned staging objects as verified.
- No source behavior, database, migration, seed, staging, production, provider, worker or storage-object operation was changed by this policy documentation commit. PR #201 remains open/unmerged pending implementation and exact-head CI.


## 3 December 2026 — merchant read/review separation and upload-size enforcement (CI pending)

- Implemented first source batch on the merchant audit branch:
  - Admin canonical verification queue, merchant-controller verification queue and verification detail GET routes now require `admin:merchants:read`; decision POST remains gated by `merchant:verification:review`.
  - Admin verification queue table/navigation and detail page accept read permission. Read-only users see View only; reviewer-only decision form and document download are hidden and handler-guarded.
  - Verification detail API returns a safe store projection so read-only Admin users do not need merchant store-write/read privileges to load detail.
  - Organization/store document list projections omit storageKey and storageUrl; `admin:merchants:read` is accepted for metadata reads. Presigned document download remains reviewer-only.
  - Added 10 MiB maximum to presign and document-registration DTOs. Web registration and legacy onboarding pass fileSize; the API binds expected ContentLength into the presigned PUT and retains existing HEAD size/MIME comparison before metadata registration.
  - Added DTO boundary tests and route permission metadata assertions.
- Exact-head mandatory CI is pending for this batch. Do not mark REG-019 or the REG-011 size-control subtask CI-validated until it passes.
- Remaining REG-011 work: byte-level format-aware validation, bounded DOCX archive parsing, malware quarantine/scanning and operational scanner lifecycle. REG-022 immutable staging → validation/scanning → final-key promotion is not yet implemented. REG-010 idempotent server checkpoints are not yet implemented. REG-009 jurisdiction matrix remains compliance-dependent.
- Policy decisions remain in `docs/policies/MERCHANT-ONBOARDING-VERIFICATION-POLICY.md`; living status is in `docs/audits/UI-API-WORKFLOW-REMEDIATION-REGISTER.html`.
- No production, database, migration, seed, staging, provider, worker or storage-object operation was performed. PR #201 remains open/unmerged.


## 3 December 2026 — REG-024 organization-wide public eligibility gap

- Confirmed a security/lifecycle inconsistency: organization review decisions set the shared organization verification state, but buyer-facing store/product/offer/checkout paths do not consistently require the owning organization to remain active and VERIFIED.
- Evidence inspected: MerchantController buyer store listing calls listStores with store verification only; MerchantService public store lookup filters store status/verification only; tenant-scope assertProductReadable permits ACTIVE products without checking store/organization verification; CatalogOfferService activeStoreVisibilityPredicate checks store ACTIVE only; SearchService filters ACTIVE products without a shared organization eligibility predicate; OrdersService pre-transaction store check requires store ACTIVE + VERIFIED but omits organization status.
- Adopted REG-024 policy: buyer-facing visibility and purchase eligibility require store ACTIVE + VERIFIED AND organization isActive + verificationStatus VERIFIED. Apply to public store lists/details, product lists/details/search, buyer offer lists/rankings, saved-supplier discovery and checkout.
- Checkout must recheck and lock store/organization eligibility inside the authoritative order transaction to close the race with a concurrent verification rejection/revision.
- When organization status becomes IN_REVIEW, REJECTED or SUSPENDED, all associated stores/offers become unavailable to buyers immediately. Preserve store/product/offer/order/audit records; do not cascade-delete or rewrite historical store statuses.
- Additional-store submission preserves an already VERIFIED organization while that store is pending. The later organization-level review decision remains authoritative because organization legal documents are included in the review.
- Updated the policy decision record and living HTML remediation register. REG-024 source/test remediation is pending; do not close the merchant verification phase until all buyer-facing and transactional paths are covered.

## 3 December 2026 — REG-024 implementation and exact-head validation complete
- Enforced buyer eligibility as store ACTIVE + VERIFIED AND owning organization isActive + verificationStatus VERIFIED.
- Coverage includes public store lists/details, store product collections, product details/variants, empty-query and SKU search, full-text search, search facets and price-sort paths, buyer offer lists/rankings, product-card offer prices/counts, saved-supplier discovery, checkout preview and final checkout.
- Platform-owned canonical products remain publicly readable; seller-derived offer information is filtered independently so an ineligible seller cannot leak through a canonical product card.
- Final checkout rechecks and locks store + organization rows in the order transaction; preview also refuses quotes for ineligible sellers. Historical store/product/offer/order/audit records are preserved.
- Exact-head CI #2097 (47050171257), commit 1699a89f84c6cf52580702389d1f4b4611445406, passed all 10 mandatory jobs: Mobile, Lint & Typecheck, Unit Tests + Coverage Gates, Integration Tests, Web & Admin App Tests, Migration Full Apply, Boundary Lint, Contract Spec & Codegen, Container Build & Smoke Test, Build. k6 and staging release skipped by workflow configuration.
- REG-024 is closed for source implementation and mandatory CI. PR #201 remains open/unmerged pending completion of the broader merchant workflow and policy audit. REG-009 compliance matrix, REG-010 onboarding checkpoints, REG-011 content validation/scanning and REG-022 immutable staging/finalization remain open.
- No production, shared database, migration, seed, staging, deployment, provider, worker or storage-object operation was performed.

## 3 December 2026 — REG-011 / REG-022 upload-pipeline security follow-up
- Confirmed current upload path: presign authorizes tenant/store scope then issues PUT directly under `docs/{orgId}/{storeId-or-org}/{uuid}/{fileName}`; metadata registration inserts that same key into `business_documents.storage_key` after S3 HEAD ContentLength/ContentType checks.
- No separate staging namespace/state, server-side promotion/copy, bounded content read/parser, byte-signature validation or malware scanner/quarantine gate currently exists. StorageService exposes PutObject/GetObject/HeadObject/DeleteObject and presigned GET/PUT only.
- API dependencies do not include a file-type detector, bounded DOCX/ZIP parser or malware scanning client. S3 ContentType and HEAD metadata are not file-content validation.
- The 10 MiB DTO cap and ContentLength passed to the presigner do not by themselves prove that Content-Length is in the SigV4 signed-header set. Verify the generated URL's X-Amz-SignedHeaders and enforce the size again at server finalization.
- Do not ship a partial staging-prefix rename while downloads/review can still resolve the staging key. Cohesive design requires lifecycle state, client-writable staging only, bounded format validation, fail-closed scanner/quarantine, server-only immutable final keys, final-key-only DB registration/download, retry/idempotency, orphan cleanup and AWS S3/MinIO/Backblaze B2 compatibility tests.
- REG-011 content validation/scanning and REG-022 immutable staging/finalization remain OPEN. No source/schema/dependency/object/worker/database/production/staging/provider operation was performed. REG-024 remains complete at exact-head CI #2097; PR #201 remains open/unmerged.


## 3 December 2026 — REG-019 / REG-011 first implementation batch exact-head CI

- PR #201 source head `1d23ff55cb04e3722f4a62d4d9186d14533955fa` passed exact-head GitHub Actions run #2098 (`47055021118`). All 10 mandatory jobs succeeded: Lint & Typecheck, Mobile, Boundary Lint (E6), Unit Tests + Coverage Gates, Integration Tests, Web & Admin App Tests, Migration Full Apply, Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 and staging release were skipped by workflow configuration.
- REG-019 read/review separation is implemented and CI-validated: Admin verification queue/detail GET paths use `admin:merchants:read`; decision mutations remain `merchant:verification:review`; read-only Admin users can inspect safe verification details; decision controls and reviewer-gated document downloads remain unavailable to read-only users; document metadata projections omit storage keys and presigned URLs.
- REG-011 size-control subtask is implemented and CI-validated: 10 MiB per-document limit is enforced by presign and metadata-registration DTOs; Web and legacy onboarding pass file size; presign signs expected ContentLength; registration retains server-side HEAD size/MIME comparison. This does not close byte-level content validation or scanning.
- Still OPEN: REG-011 format/signature validation, bounded DOCX parsing, quarantine and fail-closed malware scanning; REG-022 immutable staging → validation/scanning → server-only final-key promotion; REG-010 server-backed idempotent onboarding checkpoints; REG-009 compliance matrix.
- Next: implement REG-011/REG-022 as one cohesive upload lifecycle with explicit lifecycle state, staging-only client writes, bounded content validation, fail-closed scanner integration, server-only finalization/copy, final-key-only metadata/download, idempotent retries, orphan retention/cleanup, and AWS S3/MinIO/Backblaze B2 compatibility tests. Do not expose unscanned staging objects as verified documents or bulk-move/delete existing objects. Then implement REG-010 metadata-only 30-day onboarding checkpoints.
- PR #201 remains OPEN / UNMERGED pending the broader merchant registration/verification audit. No production, shared database, migration, seed, staging, deployment, provider, worker or storage-object operation was performed.


## 3 December 2026 — REG-011 / REG-022 quarantine pipeline implementation and exact-head CI

- Re-inspected the current PR #201 head `b4c6892057b3a47d7347098cd5d6a32a94c4210d`; the previous entry describing direct-to-final uploads was stale. The branch now implements the cohesive quarantine/finalization path.
- API presign creates a durable upload intent and returns a PUT URL only for a random `quarantine/docs/...` staging key. Final keys are server-generated and never returned as client-write targets.
- Finalization binds intent to actor/org/store/name/MIME/size; checks storage HEAD metadata; reads at most 10 MiB; validates PDF/JPEG/PNG/DOC/DOCX signatures and bounded DOCX ZIP structure; runs ClamAV INSTREAM fail-closed; copies to a server-only final key; rereads and validates final bytes/hash; inserts `business_documents` only against final key with SHA-256 and scanner engine/version/time evidence; then removes staging.
- Durable upload-intent state and migration 0079 support retry/finalization/cleanup. Cleanup worker is disabled by default, requires explicit enablement plus approved retention, uses DB leases/SKIP LOCKED, protects final objects referenced by business documents, and applies bounded retry. Existing legacy document records/objects are not bulk changed.
- Added private ClamAV deployment requirements and rollout gates in `docs/policies/MERCHANT-DOCUMENT-SCANNING-DEPLOYMENT.md`. Missing scanner config or scanner outage blocks finalization. Do not enable production finalization until isolated ClamAV deployment, signatures/monitoring, EICAR/timeout/outage tests and provider compatibility checks are complete.
- Exact current-head PR CI: run #2108 (`47080067907`) on `b4c6892057b3a47d7347098cd5d6a32a94c4210d`; all 10 mandatory jobs succeeded: Lint & Typecheck, Mobile, Unit Tests + Coverage Gates, Integration Tests, Web & Admin App Tests, Boundary Lint, Migration Full Apply, Contract Spec & Codegen, Build, Container Build & Smoke Test. k6 and staging release skipped by workflow configuration.
- REG-011/REG-022 source implementation and mandatory CI are complete, but operational/provider acceptance remains OPEN: add automated AWS S3, MinIO and Backblaze B2 compatibility tests for CopyObject metadata/checksum semantics and deletion consistency; exercise scanner clean/EICAR/unavailable/timeout behavior in isolated integration environment; review MIME parser edge cases. Keep cleanup worker disabled until retention approval.
- Still OPEN: REG-010 idempotent server-backed onboarding checkpoints with metadata-only 30-day expiry; REG-009 jurisdiction × legal-form × business-activity compliance matrix approval. Continue remaining merchant feature UI/API/RBAC completeness review. PR #201 remains open/unmerged. No production, shared DB, staging deployment, scanner deployment, worker enablement, provider test, or storage-object operation was performed.


## 3 December 2026 — REG-010 onboarding recovery source audit

- Audited Web registration at `apps/web/src/app/merchant/register/page.tsx` and returning-organization onboarding at `apps/web/src/app/merchant/onboard/page.tsx`. Both retain the current step, created organization/store IDs, and unsent document File objects only in React component state. Neither wizard loads or persists a server checkpoint. A refresh, tab close, browser restart, or lost client state therefore loses progress and can strand already-created business resources.
- The API has no onboarding-checkpoint resource/table/routes/service. `POST /organizations` calls `IdentityService.createOrg` and generates a new UUID per call; organization and owner membership are correctly atomic, but the operation has no idempotency key. `POST /stores` similarly generates a new UUID per call; `POST /stores/:storeId/warehouses` generates a new warehouse UUID per call. These endpoints are not safely retryable after an ambiguous timeout. The warehouse insert is not grouped with the store insert, and the Web registration flow creates them in separate requests.
- Both wizards upload documents in sequential presign → PUT → finalize/register requests. If a later document fails, earlier documents may already be registered, while the client component loses the uploaded File objects on reload. The document upload-intent lifecycle is separate from the onboarding checkpoint and must remain the source of truth for document upload/finalization state.
- Existing positive control: organization row and initial OWNER membership are inserted in one database transaction. Store row, initial OWNER store membership and outbox event are also inserted atomically. Do not weaken these transactions.
- **REG-010 status: OPEN — verified gap, implementation not yet made.** Do not use localStorage/sessionStorage as a substitute and do not persist form fields, tax identifiers, legal data, tokens, presigned URLs, document bytes, filenames or file contents in checkpoints. Approved checkpoint payload is restricted to authenticated actor/org scope, opaque checkpoint ID, resource IDs already created, current workflow stage, idempotency operation keys, and timestamps. Enforce actor/org ownership on every read/write, server-side expiry after 30 days, and metadata-only cleanup that never deletes organizations, stores, warehouses, documents or storage objects.
- Safe implementation batch should introduce a dedicated checkpoint schema/migration and authenticated CRUD/upsert/resume service; idempotency records must be transactionally coupled to organization/store/warehouse creation and return the original resource result on retry. Document upload intent IDs/statuses should be referenced rather than duplicating upload metadata. Web register/onboard should recover only stage/resource IDs from the API, re-fetch authoritative resource state, and ask the user to reselect any file whose bytes are no longer in memory. Add actor/org isolation, expiry, retry/concurrency, partial-failure and no-business-record-deletion tests before exact-head CI.
- Evidence paths reviewed: `apps/web/src/app/merchant/register/page.tsx`, `apps/web/src/app/merchant/onboard/page.tsx`, `apps/api/src/modules/identity/organizations.controller.ts`, `apps/api/src/modules/identity/identity.service.ts`, `apps/api/src/modules/identity/identity.schema.ts`, `apps/api/src/modules/merchant/merchant.controller.ts`, `apps/api/src/modules/merchant/merchant.service.ts`, and `apps/api/src/modules/merchant/merchant.schema.ts`.
- PR #201 remains open/unmerged. The current documentation-only head `a0647cb184c4856aa5e6472fbc93706fbf5418a7` has no GitHub Actions run; its Web and Admin Vercel status contexts are successful. The preceding source head `b4c6892057b3a47d7347098cd5d6a32a94c4210d` remains covered by mandatory CI run #2108 (10/10 mandatory jobs). Do not describe #2108 as a run on the documentation head.
- No database, migration, seed, staging, production, deployment, provider, worker or storage-object operation was performed in this audit.


## 3 December 2026 — Admin merchant verification UI/API workflow review

- Admin merchant list is the shared ManagementPage configured for `admin:merchants:read`; it lists stores and links to a verification request when a `verificationRequestId` exists. The merchant detail route `/merchants/:id` calls `GET /v1/admin/merchants/:id` and currently displays the store projection (identity, status, organization name, branding, address and technical IDs), not the full legal-organization/document/warehouse review record.
- Admin organization list/detail is a separate workflow protected by `admin:users:read`. The detail API `GET /v1/admin/organizations/:id` returns organization identity plus stores, warehouses, documents and members. The UI has tabs for all five sections. The organization list hosts update-request review; deactivate/reactivate actions require `admin:users:write`.
- Verification queue/detail uses `admin:merchants:read`. The review screen separately gates approve/reject/revision and document download on `merchant:verification:review`. The API review endpoint has the same review permission; the document presign endpoint also requires it. This separation is correct and is covered by permission tests. Rejection reason is required for REJECTED and reviewer notes are required for REVISION both in DTO validation and UI disabled-state logic.
- **Verified Admin UI gap:** verification detail calls `fetchOrgDocuments(req.orgId)`, so it displays all documents for the legal organization, including documents attached to other stores in that organization. The document row exposes `storeId` in the API type, but the UI does not display whether evidence is organization-level or belongs to the store under review. This can cause cross-store evidence confusion. Fix by showing scope explicitly (organization-wide vs named store), and preferably group the list into organization-level and current-store documents, with other-store documents visually separated or omitted from the review evidence panel. Keep download gated by `merchant:verification:review`.
- Admin organization detail's documents tab currently displays metadata only; it has no download action. This is not a permission bypass, but reviewer access is only available from the verification detail route. Confirm whether the intended workflow is to review/download evidence only in the verification context; if yes, keep this restriction and add a clear navigation link from org/store detail to the relevant verification request. Do not broaden download permissions merely to add convenience.
- **API projection note:** `GET /v1/admin/merchants/:id` returns only a store row with organization name; legal identity, organization documents, members and warehouses are exposed through the separate organization-detail endpoint. This separation is valid but the UI should link the store to its organization detail and the relevant verification request so admins can complete the workflow without hunting.
- Existing verification form validation was checked: rejected submissions are disabled until a nonblank reason is entered; revision submissions are disabled until nonblank notes are entered; API DTO independently enforces both.
- Files reviewed: `apps/admin/src/app/merchants/page.tsx`, `apps/admin/src/app/merchants/[id]/page.tsx`, `apps/admin/src/app/organizations/page.tsx`, `apps/admin/src/app/organizations/[id]/page.tsx`, `apps/admin/src/app/verification/page.tsx`, `apps/admin/src/app/verification/[id]/page.tsx`, `apps/admin/src/components/ManagementPage.tsx`, `apps/admin/src/lib/management-tables.ts`, `apps/admin/src/lib/api.ts`, `apps/api/src/modules/admin/admin.controller.ts`, `apps/api/src/modules/admin/admin.service.ts`, `apps/api/src/modules/merchant/merchant.controller.ts`, `apps/api/src/modules/merchant/merchant.service.ts`, `apps/api/src/modules/merchant/dto/review-verification.dto.ts`, and the corresponding Admin tests.
- REG-010 remains OPEN pending the full checkpoint/idempotency implementation and CI. The earlier attempt to compose source edits was aborted before any Git object or branch write because source anchors did not match; no partial source changes were committed. Continue with a tested implementation batch rather than applying unverified string edits.


## 3 December 2026 — Web onboarding retry/partial-failure audit

- In `apps/web/src/app/merchant/register/page.tsx`, step 2 creates a store, saves its ID in component state, then optionally creates a warehouse. If warehouse creation fails, the wizard remains on step 2. Retrying step 2 calls `createStore` again instead of reusing `createdStoreId`, creating another store (and potentially another warehouse). This is a confirmed duplicate-resource path even without a browser refresh.
- In `apps/web/src/app/merchant/onboard/page.tsx`, a network timeout after successful store or warehouse creation but before the response reaches the browser leaves the wizard unaware of the committed resource. Retrying creates a duplicate because the API writes are not currently idempotent.
- Both Web document steps upload each selected file sequentially. If document N fails after earlier documents have finalized, retry loops from document 1 and creates duplicate upload intents/document rows. Selected File objects and progress are only in component memory; after refresh, the user must reselect files and cannot see which file operations already finalized from a checkpoint.
- Verification submission has a separate ambiguous-response case: `submitVerification` can commit a request, then the response can be lost; a retry encounters the existing pending-request conflict. UI should recover by fetching current verification state/history before asking the user to resubmit.
- The intended REG-010 implementation must persist the idempotency operation key before issuing each create request, then persist returned resource IDs/stage. A retry must reuse the exact key. For document work, resume by reading existing document/upload-intent state; never checkpoint file bytes or presigned URLs. After reload, require the user to reselect files only for upload intents that are still incomplete.
- Fix the register-page warehouse failure path specifically: after the store has been created, subsequent retries must never call createStore again. The server idempotency contract is still required for timeouts and concurrent retries; a UI-only guard is not sufficient.
- **Status:** findings recorded; no code change in this audit pass. REG-010 implementation remains OPEN until API, schema, both Web flows, Admin evidence-scope UI, tests and exact-head CI are completed.


## 3 December 2026 — Admin evidence-scope fix exact-head CI checkpoint

- Corrected the Admin verification detail evidence-scope comparison to be null-safe after CI run #2109 exposed a strict-null TypeScript failure. The UI now labels organization-wide evidence, evidence for the store under review, and evidence belonging to another store in the same organization. Download remains gated by `merchant:verification:review`; read-only detail remains gated by `admin:merchants:read`.
- Corrected source commit `3b4c79f38c2b0a15bbb276474e27598458b8ac9c`. Exact-head GitHub Actions run #2110 (`47104855344`) completed SUCCESS with all 10 mandatory jobs: Lint & Typecheck, Mobile, Web & Admin App Tests, Integration Tests, Unit Tests + Coverage Gates, Migration Full Apply, Boundary Lint, Build, Container Build & Smoke Test, and Contract Spec & Codegen. k6 and staging release were skipped by workflow configuration.
- PR #201 remains OPEN / UNMERGED, targeting develop. CI #2110 validates this source commit; it does not validate subsequent changes. Vercel Admin preview is independently rate-limited by the free-plan daily deployment quota; Web preview was skipped. This is not a GitHub Actions failure and no deployment was performed.
- Remaining merchant-workflow work: REG-010 server-backed idempotent onboarding checkpoints and 30-day metadata expiry; Admin navigation between store, organization and verification request; remaining Web/Admin feature parity audit; REG-009 compliance-matrix approval; REG-011/REG-022 isolated ClamAV and S3/MinIO/Backblaze B2 operational acceptance. Keep the cleanup worker disabled until retention approval.
- Next implementation priority remains REG-010, preserving metadata-only checkpoints, actor/org isolation, transactional idempotency, upload-intent references, authoritative resume, and tests for retries, concurrency, expiry and partial failure. Do not store sensitive form fields, tokens, presigned URLs, filenames, or document bytes. Do not perform database, staging, production, provider, scanner, worker or storage-object operations during source implementation.
- User instruction: group related source, tests, documentation and memory changes into one implementation commit and one CI run where practical; continue autonomously without step-by-step approval requests.


## 3 December 2026 — REG-010 Web retry reconciliation batch (partial)

- Updated both merchant Web flows: `apps/web/src/app/merchant/register/page.tsx` and `apps/web/src/app/merchant/onboard/page.tsx`.
- Same-session retry after a store has been created now reuses the saved store ID and reloads that store rather than calling createStore again. This closes the confirmed deterministic duplicate-store path when optional warehouse creation fails after store creation.
- Before creating an optional warehouse on retry, the UI reloads the authoritative warehouse list and checks whether the expected warehouse already exists. Before retrying document upload batches, it reads finalized organization documents and skips entries matching the current store, document type, filename and size. Before verification submission, it checks verification history and navigates to success if a SUBMITTED/UNDER_REVIEW request already exists for the store.
- These are client-side same-session/read-after-write recovery improvements only. They do NOT solve lost create responses before the browser receives a resource ID, browser refresh/restart recovery, cross-tab/concurrent retries, or robust document identity. Server-backed metadata-only checkpoints and transactionally coupled idempotency remain OPEN. Do not mark REG-010 complete based on this batch.
- Source head after the grouped Web changes: `49eec9cc273d2251d30d6534c2dea8929c8ff60a`. No GitHub Actions run was discoverable for this exact head at the time of this update; the combined status only showed Vercel Web/Admin preview rate-limit failures. The previous #2110 run applies only to its own earlier commit and must not be used as validation for this source head. Do not claim this batch passed CI until a run on this exact SHA completes.
- Next: implement server checkpoint CRUD/resume with actor/org scoping and 30-day metadata-only expiry; couple organization/store/warehouse idempotency keys and resource results in the same DB transactions; expose upload-intent state for resumable document work; add unit/integration and Web tests for retries, concurrency, refresh, expiry and partial failures. Keep all sensitive form fields, tokens, presigned URLs, filenames and file bytes out of checkpoints.
- No database, migration, seed, staging, production, deployment, provider, scanner, worker or storage-object operation was performed.


## 3 December 2026 — Admin merchant/organization/verification navigation + CI #2114

- Admin merchant detail now includes a safe latest verification-request ID/status reference and links directly to the matching verification review. Organization navigation is shown only when the viewer also has `admin:users:read`; verification read remains under `admin:merchants:read` and document download remains separately gated by `merchant:verification:review`.
- Admin organization detail now decorates each store with its latest verification request reference. Store names link to merchant detail and verification statuses link to the matching verification request only when the viewer has `admin:merchants:read`; otherwise the page renders non-clickable text/access-required messaging. No evidence-download permission was broadened.
- Added Admin merchant-detail navigation regression assertions. API projections expose only request ID/status; they do not expose verification evidence, storage keys or presigned URLs.
- Exact current PR head `376e9df8a2badcfb5a4e8a8c4c3b278655038e27` passed GitHub Actions CI #2114 (`47126210064`): all 10 mandatory jobs succeeded — Lint & Typecheck, Mobile, Web & Admin App Tests, Migration Full Apply, Boundary Lint, Unit Tests + Coverage Gates, Integration Tests, Build, Container Build & Smoke Test, and Contract Spec & Codegen. k6 and staging release were skipped by workflow configuration.
- REG-010 remains OPEN. The Web retry reconciliation batch is only a same-session/read-after-write mitigation. Server-backed metadata-only checkpoints, 30-day expiry, transactional idempotency for organization/store/warehouse writes, browser refresh/restart recovery and robust upload-intent resume are still required. Do not mark the onboarding recovery feature complete.
- Vercel Admin/Web preview statuses may still be rate-limited by the account's daily deployment quota; CI #2114 is GitHub Actions validation and does not mean a preview deployment succeeded. No staging/production deployment was performed.
- Continue with server-backed REG-010 implementation and tests. Preserve actor/org isolation, do not persist sensitive form fields, tax/legal data, tokens, presigned URLs, filenames or file bytes, and ensure checkpoint expiry only deletes checkpoint metadata. Keep cleanup worker disabled until retention approval. No DB, migration, seed, provider, scanner, worker or storage-object operation was performed.
- User preference: group related source/tests/docs/memory changes into one commit and one CI run wherever practical; avoid repeated CI runs for small changes and proceed without asking for approval at every substep.


## 3 December 2026 — REG-010 checkpoint API foundation
- Added authenticated actor-scoped REGISTER/ONBOARD checkpoint endpoints with 30-day expiry. Stored data is limited to stage, resource identifiers and opaque UUID operation-key slots; no form payloads, tax/legal values, credentials, filenames, document bytes, storage keys or presigned URLs.
- Existing-organization checkpoints require active actor membership; actor identity comes from JWT. Expiry affects checkpoint metadata only and never deletes business resources.
- REG-010 remains OPEN pending transactional create idempotency, operation-key reservation/replay, browser refresh/restart hydration and upload-intent linking/recovery. Migration 0080 is source-only; no live database was modified.


## 3 December 2026 — REG-010 checkpoint API integration audit
- Corrected the implementation status after source inspection at PR #201 source head `b025aeec43ae47532ffebbe83e2fa4c31b5aab53`: migration `0080_merchant_onboarding_checkpoints.sql`, actor-scoped API checkpoint CRUD, metadata-only resource/stage/operation-key fields, organization membership check for ONBOARD, and 30-day expiry logic are present in the API.
- However, both Web flows remain unwired: `apps/web/src/lib/api.ts` has no checkpoint client methods, and neither `apps/web/src/app/merchant/register/page.tsx` nor `apps/web/src/app/merchant/organization/page.tsx` calls the checkpoint endpoints. Browser refresh/restart recovery is therefore still absent.
- The API currently persists operation-key metadata but does not atomically consume those keys in organization/store/warehouse creation or document-upload finalization. Store and warehouse create endpoints still generate fresh resource IDs; this is not transactionally coupled idempotency. Do not mark REG-010 complete based on the checkpoint table/API alone.
- Next source batch: wire both wizards to load/save/clear checkpoints; make organization/store/warehouse create operations replay-safe using actor/org-scoped idempotency keys enforced inside the same transaction as resource creation; add document-intent identity/resume state and per-file reconciliation; test lost responses, refresh/restart, concurrent retries, expiry and cross-actor/org isolation. Persist only approved metadata, never file bytes, auth tokens or full sensitive form payloads. Keep 30-day checkpoint metadata expiry and do not delete business records.
- Exact source head `b025aeec43ae47532ffebbe83e2fa4c31b5aab53` passed GitHub Actions run #2117 (`47150563337`), all 10 mandatory jobs successful. This audit note is documentation-only; no database, migration execution, object-storage operation, scanner deployment, worker enablement, staging or production action was performed.


## 3 December 2026 — REG-010 Web checkpoint + create-idempotency implementation batch
- Both merchant Web wizards now load and save server-backed REGISTER/ONBOARD checkpoint metadata. They restore stage, organization/store/warehouse resource pointers and opaque operation-key UUIDs after refresh. Form values, legal/tax details, credentials, document filenames, presigned URLs and file bytes are not persisted; users re-enter non-persisted form details and reselect files after a browser restart.
- The Web API client now exposes typed checkpoint GET/POST/DELETE methods and sends persisted `Idempotency-Key` headers for organization, store and warehouse creation. Both wizard flows persist the key before sending the create request, then retain it through subsequent checkpoint updates.
- Organization creation uses the persisted UUID as the organization resource ID and safely replays only when the caller still has ACTIVE MERCHANT_OWNER membership and the submitted organization fields match. Store creation similarly replays only for the ACTIVE OWNER membership and matching store payload; warehouse creation replays only for the same store and matching warehouse payload. Concurrent duplicate inserts are reconciled after the transaction conflict; mismatched payload/key reuse returns Conflict. Existing calls without an idempotency header retain random-ID behavior.
- Checkpoint resource IDs remain metadata only. The API continues to enforce actor scope; org membership is checked on ONBOARD saves. Checkpoint expiry remains 30 days and never deletes business resources.
- REG-010 is PARTIALLY IMPLEMENTED, NOT CLOSED: document upload intent creation is not yet linked to a persisted per-file idempotency key, uploaded-but-unregistered staging objects cannot be resumed after browser restart, and selected File objects cannot be restored (users must reselect). Add per-file upload operation identity/status and safe reconciliation/cleanup before closing.
- Source validation and exact-head mandatory CI are pending for the consolidated commit. No live database migration, production/staging deployment, storage-object operation, scanner deployment or cleanup-worker enablement was performed.
- Continue with one grouped commit/CI run where practical, and keep PR #201 open/unmerged until the merchant UI/API/RBAC audit is complete.


## 3 December 2026 — REG-010 per-file upload resume implementation
- Document upload intents now accept a stable per-file UUID idempotency key. The Web derives that UUID from SHA-256 of the selected file bytes plus organization/store scope, document category and file metadata; the raw digest is not persisted in the checkpoint.
- Both registration and returning-merchant onboarding re-create the same key when the same file is reselected after browser restart. The API reuses the actor/org/store-bound upload intent and staging key for an interrupted UPLOADING intent, rejects mismatched actor or metadata reuse, and reports already-finalized intents without issuing another PUT URL.
- The organization document upload UI uses the same deterministic intent behavior. Finalization continues to use the existing quarantine, validation, fail-closed scan, immutable final-key and cleanup lifecycle. Users must reselect files after refresh; file bytes and presigned URLs are never stored in checkpoints.
- Added regression coverage for deterministic per-file key recreation/differentiation and server-side upload-intent replay/actor-metadata rejection. Exact-head CI is pending for the consolidated change set. REG-010 remains implementation-pending-CI; retain the 30-day metadata-only checkpoint expiry and never delete business resources on checkpoint expiry.


## 4 December 2026 — REG-010 per-file retry edge and exact-head validation checkpoint
- Source head reviewed: `eb9f56e3c0a039b376ffe33a05686b4a3c6b0b37` (`feat(onboarding): implement durable recovery and idempotent uploads`). The latest PR head is newer than CI #2117/#2114; no GitHub Actions run was discoverable for this exact SHA. Combined commit status reports only Vercel Web/Admin preview failures caused by the deployment build-rate quota. Treat GitHub Actions validation as PENDING, not passed or failed.
- Static source review confirms metadata-only REGISTER/ONBOARD checkpoint CRUD with 30-day expiry, create idempotency for organization/store/warehouse, deterministic per-file upload-intent keys, actor/org/store-bound intent replay, and Admin evidence/navigation work. REG-010 remains OPEN pending exact-head CI and full regression review.
- Newly identified edge case: `createDocumentUploadIntent` replays an existing intent in `CLEANED` state as though it were uploadable, but `uploadDocument` only claims intents in `UPLOADING` state. Because the Web key is deterministic for the same selected file, a same-file retry after the cleanup worker has marked an abandoned intent CLEANED can become permanently stuck on that intent. Add an explicit safe terminal-intent retry/re-key policy and regression test; do not silently reopen a row if cleanup may still be in progress.
- Keep REG-009 jurisdiction/legal-form/activity matrix approval deferred. Keep ClamAV deployment/signature lifecycle and AWS S3/MinIO/Backblaze B2 compatibility acceptance as deployment gates. Cleanup worker remains disabled until retention approval. No DB migration execution, provider test, scanner deployment, storage-object operation, staging or production deployment was performed.
- Continue grouped source/test/docs/memory work in one meaningful commit and one CI run where practical. PR #201 remains open/unmerged until the complete merchant registration/verification UI/API/RBAC audit is finished.


## 4 December 2026 — REG-010 cleaned-intent retry remediation submitted
- Fixed the deterministic per-file retry edge in `MerchantService.createDocumentUploadIntent`: a `CLEANED` intent with no registered document can be reopened using a compare-and-set update because cleanup has confirmed both server-owned objects were deleted. The retry resets cleanup leases/attempt metadata and refreshes the retention clock while preserving the deterministic upload-intent identity.
- Intents in `CLEANING`, `CLEANUP_PENDING` without a finalized document, `FINALIZING`, or terminal `FAILED` state are no longer returned as if they were writable. A cleanup worker must not race a client PUT; terminal cleanup failures require operational reconciliation rather than silently reopening potentially orphaned objects.
- Added regression tests for safe CLEANED re-open and refusal while cleanup owns the intent. This source batch is submitted on the PR branch; exact-head mandatory CI is required before considering the fix validated. No live database, storage, scanner, worker, staging or production operation was performed.


## 4 December 2026 — Verification review state-machine hardening
- Found an API/UI state mismatch: Admin correctly exposes review controls only for `SUBMITTED` and `UNDER_REVIEW`, but the API previously rejected only `APPROVED`/`REJECTED`, allowing a stale `REVISION` request to be approved or rejected later through a direct API call after a newer request had been submitted.
- API review now accepts decisions only for `SUBMITTED`/`UNDER_REVIEW`; `REVISION` is treated as a completed decision for that request and receives `resolvedAt`. Merchant resubmission creates a new request; old revision requests remain immutable history and cannot mutate current store/organization status.
- Added regression coverage for refusing decisions on all non-open statuses and for recording resolution time for REVISION. Exact-head CI is pending; PR #201 remains open/unmerged. No database or live environment changes were made.


## 4 December 2026 — Verification evidence scope correction
- Admin verification detail previously called the organization-wide document list, causing evidence from unrelated stores in the same organization to appear in an individual store's review. Labels disclosed the other store, but the review evidence panel was not request-scoped.
- Added read-only `GET /v1/verification/:id/documents`, guarded by `admin:merchants:read`. It returns only organization-wide documents plus documents belonging to the request's store, with a safe metadata projection that excludes storage keys and presigned URLs. Existing organization detail retains the full organization document list. Reviewer-only download permission remains unchanged.
- Admin verification detail now uses the request-scoped endpoint. Exact-head CI is pending; no DB/schema changes or live environment operations were performed.

- Added focused service regression tests for request-scoped evidence filtering and safe projection; tests assert the query contains organization + current-store scope (including org-wide rows) and omits storage credentials. Exact-head CI remains pending.


## 4 December 2026 — exact-head CI typecheck correction
- Exact PR #201 workflow run #2159 (run ID 47231489454) failed in `Lint & Typecheck` at API typecheck: `apps/api/src/__tests__/unit/merchant/merchant.verification-evidence.spec.ts(22,19): TS2532 Object is possibly 'undefined'`. The remaining dependent jobs were skipped; Mobile passed. Do not treat this run as full CI validation.
- Corrected the test's unchecked `findMany.mock.calls[0][0]` access with an optional call lookup and an explicit failure guard. Source commit: `2e5dc965e81129ddcc72dc09ca28da3f79d86643`.
- No exact-head Actions run is yet discoverable for the correction. REG-010, verification state-machine hardening and request-scoped evidence isolation remain pending exact-head mandatory CI and further regression review. PR #201 remains open/unmerged. Do not merge or deploy; no DB, migration, scanner, storage, worker, staging or production operation was performed.


## 4 December 2026 — verification review-state regression alignment
- Exact-head CI #2161 (run ID 47287006424) validated TypeScript, lint, mobile, Web/Admin tests, migration full apply and boundary lint. API unit/coverage and integration jobs each exposed the same stale integration assertion in `admin-moderation.postgres.spec.ts`: it expected legacy text `already resolved`, while the hardened API correctly rejects a second decision with `Verification request is not open for review`.
- Updated the integration assertion to match the current explicit open-state contract; this changes the expected message only, not the state-machine behavior. Focused/full exact-head CI remains pending. Preserve the fail-closed behavior: REVISION is a completed decision; merchant resubmission creates a new request and prior history remains immutable.
- Run #2161's API coverage had 5,317 passing and 1 failing tests; integration suite had 1,865 passing and 1 failing tests. Both failures identify the same assertion. PR #201 remains open/unmerged. No production DB, migration execution, scanner, object storage, worker, staging or production operation was performed.


## 4 December 2026 — onboarding checkpoint coverage gate resolved (CI #2166)
- Exact PR #201 head `c7da0ae66a8bcc7b67a7d844a5154f702f911604` passed CI run #2166 (run ID `47326780251`). Unit Tests + Coverage Gates, Integration Tests, Lint & Typecheck, Mobile, Web & Admin App Tests, Migration Full Apply, Boundary Lint, Contract Spec & Codegen, Container Build & Smoke Test and Build all completed successfully. k6 Smoke Test and Trigger Staging Release were skipped by workflow conditions; no staging deployment occurred.
- API unit/coverage suite completed with 5,325 passed and 110 skipped tests (341 test files passed, 6 skipped). The identity-module branch coverage threshold (85%) is now green. The preceding run #2162 failed only because identity branch coverage was 84.75%; this was corrected with additional checkpoint tests, not by lowering thresholds.
- Added explicit coverage for expired existing checkpoint reset (not just missing checkpoint creation) and valid REGISTER checkpoint saves without an organization membership or optional metadata. Existing checks continue to cover active/inactive membership, input validation, allow-listed resource IDs/UUID operation keys and actor/flow-scoped clearing.
- CI #2166 is the first fully green exact-head mandatory validation for the current merchant verification/onboarding change set. PR #201 remains OPEN and UNMERGED; this does not authorize release merge. Continue the remaining merchant UI/API/RBAC audit and operational acceptance gates before release. No production database, production/staging deployment, storage provider operation, scanner deployment or cleanup-worker enablement was performed.
- Continue grouping related changes and keep this project memory plus the HTML remediation register synchronized in the same documentation commit where practical.


## 4 December 2026 — merchant registration/verification checkpoint and next feature
- Refreshed live GitHub state: PR #201 remains OPEN / UNMERGED, targeting develop, current branch head `065fe80eb72defc92f611ab3adb105cba19d1d4f`. It is mergeable at this check but must remain open until the broader cross-feature UI/API/RBAC audit is complete.
- Exact current-head GitHub Actions run #2170 (`47333613880`) on `065fe80` completed SUCCESS. All 10 mandatory jobs passed: Lint & Typecheck, Mobile, Web & Admin App Tests, Migration Full Apply, Integration Tests, Unit Tests + Coverage Gates, Boundary Lint, Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 Smoke Test and Trigger Staging Release were skipped by workflow configuration. No staging release occurred.
- The application-source head `c7da0ae66a8bcc7b67a7d844a5154f702f911604` passed exact-head CI #2166 (`47326780251`) with all 10 mandatory jobs. The four later commits through `065fe80` are workflow/test/documentation-only; the current branch head is independently green in #2170. The earlier failed/cancelled runs #2167–#2169 were superseded by #2170 and are not current blockers.
- REG-010 implementation now includes actor/org-scoped metadata-only REGISTER/ONBOARD checkpoints (30-day metadata expiry), transactional idempotency for organization/store/warehouse creation, deterministic per-file upload-intent replay, and safe CLEANED-intent reopening only after cleanup ownership is released and no business document references the intent. Browser File objects must still be reselected after restart; sensitive form data, filenames, tokens, presigned URLs and file bytes are not checkpointed. Source and mandatory CI are validated; do not overstate this as restoring browser-held file bytes.
- Verification review now rejects decisions on non-open request states; REVISION is immutable resolved history and resubmission creates a new request. Admin evidence is request-scoped to organization-wide plus current-store documents, with metadata-only projection; storage keys/presigned URLs remain hidden and download remains reviewer-gated. Admin navigation and read/review permission separation are covered by regression tests.
- Merchant registration/verification source-workflow milestone is sufficiently reconciled to begin the next feature audit because remaining holds are explicitly isolated: REG-009 jurisdiction × legal-form × activity document matrix requires compliance approval; REG-011/REG-022 still require isolated ClamAV clean/EICAR/unavailable/timeout acceptance, parser edge review and AWS S3/MinIO/Backblaze B2 copy/checksum/delete compatibility tests; cleanup worker stays disabled until retention approval. Do not invent document requirements or perform operational acceptance against shared/live systems.
- Next feature workflow: catalog/product management. Audit Web merchant product/catalog creation and lifecycle, Admin product/catalog management, and API routes/services/DTOs/RBAC together; record every UI/API parity gap and grouped remediation in the living HTML register. Do not merge PR #201 or promote/release as part of this audit.
- User's execution preference remains: group related source, tests, register and memory changes into one meaningful commit and one CI run where practical; continue autonomously without routine step-by-step approval. No DB, migration execution, seed, storage-object operation, scanner deployment, worker enablement, staging or production action was performed.


## 4 December 2026 — catalog/product workflow audit, remediation batch
- Started the next feature after the merchant registration/verification checkpoint: merchant Web Product Studio, Admin product management/moderation, Catalog API, and product RBAC.
- CATA-001 (P1): P11 Admin API state mutations `startProductReview` and `moderateProductP11` were guarded by `admin:merchants:read`. Changed both to `admin:products:moderate`; added controller metadata regression coverage. Moderation queue/history remain read-only.
- CATA-002 (P1): Admin ProductDetails moderation controls used the legacy endpoint to approve/reject products regardless of the P11 state machine. Updated controls: SUBMITTED → Start review; UNDER_REVIEW → Approve/Reject (rejection reason required); only legacy ACTIVE records retain legacy archive. DRAFT products can no longer be approved directly from Admin UI. Updated status filters to include P11 states.
- CATA-003 (P1): Product Studio edit state discarded API status/rejection reason and therefore defaulted every product to DRAFT. The edit hook now hydrates and refreshes governance state, updates it after saves, and disables the editor/progress navigation while SUBMITTED or UNDER_REVIEW. Governance actions reload product state rather than relying on a server refresh that does not reset client hook state.
- CATA-004 (P2): Product Studio was accessible with `merchant:products:write` while offer creation requires `catalog:offers:write`. The Offer step now explains the separate permission, and final save skips offer creation for product-only users while still saving the product. Added UI regression coverage.
- This remediation batch is committed with focused API/UI tests and the living register. CI status is PENDING until the exact new head run completes; do not treat these changes as validated before then.
- Remaining catalog/product audit findings: media edit UI changes are currently local-only (the edit page does not wire the hook's add/remove/reorder callbacks and edit save does not reconcile media); media presign endpoint is not bound to a product and does not enforce the UI's MIME/5 MB limit server-side; Product Studio product creation has no durable idempotency key for a lost create response; attribute/schema/media loads in edit mode swallow errors; clearing all attributes may skip the replacement call; merchant UI requires `catalog:products:read` while some API reads rely only on active store membership. Reconcile the read policy without breaking public buyer access.
- Next within this feature: complete media lifecycle/presign authorization, variant editing parity, product create retry/idempotency, catalog import workflow, and merchant/API read-permission alignment. Keep PR #201 open and unmerged until the broader feature-by-feature UI/API/RBAC audit is complete.


## 4 December 2026 — verified develop-to-staging release policy authorized
- User explicitly confirmed that completed work merged into `develop` must be reflected in the deployed test application and test database. This authorizes the guarded staging release path only; it does not authorize production deployment or production database changes.
- CI policy is being updated to invoke reusable `.github/workflows/release.yml` after every successful push CI run on `develop`, bound to the exact `github.sha`. Pull-request and `main` events remain excluded. The release workflow validates the GitHub `staging` environment, exact approved database/role identities, distinct migration/seed/audit credentials, migrations, RBAC seed, migration ledger, Render deploy SHA and `/v1/readyz`.
- Staging API target: Render service `scs-api-staging` (`srv-daklr78ae00c73bstr50`), branch `develop`, URL `https://scs-api-staging.onrender.com`. Render auto-deploy remains disabled; release workflow performs explicit exact-SHA deploys.
- No staging migration, RBAC seed or deployment has been run by this policy change itself. A release is successful only when validation, database-release and deploy jobs all pass. Missing/mismatched secrets, vars, target approvals or environment protection must fail closed before mutation. If GitHub staging environment protection requires a reviewer, that approval remains required.
- CI checkpoint: develop commit `be4c23f139258e588a6b7bf8e27b19605e7a48a7` passed all 10 mandatory jobs in run `47372553642`; k6 was skipped by its main-only condition and staging release was skipped because the former explicit `false &&` gate disabled it. This confirms CI only, not staging DB/app deployment.
- PR #201 is merged into develop (merge commit `be4c23f139258e588a6b7bf8e27b19605e7a48a7`). Earlier entries describing PR #201 as open/unmerged are historical checkpoints superseded by this state. PR #202 remains open pending current exact-head validation and promotion.
- Operational rule: keep production `main` and production DB separate. Never run staging credentials or migrations against production. Report CI validation, staging database update, and application deployment as three separate checkpoints. Only resume user-facing feature testing after the exact deployed SHA and readiness endpoint are verified.


## 5 December 2026 — CATA-008 fail-closed Product Studio edit loading
- Removed silent empty-array fallbacks for required product attribute, variant, and media reads in initial edit hydration and conflict reload. A failed request now follows the existing load-error path rather than presenting incomplete data as a valid empty collection.
- Per-variant attribute reads now fail the aggregate load instead of being silently omitted. Product-type schema 404 is explicitly treated as a supported no-schema/legacy case; other schema failures set the editor load error.
- This is a client-side safety remediation only. No database/API data was changed and no staging or production deployment occurred. Exact-head CI is pending. CATA-005 (persistent media edit wiring), CATA-006 (product-scoped validated media uploads), and CATA-007 (durable create idempotency) remain open.
- Continue batching related source, regression tests, audit register, and project-memory updates; do not claim the broader catalog workflow complete.


## 5 December 2026 — CATA-008 merged; media workflow re-audit
- PR #206 CATA-008 was marked ready and squash-merged into develop as `040c77d24ac687b44df35f7de9c7afe9bd49cf9c`. Exact-head PR CI passed.
- Develop push CI #2185 (`47499381050`) passed all 10 mandatory application/validation jobs. k6 skipped. Release validation failed; database migration/seed, Render deploy and health check skipped. Do not claim staging is updated.
- CATA-005 rechecked: StepMedia accepts editMode/productId/existingMedia props but destructures only state/setState. Edit page passes existingMedia but no callbacks. Hook's media handlers are not wired; local media items lack DB media IDs; remove handler compares DB ID to storage key/display URL; no alt-text PATCH endpoint exists. CATA-005 remains OPEN.
- CATA-006 rechecked: generic POST /v1/media/presign accepts only filename/MIME, not productId; no product ownership check, server-side MIME/5 MB policy, or uploaded-byte verification before DB attachment. StorageService supports headObject/readObjectBuffer and content-length signing but endpoint does not apply them. CATA-006 remains OPEN.
- CATA-007 durable create idempotency and CATA-009 merchant read-permission alignment remain OPEN. CATA-010 storage-key persistence is merged but does not close media edit lifecycle.
- Next implementation must include persistent media identity, PATCH alt-text endpoint, validated full-order reorder (reject duplicates/foreign/omitted IDs), product-scoped presign and object verification before DB attachment, regression tests, audit register and memory updates in a grouped commit. No main promotion, staging DB mutation or deployment was confirmed.


## 5 December 2026 — CATA-005 persistent media edit UI follow-up
- PR #208 was squash-merged into develop as `e8790274b1e2d47978f1b736552e51e385aa99d7`; exact-head CI #2188 passed all 10 mandatory jobs.
- Follow-up branch `fix/catalog-media-edit-ui-20261205-batch` retains database media IDs in edit state and wires StepMedia add/update/remove/reorder controls to the persistent API handlers. Alt text persists on blur; remove uses the media row ID; ordering and primary selection submit the full ordered ID list.
- Focused StepMedia component regression tests were added. This branch is pending exact-head CI and must not be described as complete before it passes.
- CATA-006 remains open: edit uploads still use the generic presign route. Product-scoped authorization, server-enforced MIME/size policy, and uploaded-object verification are required. No database, storage-object, staging or production mutation was performed.
- Correction from the 6 December run: develop CI #47572852909 passed all 10 application gates. Its release-validation job did not receive `STAGING_READ_ONLY_AUDIT_DATABASE_URL` and `STAGING_RBAC_SEED_DATABASE_URL`, so Render deployment, database migration/seed and health checks were skipped. Staging is already configured; treat this as the specific workflow secret-delivery gap observed in that run, not as evidence that staging itself is unconfigured. Do not bypass the three-principal database security model or claim a deployment until verified.


## 5 December 2026 — PR #209 exact-head CI failure and correction
- PR #209 exact head `e5135c8664d4acdb4e7a4458778b25371a77daa4` CI #2190 failed only the Web & Admin App Tests job. In the web suite, 41 files / 237 tests passed; the new Product Studio media edit test file had 3 failing tests. All other mandatory jobs passed (lint/typecheck, mobile, migration full apply, unit/coverage, boundary lint, integration, contract/codegen, container build, build).
- Failure diagnosis: rendered React components leaked between test cases because explicit cleanup was missing; the alt-text test queried an earlier mounted component. Correction: add afterEach(cleanup), pass the live input value to alt-text persistence on blur, fail closed for edit-mode removal without a persistent media ID, and preserve media IDs during conflict reload.
- These corrections were committed to PR #209; the corrected exact-head CI passed all 10 mandatory jobs and the PR was squash-merged into develop as `e2a1a19a2621f39b938ac2105a8c4234f11f935c`.
- No database or staging mutation is performed by this source-only correction. Develop run #2189 application gates passed, while its staging release validation remains waiting for environment/release approval; do not claim staging is deployed until the release workflow completes its own gates and verifies deployed SHA/readiness.


## 6 December 2026 — CATA-005 merged and CATA-006 secure media upload
- PR #209 merged to develop as `e2a1a19a2621f39b938ac2105a8c4234f11f935c` after exact-head CI passed all 10 mandatory jobs.
- Develop CI #47572852909 passed all 10 application gates. Release validation stopped before deploy/database/health-check jobs because that workflow execution did not receive `STAGING_READ_ONLY_AUDIT_DATABASE_URL` and `STAGING_RBAC_SEED_DATABASE_URL`. Staging is already configured; track this exact secret-delivery issue and do not describe staging as unconfigured. No deployment or database mutation was confirmed.
- CATA-006 branch: `fix/catalog-media-upload-security-20261206`. Product Studio uploads now use `POST /v1/products/:productId/media/presign`; presign checks product edit ownership under actor context, JPEG/PNG/WebP allowlist, 1 byte–5 MB size, and signs Content-Length. Random temporary object keys bind product ID and actor ID.
- Media attachment verifies exact product/actor key scope, storage HEAD size/content type, image bytes/signature, copies to canonical product key, inserts DB media metadata, and best-effort deletes the temporary object. External URLs are restricted to HTTP(S), and unscoped object keys are rejected. Product Studio passes the saved product ID and file size to the API.
- Added tests for scoped upload keys, image signatures, presign authorization, MIME/size rejection and signed content length. CATA-006 remains OPEN pending exact-head CI and complete add-media storage lifecycle test coverage. No staging DB/storage object mutation has been performed.
- Continue with CATA-007 product-create idempotency, CATA-009 merchant read-permission alignment, then variants and catalog import workflow completeness. Group related implementation/tests/docs into a single PR and squash merge after all gates pass.


## 6 December 2026 — CATA-006 implementation update
- The active branch is `fix/catalog-media-upload-security-20261206`.
- Product Studio now requires the persisted product ID before upload and calls the product-scoped presign endpoint with filename, MIME and exact file size. The endpoint authorizes product editing in actor context; validates JPEG/PNG/WebP, 1 byte–5 MB and filename length; and signs Content-Length against a random key scoped to product and actor.
- The attach service verifies the temporary key belongs to the exact product and actor, checks storage metadata and actual image signature, copies to a canonical product key, attaches the DB row under a fresh actor scope, cleans up the temporary object, and removes the canonical copy if DB attachment fails. Arbitrary object keys are rejected; external media URLs must be HTTP(S).
- Added API tests for presign authorization/policy, scoped keys, image signatures, successful promotion, metadata/signature rejection and cleanup after DB failure. CATA-006 remains OPEN until exact-head CI passes.
- CATA-005 PR #209 is merged to develop as `e2a1a19a2621f39b938ac2105a8c4234f11f935c` after 10/10 exact-head CI.
- Staging is already configured. Develop CI #47572852909 passed all 10 application gates, but its release validation job did not receive the read-only-audit and RBAC-seed database URL secrets; deployment, DB migration/seed and health checks were skipped. No staging deployment or database mutation is confirmed.


## 6 December 2026 — CATA-006 closed; CATA-007 product-create idempotency
- CATA-006 PR #210 merged to develop as `9c2864a9fcec8bfcb4958f886a1a7fe28934f240`. Exact-head run #47576219182 on `877ddcd3ae2775e9526ca740dbb3e9958ee98260` passed all 10 mandatory jobs (mobile, lint/typecheck, API unit/coverage, integration, boundary lint, Web/Admin, migration full apply, build, container smoke, contract/codegen). CATA-006 is CLOSED at source/CI level.
- Develop push CI #47577769540 is in progress on the merge SHA; do not claim staging deployment or database mutation.
- CATA-007 source finding: `CatalogService.createProduct` canonical identifier matching is not a request-idempotency mechanism. Product creation has no idempotency key/fingerprint; the existing migration 0033 fingerprint applies to master orders only. The Web `createProduct` helper sends JSON without an idempotency header. A retry after a lost response can create another merchant product.
- Active branch: `fix/catalog-product-create-idempotency-20261206`. Required design: server-computed canonical request fingerprint, idempotency key scoped to authenticated actor and store, same-key/same-payload replay returns original product, same-key/different-payload returns conflict, concurrent requests protected by a database uniqueness constraint, and atomic product/idempotency persistence under the user actor transaction. Preserve backward compatibility for clients that do not send a key until rollout is complete. CATA-007 remains OPEN until implementation, API/client tests and exact-head CI pass.
- CATA-009 read-permission alignment remains in audit; current merchant read-role seed includes `catalog:products:read` for MERCHANT_OWNER and MERCHANT_STAFF, and the existing catalog read-permission tests cover moderation history and import-job read routes. Continue checking every read route and UI permission use before closure.
- Continue variants and catalog import workflow audits after CATA-007/CATA-009. Group source, tests, audit register and memory into one PR and squash-merge after all mandatory gates pass.


## 6 December 2026 — CATA-007 implementation checkpoint
- Develop push CI #47577769540 completed with all 10 mandatory application checks successful. The separate staging release validation job is waiting; do not claim a staging deployment. No staging database mutation was performed.
- CATA-007 branch: `fix/catalog-product-create-idempotency-20261206`.
- Added migration `0081_catalog_product_create_idempotency.sql` with a unique actor+store+idempotency-key claim, server-computed SHA-256 request fingerprint, and product result reference. API validates `Idempotency-Key`, claims the key before canonical matching/creation, and completes the claim with the resolved product in the request actor transaction. Same key + same request replays the original product; same key + changed request returns 409. Calls without a key preserve legacy behavior.
- Product Studio creates one key per mounted product-create intent and reuses it across retries; buyer-api sends the header. Added fingerprint tests for property-order stability and changed payloads. CATA-007 remains OPEN pending exact-head CI and remediation of any failures.
- Audit register updated at `docs/audits/UI-API-WORKFLOW-REMEDIATION-REGISTER.html`.


## 6 December 2026 — CATA-007 merged
- PR #211 squash-merged to develop as `27c737cbe04732496666eaecbad28d55ded4b264`.
- Exact-head CI #47579870023 passed all 10 mandatory gates: Mobile, Lint & Typecheck, Unit/Coverage, Boundary Lint, Integration, Web/Admin, Migration Full Apply, Build, Container Build/Smoke, Contract Spec/Codegen. Optional k6 and staging release trigger were skipped.
- Migration 0081 adds durable unique actor+store+idempotency-key claims, server-computed SHA-256 request fingerprint, product reference, and canonical-match replay marker. API supports same-key/same-payload replay and rejects changed-payload key reuse with 409. Product Studio generates and reuses a key across retries. The request-scoped actor transaction makes claim and product resolution/creation atomic.
- CATA-007 CLOSED at source/CI level. This does not establish that the staging release ran or that staging DB migration was applied. Verify develop push CI and actual staging release/health separately.
- Audit register updated at `docs/audits/UI-API-WORKFLOW-REMEDIATION-REGISTER.html`.


## 6 December 2026 — CATA-009 merchant catalog read permission fix
- CATA-009 finding confirmed: merchant UI navigation/route gating used `catalog:products:read`, and the canonical seed grants it to ADMIN, MODERATOR, MERCHANT_OWNER, MERCHANT_STAFF and BUYER, but six authenticated CatalogController read endpoints lacked an API permission guard and relied only on tenant/public visibility checks.
- Branch: `fix/catalog-merchant-read-permission-20261206`. Added `PermissionsGuard` + `RequirePermission('catalog:products:read')` to store product list, product detail, variant matrix, product variants, store variants, and product media reads. Existing org/store membership and public visibility checks remain. Private product/variant attribute reads continue to require `merchant:products:write` as Product Studio edit data.
- Expanded `catalog-read-permissions.spec.ts` to cover all six endpoints and the canonical read permission across ADMIN, MODERATOR, MERCHANT_OWNER, MERCHANT_STAFF and BUYER. Existing Web route tests cover merchant navigation/route gating.
- Audit register records CATA-009 implementation; remains OPEN pending exact-head CI. No staging deployment or database changes.


## 6 December 2026 — CATA-007 and CATA-009 integrated into develop
- PR #212 `fix(catalog): align merchant catalog read permissions` merged to `develop` as `476bc26f959652903c31b280d7cf9184e2be9935`. Exact PR-head CI run #47582840703 passed all 10 mandatory jobs: Lint & Typecheck, Mobile, Integration Tests, Migration Full Apply, Boundary Lint, Unit Tests + Coverage Gates, Web & Admin App Tests, Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 and staging release were skipped.
- CATA-009 is CLOSED at source/PR-CI level: six authenticated catalog read handlers now require `catalog:products:read`; existing tenant/store visibility checks remain, and the canonical role seed covers ADMIN, MODERATOR, MERCHANT_OWNER, MERCHANT_STAFF and BUYER.
- PR #213 `fix(admin): make product creation retry-safe` merged to `develop` as `eed93c5daf592048bbb1b42de0e446bead99b767`. Exact PR-head CI run #47583627367 passed all 10 mandatory jobs; k6 and staging release were skipped.
- CATA-007 is CLOSED at source/PR-CI level: Admin product creation now forwards a validated idempotency key through AdminService/CatalogService, Admin ProductForm reuses one key across ambiguous retries, and migration 0082 allows null store scope for platform-global Admin products using a generated normalized scope key. This completes the Admin half of the merchant product-create idempotency work already merged in PR #211.
- Current develop push CI run #47594373557 is pending on exact merged SHA `eed93c5daf592048bbb1b42de0e446bead99b767`. Do not treat the PR-head green runs as a substitute for this consolidated develop run.
- No staging deployment, staging DB migration/seed, database mutation, production action, provider call or worker activation was performed. Staging release validation remains a separate checkpoint; do not promote develop to main based on these source merges alone.
- Next: continue variant editing and catalog import workflow completeness across Web, Admin and API; group related source, regression tests, audit register and memory updates to minimize CI runs.


## 6 December 2026 — CATA-011/CATA-012 source audit
- CATA-011 confirmed: Web Product Studio edit page passes `editMode` to `StepVariants`, but edit mode renders existing variants as read-only cards and exposes no mutation action/callback. API product-scoped variant PATCH and typed attribute-value GET/PUT routes already exist under `merchant:products:write`. Admin has a dedicated variant editor, but `apps/admin/src/app/variants/[id]/edit/page.tsx` silently swallows typed-attribute GET failures and sends scalar PATCH and full attribute PUT separately; this can hide incomplete state and produce partial saves. Remediation: add merchant variant edit/create/deactivate capability, fail-closed Admin attribute hydration, safe save recovery/atomicity, and focused UI/API tests.
- CATA-012 confirmed: `CatalogImportService.validate` persists `planSnapshot` and `refsSnapshot`, but `getPreview` and `execute` rely only on the process-local `planCache`; the persisted snapshots are not rehydrated. A process restart or load-balanced request to another API instance can lose the validated plan and fail preview/execute even though the import row and snapshots exist. Remediation: reconstruct the plan and resolver Maps from durable snapshots, persist/reconstruct preview errors/publishability, add an atomic execution claim/status transition, and test restart/cross-instance/concurrent execution.
- Audit register updated at `docs/audits/UI-API-WORKFLOW-REMEDIATION-REGISTER.html` in docs-only commit `1639f6f472b716b212a562a11f12e1b93894f6db` with CATA-011 and CATA-012 findings and current CATA-007/CATA-009 merge status.
- No source code, database, object storage, staging or production resource was changed in this audit pass. Consolidated develop CI #47594373557 remains pending on source integration SHA `eed93c5daf592048bbb1b42de0e446bead99b767`; no deployment or DB migration/seed is confirmed.


## 6 December 2026 — CATA-011 atomic variant edit and CATA-012 cross-instance checkpoint
- Exact source head `10e247c4d91c491350a053bb7229eeb05637b858` passed GitHub Actions run #2234 (`47643915964`). All 10 mandatory jobs succeeded: Lint & Typecheck, Mobile, Migration Full Apply, Boundary Lint, Integration Tests, Web & Admin App Tests, Unit Tests + Coverage Gates, Build, Container Build & Smoke Test, and Contract Spec & Codegen. k6 and Trigger Staging Release were skipped by workflow design.
- CATA-012 now includes a PostgreSQL integration test using two independent CatalogImportService instances with separate process-local caches. Both read the persisted preview snapshot; racing execution requests must yield exactly one executor invocation and a COMPLETED state. The targeted test was added after run #2234 and requires exact-head CI.
- CATA-011 atomic edit work: CatalogTaxonomyService now has a single-transaction variant scalar + typed-attribute update with FOR UPDATE, optimistic updatedAt comparison, VARIANT-scope validation, combination-key update, and atomic replacement of typed values. Admin and merchant product-scoped PATCH handlers accept attributeValues and route to the shared atomic method; Admin Variant Edit and merchant Product Studio now submit scalar and typed values together. Added real-PostgreSQL coverage for successful atomic save, invalid attribute rollback and stale-version conflict, plus Admin/Web UI regression updates. Variant isActive is included in server update/create input handling.
- Latest source head at this checkpoint was `8400d8219501be682058fc2fb33fc422976c4256`; run #2250 (`47646542288`) was queued/running for that source head. A later documentation-only commit records this checkpoint. Exact-head result for the latest source changes must be checked before declaring validation complete.
- CATA-011 remains OPEN pending exact-head CI, permission/controller acceptance and review. CATA-012 remains OPEN pending exact-head CI and targeted integration results. PR #214 stays OPEN / DRAFT / UNMERGED. No staging deployment, database mutation, migration, seed, storage-object operation or production action occurred.
- Workflow efficiency: group related source/test/doc changes into one commit before allowing CI to run; avoid a new CI run for each individual file edit.


## 6 December 2026 — CATA-011/CATA-012 validation remediation checkpoint
- PR #214 branch head `aa1385f7fefe8ecbe7d868da417609dc0e417890` contains the corrected CATA-011 test assertion: the test now expects the actual validation message for a real PRODUCT-scope definition supplied where VARIANT scope is required. This verifies the rollback path reaches scope validation rather than failing on a missing definition.
- The migration 0074 PostgreSQL test now disables Testcontainers Ryuk for its own container startup because the suite explicitly stops the container in `afterAll`; this addresses the hosted-runner Reaper socket failure without leaving cleanup to the reaper. TypeScript required bracket notation for `TESTCONTAINERS_RYUK_DISABLED`; that correction is included in `aa1385f7`.
- CI #2253 (`47649464310`) failed: the CATA-011 assertion expected incorrect wording, and the migration 0074 suite could not connect to Testcontainers Reaper. Those test issues were corrected. The follow-up run #2254 (`47659325322`) surfaced TS4111 on environment-variable property access before the remaining test suites could run; it was superseded when the bracket-notation correction was committed. Exact-head validation remains pending on the latest branch head.
- The branch remains PR #214, OPEN / DRAFT / UNMERGED. CATA-011 and CATA-012 remain OPEN until exact-head CI passes and review confirms the atomic update, permission boundary, durable rehydration and one-winner execution behavior.
- The CATA-011 implementation now routes Admin and merchant scalar + typed attribute changes through one database transaction. The earlier register note about separate Admin scalar/attribute requests is superseded by this implementation; retain it only as historical audit context.
- No staging deployment, staging database mutation, migration, seed, storage-object operation or production action occurred. Do not mark the app deployed or the database updated based on these source changes.


## Latest continuation — 6 December 2026 (PR #214 exact-head validation complete)
- PR #214 `fix/catalog-variant-import-recovery-20261206` current source head: `374c45034d3c518492d2cbc236d871a58aeb0522`; base branch `develop` at `2f16bbaa12d9b57e17e990971d5315f44e674055`.
- Exact-head GitHub Actions run #2257 (`47660336602`) completed SUCCESS. All 10 mandatory application CI jobs passed: Lint & Typecheck, Mobile, Web & Admin App Tests, Unit Tests + Coverage Gates, Integration Tests, Migration Full Apply, Boundary Lint (E6), Contract Spec & Codegen, Build, and Container Build & Smoke Test. The container job verified deployment invariants, safe-default startup, health endpoints, P13 configuration, non-root execution and cleanup. k6 Smoke Test and Trigger Staging Release were skipped by workflow design.
- CATA-011 is implemented: merchant Product Studio and Admin variant edit now submit scalar and typed VARIANT-scope attribute values together through a single transaction with row locking, optimistic version check, scope validation, typed-value replacement, combination-key recomputation and rollback on invalid input. Exact-head PostgreSQL and UI regression suites passed.
- CATA-012 is implemented: import plans and resolver maps rehydrate from durable snapshots across independent service instances; persisted errors/publishability are restored; execution uses a conditional single-winner claim and isolated per-request plan state. The two-instance PostgreSQL recovery/concurrency integration suite passed.
- Migration 0074 test harness correction: set `TESTCONTAINERS_RYUK_DISABLED` before dynamically importing Testcontainers, so its configuration is read after the flag is set; use a checked-out PoolClient for BEGIN/migration/COMMIT/ROLLBACK. Both Unit/Coverage and Integration suites passed after this correction.
- Vercel preview distinction: the GitHub status contexts for `scs-platform-web` and `scs-platform-admin` failed with Vercel's build-rate-limit response. Vercel lookup found no preview deployment for exact SHA `374c4503`. This is an external preview quota issue, not a failing GitHub Actions application gate.
- PR #214 remains OPEN / DRAFT / UNMERGED. All source CI gates are green; next action is to make the PR reviewable and merge to develop using a squash merge if branch protection permits. Do not claim Vercel preview or staging is live.
- No staging deployment, staging database mutation, migration, seed, storage-object operation or production action occurred in run #2257. Re-check the guarded staging release independently after the merge; do not promote develop to main until staging evidence and develop-to-main CI are verified.


## 6 December 2026 — Staging shared Supabase credential compatibility

- Operator confirmed that the connected Supabase project wplsxxevoevzqbgtpctw is the exact database used by the existing GitHub staging secret STAGING_DATABASE_URL.
- Supabase connection inspection reported current_database() = postgres, current_user = postgres, PostgreSQL 17.6, region eu-west-1. Existing staging secrets shown by the operator are STAGING_DATABASE_URL, STAGING_PGSSLROOTCERT_PEM, and RENDER_API_KEY; preserve them.
- User prefers restoring the earlier single-URL staging workflow because this is a testing database. Do not require STAGING_READ_ONLY_AUDIT_DATABASE_URL, STAGING_RBAC_SEED_DATABASE_URL, or three separate purpose-specific roles for this explicitly confirmed staging target.
- Branch fix/staging-shared-database-credentials-20261206 adds an explicit staging-only shared credential mode. Migration and RBAC seed use STAGING_DATABASE_URL; the guard requires exact database postgres, exact role postgres, explicit shared-mode approval, verified CA/TLS, and elevated-migration approval. Shared mode is denied for catalog-seed CLI.
- Migration-ledger verification uses the same URL but starts BEGIN READ ONLY, verifies exact database/role and TLS, and does not permit writes. Test/development target restrictions and separate-principal staging mode remain unchanged.
- Release workflow validation now requires only the original three secrets plus existing RENDER_SERVICE_ID; no new database URL secrets or policy variables are required. The exact staging target approvals are explicit in the workflow.
- No staging migration, RBAC seed, Render deployment, health check, or production mutation has been run by this branch. Await PR CI, review, merge, then verify the actual staging release sequence before claiming staging is updated.
- The previous CI failure was configuration-validation-only: 10/10 application gates passed, while release validation failed because the newer workflow expected two additional database URL secrets and policy variables. This compatibility change addresses that mismatch without changing production.


## PR #215 CI remediation — 6 December 2026
- First PR CI run `47692535239`: Lint & Typecheck, Mobile, Boundary Lint (E6), Web/Admin tests and Migration Full Apply passed. Unit/Coverage and Integration failed on two test-harness compatibility issues; Build, Contract Spec/Codegen, Container Build/Smoke, k6 and staging release were skipped by dependency conditions.
- Integration failure: existing verifier test asserts the legacy error identifier `SCS_STAGING_READ_ONLY_AUDIT_APPROVAL`. The separate-principal path now retains that identifier; shared mode reports its own approval variable.
- Unit failure: Vitest cannot redefine ESM namespace properties `fs.existsSync`/`readFileSync`. The test now uses the runner CA bundle path and no fs spies.
- Fixes committed to PR #215. Re-run the exact PR-head CI and inspect both failing suites before merge. Do not merge until all mandatory gates pass.


## PR #215 security tightening — 6 December 2026
- PR CI run 47697269805 completed with all 10 mandatory application/build checks successful; k6 and staging release were skipped by PR workflow dependency conditions. No staging database operation or Render deployment occurred in that run.
- Shared staging compatibility is now pinned inside the API CLI guard and ledger verifier to database `postgres` and role `postgres`; workflow-provided target variables cannot redirect the shared-mode path to another database or role.
- RBAC seed in shared mode now requires a distinct explicit approval token `I_APPROVE_SHARED_STAGING_RBAC_SEED:postgres:postgres`, in addition to the general shared-target approval. Unit coverage verifies target override rejection and missing seed-approval rejection.
- The ledger verifier remains inside `BEGIN READ ONLY`, checks exact identity and TLS, and the shared exception only suppresses least-privilege role-flag/ownership checks for the pinned compatibility identity. This remains a staging-only elevated credential compromise, not a production pattern.
- These hardening commits changed the PR head after run 47697269805. A fresh CI run is required; do not merge or trigger staging release until it passes. Production remains untouched.


## 7 December 2026 — staging release TLS guard investigation and remediation

- PR #215 merged to `develop` at `33b813010db07ca915f845303ef9ce1b06c1f469`; its exact PR CI run #2268 (`47699392478`) passed all 10 mandatory jobs. The merge-triggered `develop` push run #2269 (`47702181442`) also passed all 10 application CI gates.
- The reusable staging release validated the exact `develop` SHA and confirmed the existing staging secrets were present. The database job failed immediately after connecting with: `Staging database CLI requires verified TLS on the connected PostgreSQL session.`
- The failure occurs in `assertConnectedDatabaseCliTarget` immediately after `pool.connect()`, before the advisory migration lock, `CREATE TABLE`, migration SQL, RBAC seed, or migration-ledger write. The migration/seed/ledger sequence did not run; Render deploy and health verification were skipped.
- A read-only Supabase connector query against project `wplsxxevoevzqbgtpctw` returned database `postgres`, session/effective role `postgres`, `pg_stat_ssl.ssl=true`, and `public._migration_log` exists. This connector session is not the GitHub Actions connection and does not by itself prove the Actions connection's transport.
- Working hypothesis under investigation: node-postgres connection-string SSL parameters may override the explicit CA-verified `ssl` object supplied by `databaseCliPoolOptions`. Remediation branch `fix/staging-tls-connection-string-guard-20261207` strips URL-level SSL overrides only for staging and continues to pass the configured CA with `rejectUnauthorized: true`; tests assert the CA-verified object cannot be disabled by `sslmode=disable` or redirected to URL-provided certificate files. This is not yet validated against the real staging endpoint.
- The failed run also exposed a stale-release query bug: GitHub CLI `gh run list --json` exposes the workflow run number as `number`, not `runNumber`. The current release job treated the unsupported field as an informational query failure and continued under the documented allow-complete policy. The remediation updates the query and comparison field to `number`.
- Next: run exact-head CI for the remediation PR; after it passes, merge to `develop` to trigger the guarded release once. Confirm migration, RBAC seed, read-only ledger verification, Render deployment of the same SHA, and `/v1/readyz`. If TLS still reports false, inspect only non-secret connection metadata (host/port/SSL mode) and validate the client-to-endpoint TLS behavior; do not disable TLS or bypass the identity guard.
- No migration, seed, or ledger write occurred in run #2269. The only database access in this investigation was a read-only identity/ledger-existence query. No Render deployment or production action occurred.


## 7 December 2026 — PR #216 first CI findings and stale-run CLI compatibility fix

- PR #216 head `570f47d506c691bcc4b99ffcb944554dd0141f63` run #2270 (`47709748644`) passed Mobile, Lint & Typecheck, Integration, Boundary Lint, and Migration Full Apply. Unit/Coverage failed five stale-release structural/helper assertions (5,340 passed, 5 failed); Build, Contract Codegen, Container Smoke, k6 and staging release were skipped due to the unit gate.
- Root cause: GitHub CLI `gh run list --json` exposes the workflow-local run number as `number`, not `runNumber`. The release step used an unsupported JSON field, which its allow-complete query-failure policy masked as an informational warning. The first PR #216 commit corrected the production query but left stale tests/validator and helper fixtures assuming the old field.
- Follow-up commit `3e5085149d32833f5b3859fdc46718961fa26b84` updates the workflow to query `databaseId,number` and order the automated path by `number`; the mirrored Node helper maps GitHub's `number` into its internal `runNumber` property, preserving the pure comparison API and test fixtures. Structural validator, executable tests and negative controls are updated accordingly.
- The TLS fix remains staging-only: strip URL-level SSL overrides before passing the connection string to node-postgres while retaining the configured CA and `rejectUnauthorized: true`. Never disable TLS or bypass the connected-session identity check.
- Next: require fresh exact-head CI to pass all mandatory gates. Only then merge PR #216 to `develop` and allow one guarded staging release. Confirm all five migrations 0078–0082, RBAC seed, read-only ledger verification, Render deploy exact SHA, and `/v1/readyz`. No migration/seed/deploy was performed by the PR #216 CI run. Keep production untouched and preserve PR #138 history.


## 7 December 2026 — PR #216 exact-head CI follow-up: one stale assertion

- Exact PR merge-ref CI run #2272 (`47711322607`) used PR head `22d44a8f96bde1ebb3336827cb3be169612da3e2` merged with develop SHA `33b813010db07ca915f845303ef9ce1b06c1f469`. Lint & Typecheck, Mobile, Integration Tests, Boundary Lint (E6), Migration Full Apply and Web & Admin App Tests all passed.
- Unit Tests + Coverage Gates completed with 5,348 passed, 116 skipped and one failed test across 352 files. The sole remaining failure is a stale source assertion in `stale-release-helper.spec.ts`: it expects the helper CLI query to request `databaseId,runNumber`, while GitHub CLI actually exposes `databaseId,number`. The helper implementation already queries `databaseId,number` and maps `number` to internal `runNumber`; the correction is test-only and does not change runtime behavior.
- Build, Contract Spec & Codegen, Container Build & Smoke Test, k6 Smoke Test and Trigger Staging Release were skipped because the Unit/Coverage dependency failed. No database migration, RBAC seed, Render deployment or production operation occurred.
- Correct the single assertion to `--json databaseId,number`, rerun exact-head CI, and merge PR #216 only after every mandatory gate passes. Then allow the guarded staging release to run and verify migration/seed/ledger, Render exact-SHA deployment and `/v1/readyz`; do not weaken TLS or bypass identity checks.


## 7 December 2026 — develop promoted to main; staging and production frontend deployments verified

- PR #222 was merged to `develop` at `12a70202ed2daac4010e708a813efeadeacccd54`, correcting the staging runtime-role provisioning script. Exact-head develop CI run #2297 (`47857732156`) passed all mandatory validation gates; k6 was skipped as designed.
- The guarded staging release from that exact develop SHA completed successfully. Database job confirmed all 82 migration files were already applied, RBAC seed completed while preserving the existing 88 permissions and 8 roles, and migration-ledger verification confirmed 82 files / 82 ledger entries. The Render deployment provisioned the least-privilege runtime identity, deployed the exact SHA `12a70202ed2daac4010e708a813efeadeacccd54`, passed the deployed-SHA check and readiness verification, then retired previous staging runtime logins. Render service `scs-api-staging` is LIVE on that SHA. Production database and Render production services were not targeted.
- PR #223 promoted `develop` to `main` using a merge commit (no force-push): merge SHA `fb75cbe3cc5ad53881aa2a43a351c63f92e99b3a`; PR is CLOSED / MERGED. The merge preserves both branch histories; `main` now contains the complete develop snapshot plus the merge commit and is two commits ahead of develop solely because of the merge commit's two-parent history.
- Vercel production deployments for the exact main merge SHA both reached READY and have production aliases attached: Admin deployment `dpl_72Gi8jzk7mdxsKgZeGxWFVSdUqND`; Web deployment `dpl_8B4ekAeZcVU4rSFWXJwoV2gQjrtP`. Build logs show successful Next.js builds and static page generation. Web build emitted existing non-blocking React hook dependency warnings in merchant pages; track these in the UI/API remediation audit rather than blocking release.
- GitHub Actions push run #2298 for the main merge SHA ended as `startup_failure` at workflow startup and produced no jobs; this is not a source/test failure and there are no failed jobs to rerun through the available GitHub Actions connector. Exact source SHA was already covered by successful develop CI #2297 before the merge, and both production frontend Vercel builds passed. Recheck a future main CI run when another legitimate source/documentation batch is pushed; do not create an empty commit solely to force a rerun.
- Combined GitHub commit statuses for the main merge SHA show both Vercel Admin and Web success. Develop remains at `12a70202ed2daac4010e708a813efeadeacccd54`; main at `fb75cbe3cc5ad53881aa2a43a351c63f92e99b3a`. No changes were made to production DB or production API services. Staging database changes were limited to the intended guarded staging migration/seed/role lifecycle sequence above.
- Next: resume the completeness UI/API workflow audit (merchant registration and verification first, then feature-by-feature Web/Admin/API review) using `docs/audits/UI-API-WORKFLOW-REMEDIATION-REGISTER.html`; keep the register and project memory current. Batch related source fixes/tests/docs into fewer commits and avoid unnecessary CI runs. Keep production DB/API untouched unless separately authorized.


## 7 December 2026 — REG-025 onboarding checkpoint recovery hardening (CI pending)

- Source review of the merged merchant registration/verification workflow found a remaining REG-010 recovery defect: Web `/merchant/register` and `/merchant/onboard` swallowed durable checkpoint GET failures and continued with fresh component state. Registration also swallowed `switchOrg` failure when restoring an existing organization checkpoint. Since operation keys/resource IDs are persisted in the checkpoint, a failed read after refresh can regenerate keys and create duplicate organizations/stores/warehouses; a failed tenant switch can cause subsequent store creation to run under a stale active-org token.
- Added REG-025 to `docs/audits/UI-API-WORKFLOW-REMEDIATION-REGISTER.html`. Branch `fix/merchant-onboarding-checkpoint-fail-closed-20261207` now fails closed in both wizards until checkpoint recovery succeeds, surfaces a retry action, treats tenant-switch failure as recovery failure, and binds an empty first-time ONBOARD checkpoint to the active organization before allowing store creation.
- Added Web regression tests for checkpoint read failure, mutation-button blocking, retry success and first-time ONBOARD checkpoint binding. Exact-head CI has not yet been run; REG-025 remains OPEN until all mandatory gates pass. Group all related fixes/tests/docs in the single PR; do not create extra CI runs.
- Merchant registration/verification source remediation from PR #201 remains merged and exact-head CI-validated (all 10 mandatory jobs in run #2108 for source head `b4c6892057b3a47d7347098cd5d6a32a94c4210d`; later PR #201 source validation and documentation reconciliation are captured in the audit register). Remaining merchant gates: REG-009 requires an approved jurisdiction × legal-form × business-activity document matrix; REG-011/REG-022 require isolated ClamAV clean/EICAR/unavailable/timeout acceptance, parser edge review and AWS S3/MinIO/Backblaze B2 compatibility tests. Cleanup worker remains disabled until retention approval. Do not invent document requirements or run malware/storage tests against shared/live systems.
- No database, object storage, scanner, staging or production resource was accessed or changed in this source-only review. Production DB/API remains out of scope.

- Follow-up Admin/API source cross-check for merchant verification confirms the queue, request detail and evidence metadata use `admin:merchants:read`; review decisions and reviewer document downloads use `merchant:verification:review`; merchant document download remains separately gated by `merchant:stores:read` and membership. No further permission mismatch was found. PR #201 exact-head CI run #2170 (`47333613880`) passed all 10 mandatory jobs; k6 and staging release were skipped. This is source/CI evidence, not a live role-login or production configuration test.


## 8 December 2026 — CATA-013 Admin product-media parity remediation (CI pending)

- Source audit found the Admin ProductForm's media list was incomplete: it silently swallowed media-read errors, rendered raw object keys, and its Remove button only changed local React state. There were no persisted add, reorder or alt-text controls.
- Branch `fix/catalog-admin-media-parity-20261208` adds Admin API media list/presign/attach/alt-text/remove/reorder routes guarded by `catalog:products:write`. Admin file uploads are actor+product scoped, MIME/size bound, verified by stored metadata and file signature, promoted to canonical object keys, and attached to `product_media`; temporary objects survive DB attachment failures for retry. External HTTP(S) image URLs remain supported. Complete ID permutations are required for reorder; product media is capped at 20. Admin media mutations are actor-attributed in the audit log.
- Admin ProductForm now renders signed display URLs, reports media-load failures, uploads files securely, supports attach retry, external URL addition, alt-text persistence, remove and reorder. Web Product Studio upload rows use stable IDs; capacity avoids double-counting; retry reuses an uploaded temp key; failed alt-text saves roll back to the last persisted value.
- Added API service tests for list, missing product, presign, upload verification/promotion, external URL validation and reorder. Added a Web alt-text failure regression. Exact-head CI is pending; CATA-013 remains OPEN until all mandatory CI jobs and preview builds pass.
- No migration, database mutation, staging/production API operation or real object-storage upload was performed. Storage deletion after media-row removal is deliberately deferred because media keys may be shared.
- Branch state before this batch: main at `816d04ecc6db6cb53cbc472388a687ffee5b986d`, develop at `d118db46ec784d19a5d814962bdeaf8ed7fc7f2b`. Branches are diverged due to the squash promotion of PR #226 and independent append-only audit/memory updates; no force-push or history rewrite is allowed. Reconcile through reviewed PRs or a main-based promotion branch.

## 8 December 2026 — CATA-013 release verification and CATA-014 Admin edit hydration

- CATA-013 PR #228 merged to `develop` as `0fb87d507ef489e2151e3784289c892203cf21d6`. Exact-head run #2308 (`47931269197`) on source head `3651fd48297c4267ef99998c8f953774db716287` passed all 10 mandatory jobs.
- PR #230 promoted CATA-013 to `main` as `17f7ad529fa2e5d0562ef4dfcf974e0d0b26bcd7`. Main push run #47970794660 passed all 10 mandatory jobs: mobile, lint/typecheck/format, Web/Admin tests, API unit/coverage, migration full apply, integration, boundary lint, container smoke, contract/codegen and build.
- Vercel production Web deployment `dpl_3fQFs358PyiGpNegA6NmdMQUe1ee` and Admin deployment `dpl_GkfvTXJDdhqCxAKtpd3toufzty9b` are both READY on exact main SHA `17f7ad5`; production aliases `scs-platform-web.vercel.app` and `scs-platform-admin.vercel.app` both returned HTTP 200 at their home routes. Admin homepage serves the auth guard; this is not authenticated workflow acceptance.
- Render staging service `scs-api-staging` is LIVE on exact develop merge SHA `0fb87d507ef489e2151e3784289c892203cf21d6`; new-instance `/v1/readyz` returned HTTP 200. Auto-deploy remains disabled as configured. No production database/API or production migration was touched; no real media object was uploaded or deleted.
- CATA-013 is closed for source, mandatory CI and deployment verification. Authenticated media workflow acceptance and live-object-storage behavior remain separate functional test items.
- CATA-014 source audit found Admin ProductForm silently treats failed variant, typed-attribute and product-type-schema reads as empty/unavailable, while the Save action remains enabled. A failed variants read also makes the UI believe no variants exist, enabling a product-type change that the API later rejects when variants/offers exist. New branch: `fix/admin-product-editor-hydration-fail-closed-20261208`.
- CATA-014 remediation now loads product, reference data, variants, media and typed attributes as a required snapshot; only a legacy product-type schema 404 is tolerated. Other failures block editor hydration and Save, expose retry, and conflict reload rehydrates the full snapshot. Focused helper tests cover required dependency failures and the 404 exception. Exact-head CI and authenticated Admin acceptance are pending.
- Continue batching source, tests, audit register and project-memory updates. No database, storage, staging or production resource was changed during the CATA-014 source work.

- CATA-014 CI run #2311 (`48022274990`) initially failed only in Admin test type assertions: TypeScript required index-signature access for the product record and the generic test fixture's inferred array elements were too narrow. The implementation lint passed and Flutter analysis passed; Flutter tests were still running when the failure was inspected. Corrected the assertions to use `toMatchObject` / whole-array equality. Also tightened the product-type-change schema loader so edit Save remains disabled while the new schema is loading; a 404 remains the explicit legacy exception. A fresh exact-head CI run is required; do not treat run #2311 as green.


## 8 December 2026 — CATA-014 exact-head CI checkpoint

- PR #231 (`fix/admin-product-editor-hydration-fail-closed-20261208`) code head `3997a86673754fc216edd7a78b7a74bfc283eb30` passed exact-head GitHub Actions run #2313 (`48022596570`). All 10 mandatory jobs succeeded: Mobile, Lint & Typecheck, Boundary Lint (E6), Unit Tests + Coverage Gates, Integration Tests, Web & Admin App Tests, Migration Full Apply, Contract Spec & Codegen, Container Build & Smoke Test, and Build. k6 and Trigger Staging Release were skipped by workflow design.
- Vercel Web and Admin previews both report READY for this PR. This is deployment/build evidence, not authenticated feature acceptance.
- Source review confirms failed edit-snapshot dependencies reject the load, Save is disabled while hydration is incomplete, retry is available, and optimistic-lock conflict reload rehydrates the full snapshot. Only the legacy product-type-schema 404 is accepted as an empty schema; 403/5xx propagate.
- CATA-014 remains OPEN pending authenticated Admin acceptance of product edit hydration and variant/media/typed-attribute visibility. Do not merge until this acceptance is recorded. No database, object storage, staging or production resource was changed by this PR or CI run.


## 8 December 2026 — merchant organization and store profile form completeness (CI pending)

- Started branch `fix/merchant-org-store-profile-completeness-20261208` from the current `develop` head. Source review found the merchant organization form exposed only trading name, legal name and tax ID as editable fields; organization country was read-only. Store currency pickers were short hard-coded subsets, and the full store profile omitted country, region/state, district, building/unit, address line 2 and store contact details.
- Both merchant store-edit surfaces now use the shared ISO reference data in `apps/web/src/lib/reference-data.ts`: all 249 ISO 3166-1 alpha-2 countries and all 155 current ISO 4217 national/territorial currencies. Currency selectors display the code and currency name.
- Organization country can now be edited while verification is pending. For VERIFIED organizations, country changes join the existing admin-approved legal-detail update-request workflow; the request DTO/service and admin approval handler now validate and apply the country code. Business type is editable only through the supported organization profile workflow: pending organizations may update it directly, while VERIFIED organizations submit it for admin approval. Only WHOLESALER, RETAILER and LOGISTICS are allowed; PLATFORM cannot be selected or assigned through this merchant form.
- Store profile now includes country, state/province/region, district/area, building/unit, address line 2, contact phone, contact email and website. It also exposes store slug, operational status and verification status as read-only identity/workflow information. Address fields are stored in the existing `stores.address` JSONB object (no schema migration); existing address keys are preserved on save. Store country defaults from the owning organization when no store-specific country is set.
- Added API service tests for valid/invalid organization country and business-type changes, plus a Web regression test for selecting and saving both fields. Exact-head CI, preview build and authenticated functional acceptance are pending. No database, staging, production, migration, seed or deployment operation has been performed by this branch.
- Store currency remains a store default/display setting; this work does not mutate price lists or existing price-tier amounts. See the existing multi-currency contract notes above before any future currency lifecycle change.


## 8 December 2026 — Merchant registration document retry identity audit

- Source audit found the registration wizard reconciled previously registered documents by (storeId, docType, fileName, fileSize) before asking the upload API for its idempotency intent. This could silently skip a replacement document with the same name, category and size but different bytes.
- Remediation on fix/merchant-document-content-idempotency-20261208: removed metadata-only document skipping. Each selected file now derives the deterministic SHA-256-based UUID from organization/store scope, category, file metadata and file bytes, then uses the API upload-intent replay result (alreadyFinalized) to avoid duplicate finalization. Different content receives a different key even when filename, MIME type and size are identical.
- Extended document-upload-mime.test.ts to cover different content with identical filename/MIME/byte length. Existing API idempotency and upload-intent lifecycle behavior is reused; no schema change is required.
- Exact-head CI and authenticated merchant upload acceptance are pending. Keep this remediation OPEN until mandatory CI passes and the same-metadata/different-content scenario is exercised in the staging merchant workflow.
- No database query, migration, seed, staging API call, object-storage upload/deletion or production operation was performed during this source-only remediation.


## 8 December 2026 — Returning merchant onboarding document retry identity

- Follow-up review found the initial registration wizard had switched to content-derived document upload identity, but returning merchant `/merchant/onboard` still skipped a selected file when store, category, filename and byte size matched. This could silently omit a replacement certificate with different bytes.
- Removed that metadata-only skip from returning onboarding. Both Web entry points now compute the deterministic content-and-scope UUID from organization/store scope, category, file metadata and file bytes, then rely on the API upload-intent `alreadyFinalized` response for safe replay. Removed the unused `fetchOrgDocuments` import.
- The shared `document-upload-mime.test.ts` covers identical filename/MIME/byte length with different content producing different keys. Exact-head PR CI passed for PRs #242 and #243; the `develop` push CI (run 48168966796) also passed all mandatory jobs. The existing `scs-api-staging` service deployed commit `679ee2cb13e1b5a0eeba380a77cc50c13455cadc` successfully (Render deploy `dep-dcc831uc6qcc73cl2et0`); the staging release workflow's health-check verification passed.
- Authenticated merchant staging acceptance of same-metadata/different-content replacement and identical-content retry remains pending. Keep the functional acceptance portion OPEN until exercised in the merchant UI. No production API/DB operation or object-storage upload/deletion was performed as part of this verification.


## 9 December 2026 — Merchant organization/store profile clearing and release

- PROFILE-001: Fixed optional organization legal name and tax ID clearing. The Web editor now sends explicit empty strings rather than `undefined`, so the API receives a deliberate clear operation.
- PROFILE-002: Fixed embedded store editor clearing for city, street and postal code by removing blank address keys from the payload, matching the dedicated Store Profile editor.
- PROFILE-003: Merchant update history and Admin review summaries now include country and business type for verified-organization update requests. Admin API response typing now includes both optional payload fields.
- Added Web and Admin regression tests. PR #247 merged to `develop` as `84f7cc1667551ec7aebb7fe4bf6d3c1a7e72caf6`. Exact-head PR CI run #2358 (`48303831571`) passed all mandatory checks; k6 was skipped. Develop push run #2359 (`48337949504`) passed all mandatory checks and the staging release workflow, including migration/seed, Render deploy and health-check verification.
- Existing Render staging service `scs-api-staging` is LIVE on the develop commit above; deployment `dep-dccokttg1s2s73f9pvmg`. The service remains on `develop` with auto-deploy disabled.
- PR #248 promoted develop to main and merged as `fcb680720e1529eacebbe2d7e1f5b80b320be1ca`. Main push CI run #2360 (`48396471340`) was in progress when this checkpoint was prepared; verify its final result before declaring main CI complete.
- Authenticated staging acceptance remains OPEN: test clearing legal name/tax ID and embedded store city/street/postal code; submit a verified-organization country/business-type update and confirm both merchant history and Admin review detail show the proposed values. No production API/DB operation was performed.

## 10 December 2026 — merchant workflow audit reconciliation and main release verification

- Reconciled the living HTML register against current main source. Older REG-010/REG-011 table descriptions were stale and have been updated: server-backed metadata-only onboarding checkpoints, idempotent organization/store/warehouse operations, content-derived per-file upload identity, fail-closed checkpoint recovery and tenant switching are implemented. The user must re-enter form fields and reselect any browser files that are not finalized after refresh; file bytes and sensitive form values are intentionally not stored.
- REG-011/REG-022 source pipeline is implemented: 10 MiB per-document limit; PDF/JPEG/PNG/DOC/DOCX allowlist; byte signature/structure validation; bounded DOCX ZIP entry/expanded-size/compression-ratio checks; fail-closed ClamAV INSTREAM; quarantine-only browser PUT; server-generated final key; final-object reread/SHA-256 verification; scanner engine/version/timestamp recorded; retryable cleanup intent state. Source implementation does not close deployment acceptance.
- REG-009 remains a product/compliance policy hold: no approved country × legal-form × business-activity document matrix is present. Keep document categories optional and require manual review; do not invent requirements or auto-approve based on document presence.
- REG-010/025 recovery code and tests are covered by PR #201 exact-head run #2170 (47333613880); all 10 mandatory jobs passed. Current main push CI run #2364 (48428009542) on f725eb40ef1d715c14035d786d52387c438e2cce also passed all mandatory jobs. k6 and staging-trigger jobs were skipped by workflow design.
- Render key-name-only inspection of scs-api-staging did not list service-level CLAMAV_HOST, CLAMAV_PORT, CLAMAV_VERSION or cleanup-worker keys. Linked environment-group variables are excluded from that listing and linked-group membership was not verified; treat scanner configuration as unconfirmed until checked in the Render Dashboard. Do not guess scanner host/version or enable cleanup without approved retention. The cleanup worker remains disabled by default in source.
- Profile fixes PR #247 merged to develop as 84f7cc1667551ec7aebb7fe4bf6d3c1a7e72caf6; exact-head CI #2358 (48303831571) and develop release run #2359 (48337949504) passed. Existing Render staging service is LIVE on that commit and health-check verification passed. Authenticated profile acceptance remains open.
- PR #248 promoted the application profile fixes to main as fcb680720e1529eacebbe2d7e1f5b80b320be1ca; main CI #2360 (48396471340) subsequently completed successfully. PR #249 merged the audit/profile documentation checkpoint to develop as c61ca96aa865bd26073e4d539098eddfffe5ad83. PR #250 promoted develop to main as merge commit f725eb40ef1d715c14035d786d52387c438e2cce; main CI #2364 (48428009542) passed. Main and develop trees match; main's two-commit ahead count reflects merge history, not file differences.
- No production deployment, production database/API operation, scanner deployment, object-storage upload/deletion or cleanup-worker enablement was performed. Remaining authenticated staging acceptance includes profile clearing/update-summary flows, checkpoint recovery/file retry, same-metadata/different-content replacement, identical-content retry, scanner clean/EICAR/unavailable/timeout and S3-compatible provider copy/checksum/delete behavior.


## 10 December 2026 — staging release architecture reconciliation and main CI completion
- Re-read the current `.github/workflows/release.yml` and corrected the architecture guide: the 4 December three-distinct-database-credential requirement is historical, not the current staging configuration. The owner confirmed the connected Supabase staging project and its database/role identity `postgres` / `postgres`; the workflow uses an explicit staging-only shared-credential compatibility mode with exact target/approval checks, a restricted RBAC seed path, and read-only migration-ledger verification. Required secret values remain private.
- Develop CI run #2367 passed all 10 mandatory jobs and all staging release stages. Render `scs-api-staging` is LIVE on develop SHA `86aad17927a4fa544568387497459f566d5cf676`, deploy `dep-dcd5d8tbedkc73e3q7k0`; auto-deploy remains disabled.
- PR #255 promoted develop to main as merge commit `3c0046746ba498beada3dd4f309e6231cca7d07e`. Main push CI run #2375 passed all 10 mandatory jobs; Vercel Web/Admin checks succeeded. Staging release was skipped on main by design. No production DB migration or production API operation was performed.
- PR #204's 4 December documentation branch is stale and diverged (158 commits behind develop) and its three-principal setup narrative is superseded by the confirmed shared Supabase staging mode. A fresh main-based documentation reconciliation is being prepared; close PR #204 only after the replacement documentation is merged.
- Authenticated merchant/Admin acceptance remains open. Do not equate source CI or release health checks with role-authenticated workflow acceptance. Keep scanner deployment configuration unconfirmed until linked Render environment-group settings are inspected, and keep cleanup disabled pending approved retention.


## 11 December 2026 — Admin UI discovery and remediation checkpoint
- User signed into the Admin URL `https://scs-platform-admin.vercel.app`. Deployment lookup confirmed this domain currently serves the production Admin deployment on main SHA `a619c70d079a47759467eb87ddb5a7ca786dcda3`, not the protected staging preview. Browser inspection was strictly read-only; no production mutation or write workflow was executed.
- Completed a visual pass across the main Admin navigation areas: Dashboard; Users/Roles; Merchants/Organizations/Verification; Orders/Ship Operations/Carrier & Recovery/Returns; Categories/Brands/Attributes/Attribute Groups/Product Types/Products/Offers/Requests/Data Quality/Catalog Import; Payments/Settlements/Commission/Settlement Adjustments/Reconciliation; Offer KPIs/Offer Trend/KPIs/Analytics/Audit Log/Disputes/Account Security/Business Calendar.
- Confirmed issues and remediation plan are recorded in `docs/production/ADMIN-UI-AUDIT-2026-12-11.md`: missing Data Quality API route (HTTP 500), category parent import ordering causing unresolved `pending:cat:` UUIDs and dependent skips, Returns page contrast mismatch, Audit Log column overflow, dense management table/action wrapping, unstyled user-detail buttons, and import validation-count versus execution-issue-count labeling.
- Main is ahead of develop at this checkpoint: main `a619c70d079a47759467eb87ddb5a7ca786dcda3`; develop `86aad17927a4fa544568387497459f566d5cf676`. The remediation branch is based on main and is intended to merge into develop first, preserving the newer production baseline before the normal develop-to-main promotion.
- No production data repair, import retry, approval, reconciliation run, or account/security change was performed. Re-test the category import only with a disposable staging workbook after deployment. Authenticated write acceptance remains staging-only and pending.


## 11 December 2026 — Admin UI remediation staging release completed

- PR #258's Admin UI remediation (ADM-001 through ADM-007) is now deployed to staging. The Data Quality query stabilization from PR #260 was synchronized from main to develop by PR #261 (merge commit `8b86d2cdb30f4b6e65eadbb8151f34cdec5119d9`).
- Develop CI run #2389 (`48837388575`) completed with overall conclusion SUCCESS. All 10 mandatory jobs passed: Lint & Typecheck, Mobile, Migration Full Apply, Web & Admin App Tests, Unit Tests + Coverage Gates, Integration Tests, Boundary Lint, Contract Spec & Codegen, Build, and Container Build & Smoke Test. k6 Smoke Test was skipped by workflow design.
- The staging release workflow completed all stages successfully: release-target/configuration validation; staging database migration and seed; Render deployment; deployed-commit SHA verification; readiness endpoint verification; retirement of previous staging runtime logins; and release-summary publication. Do not describe the CI run as incomplete.
- Render staging API service `scs-api-staging` (`srv-daklr78ae00c73bstr50`) is LIVE on exact develop SHA `8b86d2cdb30f4b6e65eadbb8151f34cdec5119d9`, deployment `dep-dce441rl550s73ef2e60`, URL https://scs-api-staging.onrender.com. Auto-deploy remains disabled; release workflow controls deployment.
- Vercel staging preview deployments for the develop branch are READY for both Web and Admin on develop HEAD `6a2d9c843499cf680e798dcb922e354d6fe75324` (the subsequent project-memory-only commit [skip ci], whose application tree includes the deployed fixes): Web deployment `dpl_A7WAeDHw2FAQZBpSWuAW2qZbNgGL`, URL https://scs-platform-hxavpapov-taif3.vercel.app; Admin deployment `dpl_7aYTs4jU2UKFevc5VcGdRGq7sAtB`, URL https://scs-platform-admin-6nqd1nlu1-taif3.vercel.app. The exact-merge-SHA Vercel preview attempts were canceled; use the READY deployments above, not canceled URLs.
- The main production-target Vercel deployments remain separate and were not redeployed as part of this staging release. No production API/DB changes were made.
- Remaining acceptance is authenticated and staging-only: sign in to the staging Admin app and verify Data Quality metrics; Returns contrast; Audit Log horizontal overflow; dense table layout; user-detail action buttons; Catalog Import execution-issue labels; and nested parent/child category import using a disposable workbook. The read-only production audit and CI/release success do not constitute authenticated acceptance. Do not retry or repair the historical production import.
- RLS review has NOT been started and remains explicitly deferred for future work. Keep all previously recorded policy holds, scanner/provider acceptance items, cleanup-worker restrictions, and production safety boundaries unchanged.
- User requested project memory be updated as work proceeds, routine steps completed without repeated approval requests, minimal unnecessary CI runs, and normal develop-to-main promotion after verification. Keep claims tied to exact commit/run/deployment IDs.


## 12 December 2026 — Admin staging target correction and acceptance continuation
- Corrected the Admin acceptance target: `https://scs-platform-admin.vercel.app` resolves to the production Admin deployment on `main`, not staging. The 11 December browser pass at that hostname was read-only; no production records were created, edited, imported, approved, suspended, reconciled, or deleted. Do not treat its HTTP 500/visual observations as staging acceptance results.
- Current staging Admin deployment is READY: `dpl_J5hCMbUTw3y2oGjE6UTpbdztYwtr`, URL `https://scs-platform-admin-34r5m4h47-taif3.vercel.app`, branch `develop`, commit `9baf54e1f4195ed9e04ae4cda9c9299bfaeb80bc`. The previous READY preview `dpl_7aYTs4jU2UKFevc5VcGdRGq7sAtB` is older (commit `6a2d9c843499cf680e798dcb922e354d6fe75324`). Use the latest deployment for staging Admin acceptance.
- Render staging API `scs-api-staging` remains LIVE on `8b86d2cdb30f4b6e65eadbb8151f34cdec5119d9`. A read-only unauthenticated request to `GET /v1/admin/data-quality` returned 401 Unauthorized (route exists and auth guard is active); a direct read-only SQL execution of the Data Quality aggregate against the connected staging Supabase project succeeded (713 products, 713 missing media rows, zero missing descriptions/categories/brands, zero orphaned variants, zero incomplete active offers). The HTTP 500 shown during the previous browser pass has NOT been reproduced on the correct current staging Admin deployment and must be retested there after staging authentication.
- Existing PR #258 code includes parent-first category ordering, the Audit Log horizontal-scroll/minimum-width fix, Returns dark-surface styling, dense table minimum widths, user-detail action styling, and clearer “Execution Issues” labeling. Re-test those fixes on the current staging deployment; do not assume production screenshots reflect this code.
- Render staging logs show repeated successful `POST /v1/auth/refresh` requests originating from `https://scs-platform-admin.vercel.app` (HTTP 201). This indicates the production Admin hostname is currently reaching the staging API origin; treat as a production/staging environment-routing risk for separate investigation. Do not change production Vercel settings or deploy production as part of this staging task.
- The shared browser's previously used Chrome profile is locked by another Chrome process. A separate clean profile was opened on the current staging Admin URL and is waiting at Chrome's first-run Terms dialog; do not unlock/overwrite the existing profile. User must accept Chrome's terms and sign in to the staging Admin preview before authenticated acceptance can continue.
- No production mutation, staging catalog import execution, historical import retry, or database write was performed. Nested parent/child import acceptance remains pending and must use a disposable staging workbook only. RLS review remains explicitly deferred. Preserve all prior policy holds, scanner/provider acceptance items, cleanup-worker restrictions, and production safety boundaries.


## 12 December 2026 — User-confirmed deployment environment mapping (authoritative correction)
- User explicitly clarified that the existing `main` branch Vercel deployments are the deployments to use for current testing and are connected to the staging environment, not to production. Treat these deployed main-branch apps as the current staging test surface despite the branch name. Do not infer production from `main` or from a Vercel production alias.
- Canonical current testing URLs: Admin `https://scs-platform-admin.vercel.app`; Web `https://scs-platform-web.vercel.app`; API `https://scs-api-staging.onrender.com`; database is the connected Supabase project `SCS-PlatForm` (`wplsxxevoevzqbgtpctw`). User explicitly instructed: do not create a production environment, production deployment, or production database. No SCS production environment has been established; do not create one.
- Render service `scs-api-staging` (`srv-daklr78ae00c73bstr50`) has the `API_CORS_ORIGINS` variable configured. Previously recorded working value: `https://scs-platform-web.vercel.app,https://scs-platform-admin.vercel.app`. Current environment-variable listing confirms the key exists (Render listing exposes key names only, not values). Render CORS should reject browser requests from other origins; do not classify blocked cross-origin requests as evidence that the main apps are production or that the staging API is misrouted.
- Supersedes the immediately preceding 12 December note that incorrectly classified the main-branch Admin domain as production and inferred a production-to-staging API routing risk from its refresh requests. The main Admin hostname is intentionally part of the staging setup according to the user's explicit clarification. Do not make production-routing changes based on that earlier inference.
- Use the user's existing main deployment and staging-backed services for ongoing acceptance. Continue to avoid production creation/deployment and preserve the explicit deferral of RLS review. Keep staging tests read-only unless an explicitly scoped disposable test requires writes; any catalog import acceptance must use a disposable staging workbook, never the historical production import.


## 13 December 2026 — Data Quality fix released and promotion to main
- PR #271 (`fix/data-quality-metrics-sql`) was merged to `develop` at merge SHA `b4362a03f45bee845faa95f1bee0c9bda4bf1982`. Feature-branch CI run #49028935808 passed all mandatory jobs. The Admin Data Quality SQL was corrected to use valid lateral-query syntax and the `price_tiers.variant_id` relationship; a read-only staging query returned `incomplete_offers = 0`.
- Develop push CI run #49032387236 completed successfully at `b4362a03f45bee845faa95f1bee0c9bda4bf1982`. Required lint/typecheck, mobile, integration, boundary lint, migration full apply, web/admin tests, unit/coverage, contract/codegen, container smoke, build, and staging release jobs passed. The k6 smoke job was skipped by workflow design.
- Render staging service `scs-api-staging` (`srv-daklr78ae00c73bstr50`) deployed commit `b4362a03f45bee845faa95f1bee0c9bda4bf1982` as deployment `dep-dcesk9ff3r2c73et7h20`, status `live`. The automated release workflow passed readiness verification at `/v1/readyz` and deployed-SHA verification. A direct public web fetch of readiness was not available; rely on the successful release workflow check.
- PR #270 (`develop` → `main`) was merged successfully at `2026-12-12T22:34:30Z`, merge commit `fbdc12c404cd0dd131726748a99663babb158b94`. This is promotion of the existing staging-backed application only; it does not create or target a production environment/database.
- Main push CI run #49035091567 for `fbdc12c404cd0dd131726748a99663babb158b94` was still in progress at the time of this note (mobile and lint/typecheck jobs running); verify its final result before declaring main CI complete.
- Vercel detected the main commit for both apps. Admin deployment `dpl_7JSJeVQ4biDvg8BXvSSFYtF4XESp` was marked `CANCELED` with Vercel's `skipping-unaffected-projects` documentation link, so this is an intentional unaffected-project skip, not a build failure. Web deployment `dpl_AtPReMAN8uScGJje9AYbL7MZ83F1` was still `BUILDING` at the time of this note; confirm it reaches READY before authenticated UI acceptance.
- Authenticated retesting of the new deployment has not yet been completed. Do not claim the Data Quality UI or earlier category/currency/admin UI acceptance issues are resolved until retested on the canonical staging-backed apps: Admin `https://scs-platform-admin.vercel.app`, Web `https://scs-platform-web.vercel.app`, API `https://scs-api-staging.onrender.com`.
- No production environment/database was created or modified. No catalog import or production data write was performed. RLS review remains explicitly deferred. Preserve all policy holds, scanner/provider acceptance items, cleanup-worker restrictions, and the disposable-staging-workbook-only rule for any future import acceptance.


## 13 December 2026 — Main CI and staging app deployment verified
- Main push CI run #49035091567 for promotion commit `fbdc12c404cd0dd131726748a99663babb158b94` completed successfully. All required jobs passed: lint/typecheck, mobile analysis/tests, migration full apply, boundary lint, unit/coverage, integration tests, web/admin app tests, build, contract/codegen, and container smoke test. k6 and staging release were skipped by workflow design for this main push.
- Vercel Web deployment `dpl_AtPReMAN8uScGJje9AYbL7MZ83F1` is READY and aliases the canonical `https://scs-platform-web.vercel.app`; its application commit is `fbdc12c404cd0dd131726748a99663babb158b94`.
- Vercel Admin canonical deployment `dpl_BxdHZfWeWVJUdz8bbgHz69Nv4uea` is READY and aliases `https://scs-platform-admin.vercel.app`; its source is main commit `05c85da22bb7bbfc91c532face359a23bd368aae`, a docs-only memory sync after the promotion. It contains the same promoted application code.
- Direct HTTP checks from the staging desktop: `https://scs-api-staging.onrender.com/v1/readyz` returned HTTP 200 with database and Redis both `up`; Admin login page returned HTTP 200; Web homepage returned HTTP 200.
- Authenticated UI acceptance remains pending. Reopened the prior shared desktop, but its original Chrome profile is locked by another Chrome process on a different host. Per safety instruction, did not unlock, overwrite, or reuse that profile. A separate clean Chrome profile loads the Admin login page but is not authenticated; no dummy/default credentials were submitted. Re-authentication is required before validating Admin Data Quality and Merchant catalog/Product Studio screens.
- The current release remains staging-backed as explicitly confirmed by the user. No production environment/database was created or modified, no catalog import or production data write was performed, and RLS review remains deferred. Preserve all policy holds, scanner/provider acceptance items, cleanup-worker restrictions, and disposable-staging-workbook-only rule.


## 13 December 2026 — PR #272/#273 integration and main promotion verified
- PR #272 (active-organization store resolution and permission-gated actions) and PR #273 (embedded Store editor field parity) were merged into develop. PR #273 merge commit: `e2b91fcb5b4cb27c9e96c44ce3ae9557359c4f3f`; develop CI run #49100765977 passed all 10 mandatory jobs. Render staging service `scs-api-staging` (`srv-daklr78ae00c73bstr50`) is LIVE on that exact SHA as deploy `dep-dcf7ue56e07s73bsban0`. Authenticated browser retest of the new Web deployment remains outstanding.
- PR #274 promoted the verified develop work to main. Merge commit: `ba6788d367e188b26da2c931315cc6f4f66456a7`. Main CI run #49105545866 completed SUCCESS on that exact SHA; all 10 mandatory jobs passed. k6 Smoke Test and Trigger Staging Release were skipped by workflow design on this main push.
- Vercel Web deployment `dpl_EQ8A53C4CfJV1JJEuceez9mfXqfq` is READY on main SHA `ba6788d367e188b26da2c931315cc6f4f66456a7` and aliases canonical `https://scs-platform-web.vercel.app`. Admin deployment was intentionally skipped by Vercel because this commit did not affect the Admin project; no forced rebuild was needed. Existing Admin deployment remains the staging-backed canonical app. Do not infer a production environment from Vercel's target metadata or the main branch.
- Authenticated acceptance is still required for PR #272 pending-store behavior, Members/Warehouses/Promotions access gating, and PR #273 embedded Store editor persistence. Retest Product Studio default currency (store SYP), existing Admin Data Quality metrics, and the known Admin UI layout defects. Continue broader workflow audit with disposable staging fixtures only. Do not retry the historical 9,761-row catalog import. The 713 active products missing images remain a data-remediation finding; no bulk media changes were made.
- No production environment/database was created or modified; no live business records were changed during this audit. RLS review remains explicitly deferred. Preserve all prior scanner/provider acceptance holds and cleanup-worker restrictions.
- Next priorities: authenticated retest on the canonical staging-backed Web/Admin apps; then scoped fixes for remaining UI defects and safe staging-only end-to-end workflows. Keep source CI/deployment health distinct from authenticated acceptance.


## 13 December 2026 — authenticated staging retest after PR #274
- User re-authenticated in the existing S1 shared desktop; use the direct Screen Relay viewer URL for this desktop, not the Vercel sandbox dashboard URL. Desktop handle remains `team_451rzzbJDFVBth26L9LQjGF7/prj_ZD1YgPauELBaErNlG1INOFbHm2W0/mcp-desktop-5b432312ebfb48c8-s1/mxhmlkfi`. Avoid the locked Chrome profile and do not create replacement desktops.
- Authenticated Web session shows account/org label Taif-Tech. Organization page displays Taif-Tech / Taif Tech Org. Store Profile currently resolves NPN (VERIFIED), currency SYP, locale Arabic, timezone Asia/Riyadh; expanded Store editor fields from PR #273 render. No edits submitted.
- Members page loads successfully and shows Members — NPN with one active OWNER. Warehouses page loads successfully and shows NPN with one existing active Lattakia WH. Both previously reported 403s are no longer reproduced on the current authenticated staging-backed deployment.
- Promotions page loads for NPN and reports zero promotions. Its store selector also lists Taif-Tech Store; selecting it produces “You are not authorized for this store.” The selector continues to offer the inaccessible store; investigate the source of store visibility/permissions and ensure unavailable stores cannot present misleading management actions. No promotion was created. Do not interpret this as cross-tenant access without confirming org/store IDs; PR #272 scopes by activeOrgId, while store-level permissions may differ.
- Catalog page loads NPN catalog with one draft product and 17 categories. Product Studio opens and defaults to NPN. No product was created or edited; recheck offer currency with a safe disposable draft fixture if needed.
- Admin Data Quality page loads without HTTP 500: health score 70, 713 active products tracked, 713 missing images; missing descriptions, categories, brands, orphaned variants, and incomplete offers all show zero. No product/media writes performed.
- Authenticated navigation across Web and Admin remained active during this retest. This is a limited spot check, not proof of long-duration refresh behavior.
- Remaining acceptance: investigate Promotions store authorization/selector behavior; verify embedded Store field persistence without changing business data; check Product Studio currency through a disposable staging draft; inspect Admin form/table layout issues; continue whole-app workflows using disposable staging fixtures. Keep historical 9,761-row catalog import untouched, no production writes/environment/database, and RLS review deferred.

- Additional authenticated Admin retest: Users list displays 3 records and its wide table clips columns at the right edge at 1280px. Opening Taif-Tech user and selecting Edit profile confirms the edit form uses unstyled browser-native controls, inconsistent with the rest of the Admin UI. The form was inspected only; Save profile was not clicked. Prior observations of overflow in Merchants, Product Moderation, and Audit Log remain to be rechecked as part of the same responsive-table pass.


## 14 December 2026 — PR #275 Promotions membership filter deployed and promoted
- PR #275 (filter Promotions store choices by active store membership) merged to develop at `bff0bd8b1b02341f3388cba5e690b7777bb97f01`. Develop push workflow #49164067750 completed SUCCESS on that exact SHA. All mandatory jobs passed: lint/typecheck, mobile analysis/tests, web/admin tests, integration tests, boundary lint, unit/coverage, migration full apply, container build/smoke, build, contract/codegen, and all staging-release stages. k6 smoke was skipped by workflow design.
- Render staging API `scs-api-staging` (`srv-daklr78ae00c73bstr50`) deployed exact SHA `bff0bd8b1b02341f3388cba5e690b7777bb97f01` as `dep-dcfgrd0473hc73akni10`, status LIVE. Release workflow health-check verification passed.
- PR #276 promoted develop to main; merge commit `b3814721d62b899be6e1e43d1331197959ed7d31`. Branch comparison confirms main contains the develop application tree (develop is 13 commits behind main; zero commits ahead). Main CI run #49166937001 completed SUCCESS on that exact SHA; required build, integration, app tests, migration, and quality checks passed. k6 and staging release were skipped on main by workflow design.
- Vercel Web deployment `dpl_J7v7odhZ7fFrmyKYeuusutjcrDc1` is READY on main SHA `b3814721d62b899be6e1e43d1331197959ed7d31`. Vercel Admin deployment for this commit was intentionally CANCELED as unaffected-project optimization; Admin code was not changed by these PRs, so do not force an unnecessary rebuild. Canonical app aliases remain `https://scs-platform-web.vercel.app` and `https://scs-platform-admin.vercel.app`. Per user's explicit mapping, these main deployments remain the staging-backed testing apps; do not infer a production environment from Vercel target metadata.
- Authenticated UI verification of PR #275 remains pending: the shared browser navigated to `/merchant/promotions` but was redirected to `/auth/login`, indicating the browser session had expired. No credentials were entered and no business-data changes were made. Re-authenticate using the correct shared Screen Relay viewer link before confirming that inaccessible Taif-Tech Store is hidden from the Promotions selector. Do not present deployment success as authenticated UI acceptance.
- No production environment/database was created or modified; no live business records or catalog rows were changed. Historical 9,761-row import remains untouched; 713 active products missing images remain a remediation finding. RLS review remains explicitly deferred. Continue remaining acceptance with disposable staging fixtures only, including Product Studio SYP currency, Store editor persistence, Admin form styling/table overflow, session refresh, and broader app workflows.

## 14 December 2026 — Product Type availability root cause and continued authenticated audit
- Authenticated staging Web Product Studio shows an empty Product Type selector (one placeholder option). Source review confirms the page calls `fetchProductTypes({ status: 'PUBLISHED' })` and silently maps any fetch error to an empty array; the API client throws HTTP-aware errors, but the page suppresses them.
- Read-only inspection of the connected staging database (`SCS-PlatForm`, project `wplsxxevoevzqbgtpctw`) confirms exactly 19 product types, all status `DRAFT`; zero are `PUBLISHED`. The API's published-only behavior therefore explains the empty selector; this is not a missing dropdown option or a product-creation issue.
- All 19 draft types have active platform-level category bindings and at least two configured attributes. All variant-dimension references resolve to active VARIANT-scope attributes. One non-blocking validator warning exists: `headphones` has a variant dimension not included in its Product Type attribute list. No type was published, changed, or otherwise mutated. The Admin Product Types page exposes Publish actions, but publishing changes merchant-visible taxonomy and was deliberately not performed during this audit. Next safe step is to review publish-readiness for all 19 and resolve the Headphones warning before any explicitly authorized publication.
- Authenticated Admin Product Types page renders all 19 records as DRAFT. Product Studio was not advanced to a saved product; no product or offer was created.
- Authenticated Web Promotions page still loads in NPN context and shows zero promotions. The current page has no store selector; no promotion was created or edited. Store Profile remains NPN / VERIFIED and displays the extended Store editor; its currency selector has the broad currency list. No Store Profile values were changed or saved.
- Admin Users table recheck at a 1280px viewport: table width 1,120px inside a 915px parent wrapper with `overflow-x: auto`; document/body width remains 1,265px. This is contained horizontal scrolling (the rightmost columns require scrolling), not document-level horizontal overflow. Keep the UX finding as a dense-table horizontal-scroll usability issue rather than claiming the page is globally clipped.
- Long-duration auth refresh remains unverified; this pass did not wait through a sufficient idle interval. Do not claim automatic refresh is fixed.
- No live merchant data, product records, offers, promotions, stores, memberships, or taxonomy status were changed. The historical 9,761-row catalog import remains untouched. The 713 active products missing images remain a separate remediation finding. No production environment/database was created or modified. RLS review remains explicitly deferred.

## 14 December 2026 — Merchant workflow spot-check: store access and configuration gaps
- Read-only authenticated checks across Merchant Orders, Returns, Shipping, Deliveries, Inventory, Pricing, Offers, Catalog and Promotions completed in the staging-backed Web app. Existing records were not changed and no create/save actions were submitted.
- Orders: NPN and Taif-Tech Store are both listed in the store selector. Switching the UI context to Taif-Tech Store loads the empty-orders state without an authorization error. No orders exist for the selected store in this view.
- Offers: the store selector still exposes Taif-Tech Store. Switching to it returns “You are not authorized for this store” (including retry states), while the selector continues to offer it. This is a confirmed store-membership filtering gap in Offers; compare with the Promotions membership-filter remediation (PR #275) and generalize the access-aware store list.
- Returns: the store selector also exposes Taif-Tech Store; switching to it returns “You are not authorized for this store.” Apply the same accessible-store filtering pattern and avoid presenting unauthorized stores as selectable management contexts.
- Shipping Settings: store selector labels are shortened opaque ID prefixes (`804a5865`, `1f482c13`) rather than human-readable store names. Both selected store contexts show no configured shipping methods and no delivery zones. No settings were added.
- Deliveries and Inventory: empty states load; Deliveries reports no deliveries, and Inventory reports zero tracked stock for the existing Lattakia warehouse. Pricing has no price lists. Promotions and Offers have no offers/promotions in the accessible NPN context. No data was created.
- The broad audit remains a spot check of available screens, not full end-to-end workflow acceptance; creation, approval, shipment, payment, refund and import mutations remain untested because they require controlled disposable fixtures and explicit scope.
- No live business records were changed. Preserve the historical 9,761-row import, 713 missing-image finding, staging-only boundary, and deferred RLS review.

## 14 December 2026 — Admin profile UI and auth-refresh source review
- Admin User Detail profile editor source (`apps/admin/src/app/users/[id]/page.tsx`) uses unstyled native `input` and `select` controls; the form only styles its grid layout and does not apply the shared admin field/control styling. This confirms the previously observed inconsistent native appearance. No profile save was submitted.
- Admin Users table at 1280px has a 1,120px table inside a 915px `overflow-x: auto` wrapper; horizontal scrolling is contained to the table wrapper, so the issue is discoverability/usability of rightmost columns rather than page-level overflow.
- Source review of both Web and Admin auth modules confirms proactive refresh is implemented: schedule a refresh 60 seconds before the 15-minute access-token expiry; recheck on window focus and document visibility return; use a single-flight refresh promise and Web Locks where available to prevent refresh-token rotation races; retry transient refresh failures after 30 seconds; and retry one authenticated request after a 401. This is source-level evidence only. A full idle-through-expiry browser test has not yet been completed, so do not claim runtime session continuity is verified or fixed.
- No user profile, auth settings, or session data were changed during this review.

## 14 December 2026 — Product Type publish-readiness API verification
- Authenticated GET checks of the Admin publish-readiness endpoint were completed for all 19 DRAFT Product Types. Every type returned HTTP 200 with `canPublish: true` and zero blocking errors. The `headphones` type alone returned the non-blocking warning `VARIANT_DIM_NOT_IN_ATTRIBUTES`; the three initial 503s under a 19-request parallel burst succeeded when rechecked sequentially. No publish endpoint was called and no Product Type status was changed.
- Product Studio's empty selector is therefore fully explained by the absence of PUBLISHED types, not by readiness failures: all 19 existing templates pass the current publish validator. Publishing any of them would change merchant-visible taxonomy. Preserve DRAFT status until an explicit platform taxonomy publication decision; do not auto-publish during a read-only audit.


## 14 December 2026 — PR #280 promotion to main
- Promotion PR #280 (develop → main) merged successfully using the normal merge method. Merge commit: `ca41e1cba973222e03190710c4f2a0039cec574b`; source develop SHA: `4c883ff09ae0cd2ba5a9886b58c4e33151d53d9c`.
- PR #280 CI run `49249079860` completed: Lint & Typecheck, Mobile, Unit Tests + Coverage Gates, Web & Admin App Tests, Migration Full Apply, Integration Tests, Boundary Lint, Build, Container Build & Smoke Test, and Contract Spec & Codegen all SUCCESS. k6 Smoke Test and the duplicate Trigger Staging Release job were skipped by workflow configuration. Develop CI/staging release run `49243493128` remains the exact-source staging verification: Render staging API LIVE and Vercel Admin/Web READY on the source SHA.
- Main push CI run `49253961388` was queued immediately after merge; final status is pending and must be checked before declaring main CI complete. Do not infer deployment readiness from merge success. Verify Vercel deployments against main merge SHA `ca41e1cba973222e03190710c4f2a0039cec574b` after CI/deployment automation runs.
- Included changes: merchant store-access filtering for Offers, Returns and Shipping; Shipping store labels use readable names; Admin User Detail form uses shared management styles; tests cover access-aware store discovery. No business records were changed.
- Continue authenticated UI acceptance: Offers/Returns/Shipping selectors, Admin User Detail styling, Store editor persistence, Product Studio (no Product Types are published; do not publish without a taxonomy decision), Admin table horizontal-scroll usability, and idle-through-expiry auth refresh. 713 active products missing images remain unresolved. Historical 9,761-row catalog import remains untouched. RLS review remains deferred. No production environment/database or production data was modified.


## 14 December 2026 — Main promotion CI and app deployments completed
- Main push CI run `49253961388` completed SUCCESS on merge commit `ca41e1cba973222e03190710c4f2a0039cec574b`. All 10 required jobs passed: Mobile, Lint & Typecheck, Boundary Lint, Migration Full Apply, Integration Tests, Unit Tests + Coverage Gates, Web & Admin App Tests, Build, Contract Spec & Codegen, and Container Build & Smoke Test. k6 Smoke Test and Trigger Staging Release were skipped by workflow design; the staging release had already succeeded on develop source SHA `4c883ff09ae0cd2ba5a9886b58c4e33151d53d9c`.
- Vercel Admin deployment `dpl_GJhR4JjC97WyNR4X2TXFJGhMxT6a` and Web deployment `dpl_CzWaST2Z4W6S11w7FDxMkmjsvVAZ` both reached READY on exact main merge SHA `ca41e1cba973222e03190710c4f2a0039cec574b`, and both include their canonical aliases (`scs-platform-admin.vercel.app`, `scs-platform-web.vercel.app`). These are the user's staging-backed test apps; Vercel's target label must not be interpreted as a separate production environment.
- Render service `scs-api-staging` (`srv-daklr78ae00c73bstr50`) remains configured on branch `develop`; latest deployment is LIVE on exact develop SHA `4c883ff09ae0cd2ba5a9886b58c4e33151d53d9c`. Do not deploy the main merge SHA to Render; preserve the staging API's develop-branch release flow.
- Source/CI/deployment verification is complete, but authenticated browser acceptance remains outstanding for the newly deployed Offers/Returns/Shipping access filters, Admin User Detail styles, and other listed UI items. The prior Screen Relay session timed out; do not treat deployment readiness as UI acceptance. Reconnect using the established direct Screen Relay viewer workflow when a live authenticated browser session is available.
- No business records were changed. Historical 9,761-row catalog import remains untouched; 713 active products missing images remain unresolved. No production environment/database or production data was modified. RLS review remains deferred.


## 14 December 2026 — Follow-up source audit: session refresh and Admin table
- Reviewed the current develop source for both Admin and Web authentication. Both schedule refresh 60 seconds before the stored access-token expiry, retry transient refresh failures after 30 seconds, serialize refresh rotation within a tab and use the Web Locks API across tabs when available, synchronize session changes through the storage event, and check again when the page regains focus or visibility. This is source-level evidence only; an authenticated idle-through-expiry browser test is still required.
- Test inventory currently contains Admin/Web hydration-session tests and API/mobile refresh-related tests, but no dedicated Admin or Web browser/unit test that advances time through expiry, simulates a background-tab return, or verifies a failed-refresh retry. Add focused tests before treating session continuity as fully verified.
- Admin management tables are intentionally wider than their container (minimum width 1120px) and are inside a horizontal overflow wrapper; the Users table is therefore horizontally scrollable by design, not responsively compressed. Live usability and keyboard discoverability still need authenticated browser acceptance.
- The Admin User Detail page now wraps its edit form in the shared management styles. Deployment readiness is confirmed, but visual acceptance remains pending until the authenticated shared browser is restored.
- No code, business data, or production resources were changed during this source audit. RLS review remains deferred; the historical catalog import remains untouched; the 713 missing product images remain unresolved.


## 14 December 2026 — Continued verification checkpoint
- Rechecked repository and release state after the shared desktop timed out. There are no open pull requests at this checkpoint. Current develop head is `9d93ab5a39f9957d0f8554dfa455acc61cfa29d9`; current main head is `fe767e23d0c3d8b68a139bcaf1aa8948d5329655`.
- Develop CI run `49301443713` for the documentation checkpoint completed all 10 required quality/build jobs successfully: Lint & Typecheck, Mobile, Migration Full Apply, Unit Tests + Coverage Gates, Boundary Lint, Web & Admin App Tests, Integration Tests, Container Build & Smoke Test, Contract Spec & Codegen, and Build. The workflow's Trigger Staging Release job was still waiting when checked; this is a documentation-only commit and no new Render deployment was initiated.
- Confirmed Vercel Admin deployment `dpl_GJhR4JjC97WyNR4X2TXFJGhMxT6a` and Web deployment `dpl_CzWaST2Z4W6S11w7FDxMkmjsvVAZ` remain READY on main application SHA `ca41e1cba973222e03190710c4f2a0039cec574b`. Render staging API remains configured on `develop`, with latest LIVE deployment on `4c883ff09ae0cd2ba5a9886b58c4e33151d53d9c`; do not deploy the main SHA to Render.
- Rechecked the latest Screen Relay sandbox session `sbx_X1GWxkNnoVaHptG3I1VESMCzXCjH`: it is STOPPED with stop reason `timeout` after its 30-minute limit. Its route is not a live viewer and has no verified tokenized URL. Do not reuse it, the old expired token, or a Vercel dashboard URL as the shared-browser link.
- Additional source review confirms both Admin and Web refresh flows use Web Locks where supported, but the fallback path when Web Locks are unavailable has no cross-tab serialization. This remains a source-level race risk, not a confirmed failure in the user's current Chromium browser. The front-end hydration tests still do not exercise expiry, throttled background tabs, concurrent tab refresh, or transient retry behavior. Add deterministic tests before changing the refresh implementation.
- Render logs queried for the checked window returned no request or warning/error entries, so this is not evidence of live traffic or a successful runtime health probe. No runtime health claim is made from the empty log result.
- No production resources or business data were changed. No merchant writes were performed; the 9,761-row historical catalog import remains untouched; 713 active products missing images remain unresolved; Product Types remain DRAFT pending a taxonomy publication decision; RLS review remains deferred.
- Next: continue source/test remediation that does not require an authenticated browser; restore the direct tokenized Screen Relay viewer only through a verified supported workflow, then complete the pending authenticated UI acceptance. Keep staging and production boundaries unchanged.


## 15 December 2026 — PR #281 auth-refresh tests and PR #282 main promotion
- PR #281 added focused Admin and Web auth-session lifecycle tests for proactive refresh 60 seconds before access-token expiry and retry after a transient 503; retry delay is 30 seconds. PR #281 merged to develop at `aa64caf9f1e3a0fb4770d0bf4342750b525bbab8`. Develop CI run `49405751079` passed all required jobs on that exact SHA.
- Render staging service `scs-api-staging` remains configured on `develop`. Latest deployment `dep-dcgg9n4ipgvc73fhdrs0` is LIVE on exact SHA `aa64caf9f1e3a0fb4770d0bf4342750b525bbab8`; configured health-check path is `/v1/readyz`. A separate direct HTTP probe was unavailable from the execution environment, so do not claim an independently observed HTTP 200 response.
- Vercel Admin and Web deployments on source SHA `aa64caf9f1e3a0fb4770d0bf4342750b525bbab8` both reported successful deployment status.
- Promotion PR #282 (develop → main) merged successfully using merge method. Main merge commit: `2119f4c354f7dc5acf6c57353ea5a3c80e2a5972`; source develop SHA: `aa64caf9f1e3a0fb4770d0bf4342750b525bbab8`.
- Main CI run `49509808591` was IN PROGRESS at this checkpoint on exact main merge commit. Lint & Typecheck was running `pnpm lint`; Mobile was setting up Flutter. Do not call main CI complete until the run concludes successfully.
- Vercel deployments for exact main merge SHA are queued/building at this checkpoint: Admin `dpl_HtFCUz5jhfwUF4623gyFBP45vBFd`; Web `dpl_66kxjyRanWqtKZL5kFySwqMtNUKx`. Verify both reach READY before declaring main app deployment complete.
- The auth tests are deterministic unit tests; they do not prove browser idle-through-expiry continuity, background-tab throttling, cross-tab rotation behavior, or the Web Locks unsupported fallback. Keep those acceptance/source-review items open. The existing fallback without Web Locks still lacks an equivalent cross-tab serialization primitive; do not add a racy localStorage/BroadcastChannel lock.
- No production environment/database or business records were modified. Historical 9,761-row catalog import remains untouched; 713 active products missing images remain unresolved; Product Types remain DRAFT pending taxonomy decision; RLS review remains deferred. Authenticated browser acceptance remains pending until a verified tokenized Screen Relay viewer is available.


## 15 December 2026 — PR #282 main CI and Vercel follow-up
- Main merge commit `2119f4c354f7dc5acf6c57353ea5a3c80e2a5972` passed main push CI run `49509808591`. All 10 required jobs completed SUCCESS: Lint & Typecheck, Mobile (Flutter analyze/test), Migration Full Apply, Integration Tests, Web & Admin App Tests, Unit Tests + Coverage Gates, Boundary Lint, Contract Spec & Codegen, Container Build & Smoke Test, and Build. k6 Smoke Test and Trigger Staging Release were skipped by workflow configuration.
- Vercel Web deployment `dpl_66kxjyRanWqtKZL5kFySwqMtNUKx` is READY on exact main merge SHA `2119f4c354f7dc5acf6c57353ea5a3c80e2a5972`; canonical alias `https://scs-platform-web.vercel.app` is attached. Original Admin deployment `dpl_HtFCUz5jhfwUF4623gyFBP45vBFd` was CANCELED. A fresh redeploy `dpl_ikCfeab4YEy5azZ3DgQiWRrumG6m` was started from the same exact main SHA and remained BUILDING at this checkpoint; confirm READY before declaring both app deployments complete.
- Render staging API remains LIVE on develop SHA `aa64caf9f1e3a0fb4770d0bf4342750b525bbab8`; do not deploy the main merge SHA to Render. The staging API's direct HTTP health probe remains unavailable from this execution environment; only Render's LIVE deployment state and configured `/v1/readyz` health-check path are confirmed.
- Source review of Web and Admin auth confirms matching proactive refresh (60 seconds before expiry), focus/visibility checks, same-tab single-flight, Web Locks cross-tab serialization when supported, and 30-second retry after transient failures. The no-Web-Locks fallback still runs without cross-tab serialization; do not introduce a non-atomic localStorage/BroadcastChannel lock. Existing lifecycle tests cover proactive refresh and transient retry but do not yet prove true multi-tab coordination or real browser idle-through-expiry continuity.
- No production resources or business records were modified. Preserve the existing restrictions: no catalog import retry, no product/taxonomy publishing without a platform decision, RLS review deferred, and staging-only disposable fixtures for any future workflow mutation. Authenticated browser acceptance remains pending until a verified tokenized Screen Relay viewer session is available.


## 15 December 2026 — PR #283 cross-tab auth regression and PR #284 promotion
- PR #283 (https://github.com/nabeel2323/scs-platform/pull/283) merged to develop at `a4ae391f2facc271032b3eed612ee5998c0b8eb3`. It adds matching Web and Admin tests for two independently loaded tabs sharing Web Locks/localStorage; the tests assert one refresh-token rotation request and both tabs observe the rotated token. Runtime auth code remains unchanged.
- Develop push CI run `49541738401` completed SUCCESS on exact SHA `a4ae391f2facc271032b3eed612ee5998c0b8eb3`. All required jobs passed, including Lint & Typecheck, Mobile, Integration Tests, Web & Admin App Tests, Unit Tests + Coverage Gates, Migration Full Apply, Boundary Lint, Container Build & Smoke Test, Build, Contract Spec & Codegen, and the staging release workflow's deployment, deployed-SHA, and health-check verification steps. k6 Smoke Test was skipped by workflow configuration.
- Render staging service `scs-api-staging` remains configured on `develop`. Latest deployment `dep-dcgku90473hc73ancn1g` is LIVE on exact develop SHA `a4ae391f2facc271032b3eed612ee5998c0b8eb3`. The earlier deployment `dep-dcgj9cdbedkc73bj189g` was superseded/deactivated; do not cite it as current. Release workflow health-check verification passed. A separate direct HTTP probe was not independently performed.
- Promotion PR #284 (develop → main) merged successfully. Main merge SHA: `d27cf77e3ce085e4efb255efcacd0df6083ab507`; it contains the exact develop tree for PR #283 plus the prior main memory checkpoint.
- Main push CI run `49584021185` completed SUCCESS on exact main SHA `d27cf77e3ce085e4efb255efcacd0df6083ab507`. All 10 required jobs passed: Mobile, Lint & Typecheck, Unit Tests + Coverage Gates, Integration Tests, Web & Admin App Tests, Boundary Lint, Migration Full Apply, Build, Container Build & Smoke Test, and Contract Spec & Codegen. k6 Smoke Test and Trigger Staging Release were skipped by workflow configuration.
- Vercel production deployments are READY on exact main SHA `d27cf77e3ce085e4efb255efcacd0df6083ab507`: Web `dpl_CM65QWGMz4MQXXkEZYFjTxwXdLtt` with alias `https://scs-platform-web.vercel.app`; Admin `dpl_7VafinBRrtgKD5V2VSUDBBWbJZnR` with alias `https://scs-platform-admin.vercel.app`.
- Remaining auth acceptance: real authenticated browser idle-through-expiry and background-tab checks remain outstanding. Web Locks unsupported fallback still has no equivalent cross-tab serialization primitive; do not add a non-atomic localStorage/BroadcastChannel mutex. A verified tokenized Screen Relay browser session is still required for authenticated UI acceptance.
- No production environment/database or business records were modified. Preserve prior restrictions: no catalog import retry, no product/taxonomy publishing without a platform decision, RLS review deferred, and staging-only disposable fixtures for future workflow mutations.


## 24 December 2026 — PRs #319–#325, carrier safety, organization join retry, and merchant verification audit
- PR #319 (carrier shipment-create uncertain retry protection) merged to develop at `21077e759f393480b365b3299feb8622db2cbd91`; develop CI + staging release run `51465271107` passed. Provider retries now require an explicit provider idempotency guarantee; Aramex does not opt in because its create reference does not establish deduplication and no lookup-by-reference path was found.
- PR #320 (carrier label uncertain retry protection) merged to develop at `ea9b1e074450dfa2f8c7ec2aa2bf3bed98b61d3d`; develop CI + staging release run `51574686478` passed. A durable pre-call outbox marker prevents replaying uncertain Aramex PrintLabel POST requests without a provider idempotency guarantee.
- PR #321 promoted develop to main; merge commit `cc987ff973826effa1b6d0fc642ce319c3833701`. Main push CI run `51586452674` was queued at the initial checkpoint; check the current GitHub run before claiming status.
- PR #322 (manual carrier label recovery) merged to develop at `87bcee2ee81d1a47433244238d0790ab05bff615`; its develop push CI + staging release run `51596636222` passed. Admin recovery requires explicit evidence and `CONFIRMED_NOT_GENERATED`, tenant-scoped CAS requeue, and audit record; no carrier API call is made by the authorization endpoint.
- PR #323 promoted the verified develop tree to main at `cb85cdebb6839029de11e0e079815cf4c5c57f75`. Main CI run `51620248558` completed SUCCESS on that exact SHA; all required jobs passed including container build/smoke. k6 and staging release were skipped on main by workflow design. Vercel Admin deployment for this SHA reported READY; Web was skipped as unaffected because PR #322 changed no Web files.
- PR #324 (organization invite-join retry safety) merged to develop at `06ce9a347d747ce1108345ff18e017a1e645a32d`. It serializes joins on the organization row, returns the existing organization for an ACTIVE membership, blocks revoked/inactive membership, and rechecks activation under lock. PR checks passed; develop push CI run `51628719142` was still IN_PROGRESS when this checkpoint was written. Verify required tests and staging release before promoting this commit to main.

- PR #325 also aligns the merchant organization UI with the API's existing ActiveOrgGuard: when the organization is inactive, store-write and document-upload controls are hidden/disabled while existing document reads remain available. A Web UI regression test was added. This is a UX consistency fix; API write blocking already existed.
- PR #325 (merchant verification document-history preservation) is open on branch `fix/merchant-document-review-status-20261224`, head `7feed20d1a38a4792300356775a49e418825583d`. It restricts review status updates to PENDING documents in the current store/shared-organization evidence scope, preserving previously REJECTED and VERIFIED evidence. Adds SQL-predicate regression coverage. CI run `51629226716` was IN_PROGRESS at this checkpoint; do not merge until required checks pass. PR also contains the HTML audit report `docs/audits/MERCHANT-REGISTRATION-VERIFICATION-REMEDIATION-2026-12-24.html`.
- Merchant registration/verification source audit: Web registration is a five-step organization/store/optional warehouse/document/review wizard with durable onboarding checkpoints and idempotency keys; documents are optional under adopted REG-009 because there is no approved jurisdiction/business-type matrix. Do not hard-code a universal required-document list or infer legal compliance from document presence. Organization page exposes reviewer notes/rejection reasons and resubmission.
- Document upload security: quarantine-only presigned PUT; API enforces 10 MiB, validates file signature/structure and MIME/extension, scans via ClamAV INSTREAM, copies to a server-generated immutable final key, verifies final SHA-256, then inserts document metadata. Scanner failures/missing configuration fail closed. The cleanup worker remains disabled until an approved retention period and both required worker settings are provided.
- Admin verification UI/API: queue and detail/evidence reads use `admin:merchants:read`; decision mutations and reviewer document downloads require `merchant:verification:review`. ADMIN and MODERATOR roles include both permissions; SUPER_ADMIN inherits the full permission set. Merchant history is restricted to active organization membership. Approve/reject/revision decisions are transactional and emit outbox events; approval activates only eligible current DRAFT products, with eligibility conditions shown in Admin UI.
- Render staging service `scs-api-staging` is configured on `develop`, auto-deploy disabled, health check `/v1/readyz`. Its direct service environment-key listing did not include `CLAMAV_HOST` or `CLAMAV_VERSION`; the Render listing explicitly omits linked environment-group variables and no environment-group inspection tool was available. Therefore scanner configuration is UNVERIFIED, not confirmed absent. Confirm private ClamAV host/version in the Render Dashboard before staging end-to-end document upload acceptance; do not weaken fail-closed behavior or set an invented endpoint/version.
- No production DB, production deployment, actual payment movement, carrier API request, or worker activation was performed. RLS review remains explicitly postponed. No staging merchant uploads or reviewer decisions were executed during this source audit.
- Next: finish PR #325 checks; verify PR #324 develop push CI `51628719142` and its staging release; merge PR #325 only after CI; verify its develop CI/staging; then promote the resulting develop head to main and verify main CI/Vercel. Complete controlled staging document upload/review acceptance only after ClamAV config and private network reachability are confirmed. Keep jurisdiction matrix and quarantine retention policy as explicit compliance decisions.


## 25 December 2026 — PR #328 main CI and UI/API/RBAC completeness audit
- PR #328 (develop → main) merged at `8bdc014e6ba7f0f88855c904c4266794a3225b23`. Main ref verified at this exact commit.
- Main push CI run `51804897272` completed SUCCESS on exact main SHA. Required jobs all passed: Lint & Typecheck, Mobile, Web & Admin App Tests, Unit Tests + Coverage Gates, Boundary Lint, Integration Tests, Migration Full Apply, Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 and Trigger Staging Release were skipped by workflow design.
- Started source-based UI/API/RBAC completeness audit from the promoted main tree. Added `docs/audits/FEATURE-UI-API-RBAC-AUDIT-2026-12-25.html` on branch `audit/ui-api-rbac-completeness-20261225` (initial report commit `12bfcd00b1a0e95d81afd5e474a6c1a4094def80`).
- Current confirmed findings: merchant-scoped import is unavailable in Web and the existing API import controller is ADMIN/SUPER_ADMIN only; Web/Admin root layouts hard-code English/LTR; OTP-specific SMTP/Resend email and Twilio/WhatsApp adapters do not establish generic event-notification delivery; no dedicated chat/conversation or generalized feature-flag module/routes were found in the main repository tree. Geospatial “nearby” semantics need an exact route/consumer trace and must not silently degrade to a global feed.
- Merchant onboarding/verification policy remains: no universal required-document list until jurisdiction × legal-form × business-activity matrix is approved; quarantine scan fail-closed; ClamAV linked Render environment-group values/reachability remain UNVERIFIED, not absent. Do not weaken scanning.
- Suggested priorities in the report: verify nearby-offer correctness; design tenant-scoped merchant import; close controlled staging ClamAV acceptance; separate generic event notifications from OTP delivery; establish Arabic/RTL; then make product decisions for chat and feature flags; separate analytics/reporting acceptance.
- Scope/safeguards unchanged: no production DB/deployment/business-record changes, no live carrier calls, no money movement, no worker activation, no staging merchant uploads/reviewer decisions. RLS review remains deferred.
- Next: finish the audit PR (review report and memory diff, run required CI), merge to develop, verify develop/staging only if the workflow deploys; then promote to main and verify main CI. Keep implementation work grouped by domain and do not silently expand into RLS or production.


## 25 December 2026 — Nearby-offers contract trace
- Main promotion PR #330 is merged at `8918a54b9799deff7213f4ee7dec38c290e426d8`; main push CI run #51817161590 completed SUCCESS on that exact SHA. All required jobs passed; k6 smoke test and staging-release trigger were skipped by workflow design.
- Follow-up source trace confirms `GET /v1/offers/nearby` in `apps/api/src/modules/promotions/promotions.controller.ts` accepts lat/lng/radiusKm, but `PromotionsService.listNearbyOffers()` ignores all three, selects active promotions across all stores, filters only by active date window, and returns the newest limited slice. This is a global promotion feed, not a nearby result.
- The inspected `stores` schema has JSONB `address` but no normalized coordinate fields or established geospatial query/index. The endpoint serves promotions, while the separate merchant-offer API serves product/seller offers. Proximity semantics must first decide which entity is intended. Consumer compatibility still requires tracing before runtime changes.
- Updated `docs/audits/FEATURE-UI-API-RBAC-AUDIT-2026-12-25.html` on branch `audit/nearby-offers-contract-20261225` with the exact finding and safe remediation prerequisites. No runtime/schema changes, database access, staging mutations, or production changes were made.
- Next: finish the nearby-offers decision/consumer trace, then implement the separate tenant-scoped merchant import workflow without widening the platform-admin import permission. ClamAV staging acceptance remains blocked on verified linked environment-group values and private scanner reachability; RLS remains deferred.


## 25 December 2026 — Merchant import audit correction
- Correction to the initial UI/API audit wording: the Web route `apps/web/src/app/merchant/import/page.tsx` is intentionally unavailable, but a store-scoped merchant import API already exists in `apps/api/src/modules/catalog/catalog.controller.ts` and `catalog.service.ts`. It includes store job creation/listing, persisted-job scoped upload, column mapping, preview, processing, chunk status, retry, cancel and row-error reporting. Routes use `merchant:products:write` / `catalog:products:read` and validate store organization plus active membership; the job's persisted `storeId` is the authoritative scope.
- The separate `apps/api/src/modules/catalog-import/catalog-import.controller.ts` remains a platform-admin importer requiring `catalog:imports:manage` and ADMIN/SUPER_ADMIN. Do not widen that route or duplicate the existing merchant import API.
- Updated PR #331's HTML audit row and source references. Next implementation is to audit the existing chunked merchant workflow end-to-end and restore the Web import UI against those routes, adding only proven missing tests/guards. The earlier note saying to implement a separate merchant import API is superseded by this correction.


## 25 December 2026 — Merchant import shared-brand permission finding
- Further source trace of the existing merchant import processor found that `CatalogService.importRow()` calls `findOrCreateBrand()`; when no exact brand-name match exists, that helper inserts a row into the shared/global `brands` table. The merchant import routes authorize `merchant:products:write`, while the direct `POST /brands` route requires `catalog:brands:manage`. This is a confirmed permission-boundary mismatch: a merchant import can create a shared taxonomy brand without the dedicated brand-management permission.
- Before restoring the merchant import UI, change missing-brand behavior to a row-level validation error (or another explicitly authorized admin path); do not auto-create global brands through merchant import. Add regression coverage proving no shared-brand insert occurs for a merchant import. Existing store-scoped import routes remain the API surface; the admin importer remains separate.
- The import workflow also needs a bounded end-to-end review of preview/process parity, row atomicity, product/offer model compatibility, retry/idempotency and error reporting before UI restoration. No runtime changes were made in this audit checkpoint.


## 25 December 2026 — Merchant import RBAC finding qualification
- The merchant importer source attempts to insert missing brands into the shared/global `brands` table from `findOrCreateBrand()`, while the direct brand-create API is gated by `catalog:brands:manage` and merchant imports use `merchant:products:write`. This is a source-level RBAC mismatch. Whether database policy independently blocks the insert is unverified; RLS review remains deferred, so do not claim an exploitable database write without that separate review.
- Recommended application fix remains: merchant import may resolve existing platform brands, but should not create shared brands. Missing brands should be reported as row-level validation errors or sent through an explicitly authorized platform-admin workflow.


## 26 December 2026 — Main release verification and nearby-offers fail-closed correction
- PR #334 promoted the verified develop tree to main. Main merge commit: `fa6b157d04ae5c7d3c7c23a6f4373ade62957252`; main ref was verified at this SHA.
- Main push CI run #51854448869 completed SUCCESS on exact main SHA. Required jobs passed: Mobile (Flutter analyze/test), Lint & Typecheck, Integration Tests, Migration Full Apply, Web & Admin App Tests, Boundary Lint (E6), Unit Tests + Coverage Gates, Contract Spec & Codegen, Container Build & Smoke Test, and Build. k6 Smoke Test and Trigger Staging Release were skipped by workflow configuration. The same source tree had already passed develop staging deployment and readiness verification.
- Nearby-offers consumer trace on main: `GET /v1/offers/nearby` is implemented by PromotionsController/PromotionsService, but the service ignores lat/lng/radiusKm and returns globally active promotions. The inspected Web buyer API (`apps/web/src/lib/buyer-api.ts`) and mobile API service (`mobile/lib/services/api_service.dart`) use product-level merchant-offer endpoints and do not call `/v1/offers/nearby`; inspected home-discovery and search screens also show no consumer. This does not rule out external API consumers.
- The endpoint's intended entity remains a product decision: store promotions versus merchant product offers. The inspected store schema has JSONB address only, without normalized coordinates or an established geospatial index. No coordinate/privacy/radius/response contract is approved.
- Safe correction is implemented on `fix/nearby-offers-fail-closed-20261226`: `PromotionsService.listNearbyOffers()` now throws HTTP 501 Not Implemented instead of querying/returning global promotions. Added unit tests proving no promotion query runs with or without coordinates. Updated the audit report with the Web/mobile consumer trace and current fail-closed status. This does not implement proximity; do not claim proximity support or add guessed coordinate fields/PostGIS migrations.
- Continue implementation → exact-head CI → merge to develop → verify staging release/health → promote develop to main → verify main CI. Do not activate production or make live provider calls. RLS review remains deferred. ClamAV linked Render environment-group configuration/reachability remains unverified and must be resolved before controlled staging malware acceptance.


## 26 December 2026 — PR #336 main promotion and release gate closure
- PR #336 promoted the verified develop tree to main and merged successfully at `b10fb035626507f2e0a2e06221a71dbf30649e43`. Main ref was re-read and confirmed at this exact SHA; there are no open pull requests at the follow-up check.
- Main push CI run #51947931288 completed SUCCESS on exact main SHA `b10fb035626507f2e0a2e06221a71dbf30649e43`. All required jobs passed: Lint & Typecheck, Mobile (Flutter analyze/test), Unit Tests + Coverage Gates, Migration Full Apply, Boundary Lint (E6), Web & Admin App Tests, Integration Tests, Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 Smoke Test and Trigger Staging Release were skipped by workflow configuration.
- PR #335's source change remains fail-closed: `GET /v1/offers/nearby` returns HTTP 501 until the product/entity, coordinate, radius, privacy and response contracts are approved; it must never silently return a global promotions feed. Develop CI run #51942727229 passed, and Render `scs-api-staging` is LIVE on exact develop merge SHA `c73998e901051ddebcf90fd014b5060304a34e1b`; migration/seed and readiness/health-check workflow steps passed. Render staging remains configured on branch `develop`, auto-deploy disabled, health path `/v1/readyz`; do not manually deploy main to this service.
- ClamAV acceptance remains BLOCKED/UNVERIFIED. Render workspace service listing exposed only `scs-api-staging` and no separate ClamAV service. The service-level environment-key listing omits `CLAMAV_HOST`, `CLAMAV_PORT` and `CLAMAV_VERSION`, but linked environment-group values are excluded by the API and no environment-group inspection action is available. An externally hosted private scanner or linked group may still exist; do not claim the scanner is absent. Verify private host, port and exact engine/signature version plus private network reachability in the Render Dashboard before clean-file/EICAR/timeout/unavailable acceptance. Keep fail-closed document finalization; do not invent endpoint/version or enable the cleanup worker without approved retention.
- Generic event notifications remain incomplete and separate from OTP delivery. `OutboxDispatcher` is a transactional writer only and deliberately does not poll/acknowledge; carrier events remain exclusively owned by `ShippingCarrierWorker`. `NotificationsService` currently persists IN_APP notifications and emits realtime best-effort; its generic SMS/PUSH/WhatsApp paths mark rows NOT_CONFIGURED. OTP SMTP/Resend and Twilio/WhatsApp adapters do not establish general business-event delivery. Existing event ownership inventory remains a bounded source scan; before implementing a generic consumer, define per-event recipient resolution, versioned payload allowlists, tenant scope, idempotency, durable lease/ack/retry/dead-letter semantics and PostgreSQL concurrency tests. Do not activate a poller or send live provider messages without a separately verified rollout.
- Arabic/RTL remains a source-audit priority, not implemented. Web and Admin root layouts currently set `lang="en"`, `dir="ltr"` and load Inter with only the Latin subset; no locale/i18n resource structure was found in the inspected main tree. Do not simply flip document direction while UI copy remains English. Establish locale routing/catalog and Arabic-capable typography before applying direction-aware layout changes.
- No production database/deployment, live payment/refund, carrier/provider call, staging merchant upload/reviewer decision, or worker activation was performed. RLS review remains explicitly deferred. No production activation is authorized by the main CI pass.
- Next: keep ClamAV acceptance gated on dashboard-confirmed private scanner configuration; continue bounded design/source work for generic event delivery and Arabic/RTL; then proceed with chat/feature-flag and reporting decisions. Preserve implementation → exact-head CI → develop merge → staging verification → develop-to-main promotion → main CI as the release sequence. Because PR #336 was already promoted to main, synchronize this verified main memory checkpoint back to develop before the next develop release branch is created.


## 27 December 2026 — Browser acceptance review and P0 remediation in progress

- Received the real-browser acceptance report for Web and Admin (test window 26–27 Dec). Its verdict is **NOT ACCEPTED**: 95 workflow scenarios include a critical product-governance failure, a product-type publication prerequisite, an offer/product lifecycle mismatch, a store-boundary inconsistency, and additional financial, operational, accessibility and UX gaps. Screenshots and staging evidence were reviewed before implementation.
- Confirmed `WEB-GOV-001`: all four Web product-governance client actions issue empty POST requests while the API previously required `storeId` in the body. Remediation derives the owning `storeId` from the persisted product row, then enforces active organization and active store membership; clients can continue using an empty POST. A controller contract test covers all four actions, ignores a forged body `storeId`, and rejects products without merchant store ownership.
- Confirmed `OFFER-STATE-001`: offer creation/proposal/approval/reactivation did not consistently require an eligible product lifecycle state, and buyer-facing offer projections did not filter by product status. Remediation allows existing `ACTIVE` products as well as governed `APPROVED`/`PUBLISHED` products for offer preparation/activation. Buyer offer projections and buyer search expose only the published `ACTIVE`/`PUBLISHED` states; `APPROVED` remains non-buyer-visible until publish. Buyer search's empty-query, SKU fast, full-text and count paths are aligned. Offer availability is snapshotted on explicit product unpublish and restored on republish. No existing offer or product row was modified in staging.
- Narrowed `TENANT-001` after checking current source policy: shipping methods and delivery zones are store-owned configuration and their shared helper lacked active store-membership enforcement; remediation adds `assertStoreMember` after active-organization validation. Merchant order reads and settlement reads explicitly use organization-wide permissions in Orders/Payments source, so they are not silently narrowed. Cross-organization isolation remains untested; RLS review remains deferred.
- Evidence correction for `ADMIN-IMPORT-001`: the screenshot named `ADMIN-IMPORT-001-execution-issues-zero-despite-4-errors.png` visibly displays **1,989** execution-issue records, not zero. The separate summary arithmetic still reports 7,780 outcomes against 9,761 total rows (difference 1,981); cause and row-level reconciliation remain open for investigation. Do not describe the execution-issues tab as empty.
- Product Types: Admin currently shows all 19 types as `DRAFT`; publishing a platform taxonomy type is a product-owner decision and has not been performed. KYC REG-009 remains policy-gated; do not hard-code a universal document list. Arabic/RTL, currency-scale, search-facet, analytics KPI, import reconciliation, accessibility and other report findings remain separate follow-up work.
- QA staging artifacts remain pending cleanup, including the ACTIVE QA offer on a DRAFT product. The browser agent's delete/withdraw actions were blocked by host policy; no bypass or direct destructive database mutation was attempted. Do not claim cleanup complete.
- Remediation branch `fix/browser-acceptance-p0-governance-offers-shipping-20261227` is based on `a271cbb6ded1b1fbefe477079d0766612b40c0c4`. Exact-head CI, PR review and merge are pending; no changes have been deployed to staging or promoted to `main`.
- Release control: PR #339 (`develop` → `main`) remains unmerged. Develop post-merge CI run #52004207983 has all mandatory code/test/build/migration jobs successful, but its final staging health-check job is waiting on the configured staging environment gate. Do not bypass that gate or promote `main` until the QA P0 remediation passes exact-head CI and a staging release/health check completes. Vercel Web/Admin currently serve `main` while Render staging API serves `develop`; treat the browser observations as branch-skewed until frontend/backend release SHAs are aligned.


## 27 December 2026 — PR #340 CI failure analysis and lifecycle compatibility correction

- First remediation CI at `0f826756ca60cf6c02c8e7b6b583d296709715e3` failed in Unit Tests and Integration Tests; lint/typecheck, Flutter, Web/Admin, boundary lint and migration full apply passed. The failing test fixtures did not include the product identity/status now required by `proposeOffer`; the shipping integration fixture inserted stores after the `store_members` migration/backfill but did not create store-owner membership rows.
- Corrected the earlier over-restrictive interpretation of `ACTIVE`: existing `CatalogService.updateProduct` explicitly sets `publishedAt` when a product is set to `ACTIVE`, and existing commerce flows use that as a published state for both canonical and merchant-owned products. `ACTIVE` therefore remains eligible for offers regardless of store ownership. Governed states `APPROVED` and `PUBLISHED` remain eligible for offer preparation/activation; buyer-facing offer and search projections are restricted to `ACTIVE`/`PUBLISHED`, excluding `APPROVED`.
- Buyer search now treats `ACTIVE` and `PUBLISHED` as buyer-visible in empty-query, exact SKU/barcode, full-text and count queries. Buyer offer projections use the narrower `ACTIVE`/`PUBLISHED` product predicate, while offer mutation compare-and-set statements use `ACTIVE`/`APPROVED`/`PUBLISHED`.
- Shipping PostgreSQL integration fixtures now seed OWNER memberships for store A and B after inserting those stores; store A2 is intentionally left unassigned and a same-organization non-member denial case is added. No production/staging data is modified.
- Updated remediation branch is pending exact-head CI; PR #340 and develop remain unmerged until required checks pass.


## 27 December 2026 — PR #340 staging release and main promotion

- PR #340 (`fix/browser-acceptance-p0-governance-offers-shipping-20261227`) was merged into `develop` at `8a6954c8e676107636adb1dc481b7b76cbbbcc30`. Its exact-head PR CI and the subsequent develop push CI run #52089014713 both completed SUCCESS; lint/typecheck/format, Flutter, Web/Admin tests, boundary lint, unit/coverage, integration/PostgreSQL, migration full-apply, contract/codegen, build, and container smoke checks passed. k6 was skipped by its main-only condition.
- Staging release workflow #52089014713 completed SUCCESS after the protected staging environment approval was granted. Database migration and RBAC seed completed; existing 91 permissions and 8 roles were preserved. Render service `scs-api-staging` is LIVE on exact develop SHA `8a6954c8e676107636adb1dc481b7b76cbbbcc30`, deploy `dep-dcoe7hec6qcc73fuafig`; deployed-SHA verification and `/v1/readyz` health-check verification passed. The previous staging runtime-login retirement step completed successfully.
- PR #339 (`develop` → `main`) was merged on 27 December 2026 at 10:38:30 UTC. Main merge commit: `cfdcf4795ffc8479ee9b3ef7149db412f5f1126a`. The `main` ref was re-read and verified at that SHA. Its Git tree is identical to the deployed develop SHA's tree (`3493508fb0c46a7466cfe06203c5eab5efe22a16)); the different commit IDs are due to the promotion merge commit, not a source-tree difference.
- Main push CI run #52096118601 was started on exact main SHA `cfdcf4795ffc8479ee9b3ef7149db412f5f1126a`. At the time this entry was first recorded, the workflow was still in progress; do not claim main CI passed until the run reaches a terminal SUCCESS conclusion. Lint & Typecheck, Flutter, Migration Full Apply, Web/Admin tests and Boundary Lint had passed; Unit/Coverage and Integration were still running.
- Vercel projects `scs-platform-web` and `scs-platform-admin` both produced READY production-target deployments from exact main SHA `cfdcf4795ffc8479ee9b3ef7149db412f5f1126a`. Their deployed root routes both returned HTTP 200. Web rendered its public marketplace home; Admin returned the unauthenticated authentication-check shell. This verifies entry-route availability, not authenticated workflow acceptance. Render staging uses the same Git tree as the Vercel main deployment.
- Browser acceptance remains **NOT ACCEPTED** pending a full authenticated Web/Admin browser retest on aligned source. Do not infer acceptance from CI or root-route 200s. The 19 catalog types remain DRAFT pending the product owner's publication decision; QA staging artifacts, including the active QA offer on a DRAFT product, remain pending controlled cleanup. KYC jurisdiction × legal-form × activity policy, import-row reconciliation (7,780 outcomes versus 9,761 rows; 1,981 discrepancy), Arabic/RTL, currency/minor-unit, KPI, search-facet, accessibility and other browser findings remain open. RLS review remains explicitly deferred.
- Staging configuration gaps: `CARRIER_CREDENTIALS_MASTER_KEY` is missing, so carrier credential encryption is disabled and carrier credential operations must remain disabled until an approved key is configured. P13 alerts remain log-only without a webhook. ClamAV host/port/engine/signature version and private network reachability remain unverified; keep malware finalization fail-closed. Generic business-event notification dispatch remains writer-only with its worker disabled. Do not enable workers or live provider operations as part of this release.
- No production database/API deployment was created. Render remains the staging API target; Vercel's `production` target label reflects the projects' configured main-branch deployment target, not authorization to launch production backend services. Preserve the release sequence: implementation → exact-head CI → develop merge → staging health-check completion → develop-to-main promotion → main CI.

- CORS acceptance caution: prior staging environment observations recorded that Render blocked requests from other origins. This was not re-tested by the root-route fetches above. A Web/Admin page returning HTTP 200 and the Render readiness health check passing do not prove browser-origin API calls work. During the authenticated browser retest, verify allowed origins and OPTIONS preflight from both deployed Vercel origins to the staging API; keep browser acceptance blocked until confirmed.

- CORS follow-up evidence: `apps/api/src/main.ts` configures CORS from comma-separated `API_CORS_ORIGINS`; `.env.example` defaults to localhost origins only. Render's service-level key listing confirms `API_CORS_ORIGINS` is set but deliberately does not disclose its value, and linked environment-group values are also hidden. The attempted OPTIONS probe from this execution environment could not resolve the Render hostname, so no preflight result was obtained. Do not assume the allowlist is correct; inspect its non-secret origin list in Render and verify preflight/browser requests from both deployed Vercel origins before accepting the browser report.


## 27 December 2026 — Main CI terminal result
- Correction/update to the release checkpoint above: main push CI run #52096118601 completed **SUCCESS** on exact promotion commit `cfdcf4795ffc8479ee9b3ef7149db412f5f1126a`. All mandatory jobs passed: Lint & Typecheck, Flutter analyze/test, Migration Full Apply, Unit Tests + Coverage Gates, Web & Admin App Tests, Boundary Lint (E6), Integration Tests, Build, Contract Spec & Codegen, and Container Build & Smoke Test. k6 and staging release were skipped as expected for a main push.
- The main source promotion is CI-verified. The later documentation-only PRs #341/#342 do not change application code; their resulting main/develop Git trees are identical. The Vercel Web/Admin deployments and Render staging API remain on the application-code tree validated by run #52096118601.


## 27 December 2026 — Staging CORS allowlist update
- Updated the Render `scs-api-staging` service-level `API_CORS_ORIGINS` variable to the exact comma-separated allowlist `https://scs-platform-web.vercel.app,https://scs-platform-admin.vercel.app`. No wildcard origin was added; no source code or production service changed.
- Render redeployed synchronized develop commit `b48068acff8ae6d814280b43f1eab66cec8eb6e3`; deploy `dep-dcof5i0ae00c73em1jf0` completed SUCCESS/LIVE at 2026-12-27 11:15:32 UTC. New instance `srv-daklr78ae00c73bstr50-2bg6c` started successfully and repeated `/v1/readyz` health checks returned HTTP 200.
- The external OPTIONS preflight could not be run from the current execution environment because DNS resolution for `scs-api-staging.onrender.com` failed. Therefore the saved allowlist and healthy deployment are confirmed, but CORS must still be validated by real browser requests from both canonical Web and Admin origins. Do not mark authenticated browser acceptance complete until that is done.
- `CARRIER_CREDENTIALS_MASTER_KEY` remains unset; carrier credential encryption and carrier credential operations remain disabled.


## 27 December 2026 — Live CORS and public-route smoke verification
- After the Render `API_CORS_ORIGINS` update, a short-lived Vercel-hosted Frankfurt sandbox sent real HTTP requests to `https://scs-api-staging.onrender.com`. For both `https://scs-platform-web.vercel.app` and `https://scs-platform-admin.vercel.app`, `OPTIONS /v1/readyz` with requested method POST and headers Authorization, Content-Type, Idempotency-Key and X-Device-Id returned HTTP 204; `Access-Control-Allow-Origin` matched the requesting origin exactly; credentials were enabled; allowed methods included GET/POST/PUT/PATCH/DELETE/OPTIONS; the response allow-header list included Content-Type, Authorization, Idempotency-Key, If-Match, X-Device-Id and x-device-trust.
- Negative-origin control: `Origin: https://evil.example` received no `Access-Control-Allow-Origin` header. The API still returns a normal CORS middleware preflight response, but a browser cannot grant the disallowed origin access. No wildcard origin is configured.
- Actual cross-origin `GET /v1/readyz` from both canonical app origins returned HTTP 200 with the correct matching `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`. Readiness JSON returned `status=ok`, with both PostgreSQL and Redis reported `up`.
- Read-only HTTP smoke checks returned HTTP 200 for Web `/`, `/search`, `/stores`, `/login`, `/auth/login`, `/merchant/register`; and Admin `/`, `/auth/login`, `/products`, `/product-types`. These verify page-shell delivery only; curl does not execute Next.js hydration or client-side authentication/role guards.
- `GET /v1/offers/nearby` without a bearer token returned the expected HTTP 401 authentication response. This does not exercise the authenticated service's deliberate HTTP 501 fail-closed behavior; do not count it as a nearby-offers runtime contract test.
- The test sandbox was stopped after the checks. No application code, staging business data, database state, provider, worker or production resource was changed by the tests.
- **Acceptance boundary:** CORS preflight and actual CORS GET are now verified for both canonical Vercel origins. The full browser acceptance report remains **NOT ACCEPTED** until an authenticated browser session exercises buyer, merchant and admin workflows, including Admin's client-side AuthGuard and permission checks. No user credentials/session token were available to this execution; do not manufacture credentials or claim authenticated coverage.
- At the time of this check, Render's latest staging deployment was `dep-dcog5e5ckfvc738juv70`, LIVE on documentation-only `develop` commit `a3281f7bb5050641ba0936ae2d1c54698666cc68`; the API application source tree remains unchanged from the CI-verified release. The CORS requests were made after that deployment.


## Latest continuation — 27 December 2026 (Issue #351 merchant pricing / buyer PDP currency)

- Dedicated branch `fix/merchant-pricing-buyer-pdp-currency-20261227` started from develop SHA `7b8065f7986f5356d44f372d56254572fbcf8570`. Scope follows Issue #351 restrictions: no live staging data changes, DB writes, migrations/seeds, payments/refunds, provider calls, worker activation, product-type publishing, QA artifact cleanup or RLS review.
- Merchant price-list and offer currency defaults derive from selected/persisted store currency while retaining the shared ISO currency selector. API-created price lists/offers inherit store currency only when currency is omitted; explicit currency remains honored; missing stores fail closed.
- Buyer PDP price resolution prefers an eligible active offer, uses its linked price-list tier only as a matching-list fallback when base price is absent, and exposes the price-list reference. JSON-LD uses the same resolved purchase amount/currency; cart-side price resolution remains authoritative.
- Focused web PDP-price and API store-currency regression tests added; browser acceptance register updated without changing its NOT ACCEPTED release verdict.
- **Verified branch / PR:** draft PR #352 targets `develop`; branch `fix/merchant-pricing-buyer-pdp-currency-20261227` latest code/test commit before this memory update is `d896f5d083fb863c8c5a966217bb98bb443ea00f`. PR is open and mergeable, but intentionally remains draft.
- **Exact-head CI:** run `52146258493` on `d896f5d083fb863c8c5a966217bb98bb443ea00f` completed SUCCESS. Lint & Typecheck, Mobile analyze/test, Web & Admin App Tests, Unit Tests + Coverage Gates, Boundary Lint (E6), Migration Full Apply, Integration Tests, Build, Contract Spec & Codegen, and Container Build & Smoke Test all succeeded. k6 Smoke Test and Trigger Staging Release were skipped by workflow conditions; do not report them as passed.
- **CI failure remediation:** the preceding run `52143810878` failed only because two stale assertions did not account for the newly projected nullable `priceListId`. Unit test projection now includes `priceListId`; integration assertion expects `priceListId: null`. Both corrected in `d896f5d...`, and all executed mandatory jobs pass on the exact head.
- **Staging status:** Render `scs-api-staging` (`srv-daklr78ae00c73bstr50`) is configured to track `develop`, has auto-deploy disabled, and its latest deployment `dep-dcoit8e8bjmc738u87ng` is LIVE on develop SHA `7b8065f7986f5356d44f372d56254572fbcf8570`. This is the pre-PR API build, not the Issue #351 API changes. The configured health-check path is `/v1/readyz`; a direct fetch from this execution environment could not access the Render hostname. Existing prior project-memory evidence records successful readiness/CORS checks on the earlier staging deployment; do not imply the new Issue #351 API code is deployed or validated.
- **Vercel:** both Web/Admin preview builds succeeded in the earlier exact-head run; later Vercel notifications showed both deployment attempts SKIPPED because no files changed for either project on that docs/API-only follow-up. This is expected monorepo behavior, not a frontend deployment failure.
- **Next action:** complete the staging release-health gate using an approved runtime path; then, because Render auto-deploy is disabled and the service tracks `develop`, plan a manual staging deploy after the approved develop integration and validate `/v1/readyz` plus the relevant pricing API behavior. Keep PR #352 draft/unmerged until its release gate is satisfied. Do not promote to `main`, mutate staging business data, run migrations/seeds, or review RLS as part of this issue.


## 27 December 2026 — Issue #351 merged through develop, staging and main

- **Issue #351 / PR #352:** merchant pricing currency defaults and buyer PDP active-offer pricing were merged into `develop` by merge commit `42a9b6dc289cb13e5c8ba8c237a4093096751a01`. The PR source head was `f459aecad6a7c76fdafc82d211b9ece77087b523`. Exact-head PR CI run #52148506882 completed SUCCESS; all 10 executed mandatory jobs passed. k6 Smoke Test and Trigger Staging Release were skipped by workflow conditions and must not be described as passed.
- **Staging release:** Render `scs-api-staging` (`srv-daklr78ae00c73bstr50`) was manually deployed because auto-deploy is disabled and the service tracks `develop`. Deployment `dep-dconj3uk1f9s73ca5ae0` is LIVE on exact develop merge commit `42a9b6dc289cb13e5c8ba8c237a4093096751a01`. The new instance repeatedly returned HTTP 200 for Render's `/v1/readyz` checks (about 24–25 ms); DatabaseModule and RedisModule initialized. No application error-level logs were observed in the inspected new-instance window. No staging business records were changed and no migrations/seeds were run.
- **Main promotion:** PR #353 (`develop` → `main`) was merged with a merge commit, preserving both branch histories. Main merge commit: `211b0fb98a53f185d33f5b7063ade543821764cb`. GitHub comparison immediately after merge showed main 13 commits ahead of develop and 0 behind, with no file differences; the 12 commits that were unique to main were preserved.
- **Vercel:** `scs-platform-web` and `scs-platform-admin` both reached READY on main commit `211b0fb98a53f185d33f5b7063ade543821764cb`. The deployments have Vercel target metadata `production`, which is the configured Vercel target; this does not mean a production backend/database was launched. Render remains the staging API service.
- **Post-merge CI is still running at this checkpoint:** main push run #52169969397 is IN PROGRESS; Lint & Typecheck and Mobile analyze/test have succeeded, while Web/Admin Tests, Unit/Coverage, Migration Full Apply and Integration Tests were still running. Develop push run #52169328668 and PR #353 run #52169414637 were also still in progress for Unit/Coverage and Integration Tests when last checked. Do not report these runs as green until they reach terminal SUCCESS. The source tree itself is covered by the successful exact-head PR #352 run above.
- **Acceptance boundary:** browser acceptance remains NOT ACCEPTED until an authenticated browser session verifies buyer, merchant and admin workflows, including authorization and permission checks. The Vercel deployment READY states and API readiness 200s are not substitutes for authenticated browser acceptance. No user credentials/session token were available in this execution.
- **Restrictions preserved:** no live staging business-data mutation, DB write, migration/seed, payment/refund, provider call, worker activation, product-type publication, QA artifact cleanup or RLS review. No production backend/database action was performed.
- **Next:** finish monitoring main CI run #52169969397 and verify all required jobs. Keep the browser acceptance verdict NOT ACCEPTED until the authenticated browser retest. This memory checkpoint is committed to main only; synchronize the documentation-only checkpoint back to develop before the next develop-based feature branch, without changing application source.


## 28 December 2026 — Issue #351 completion and main CI verification

- Issue #351 (merchant pricing currency defaults and buyer PDP active-offer pricing) is CLOSED as completed after the develop integration, staging release, main promotion and post-merge CI verification.
- Main promotion commit remains `211b0fb98a53f185d33f5b7063ade543821764cb`. Main push workflow run #52169969397 completed SUCCESS; all 10 executed jobs passed: Lint & Typecheck, Mobile analyze/test, Web & Admin App Tests, Boundary Lint (E6), Unit Tests + Coverage Gates, Migration Full Apply, Integration Tests, Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 Smoke Test and Trigger Staging Release were skipped by workflow conditions.
- Combined commit status reports both Vercel Web and Admin checks successful. Their deployments remain READY on main commit `211b0fb...`; Render staging remains LIVE on develop merge commit `42a9b6dc289cb13e5c8ba8c237a4093096751a01` with repeated `/v1/readyz` HTTP 200 checks. Do not imply Render was redeployed to main.
- PR #352 merged Issue #351 into develop at `42a9b6dc289cb13e5c8ba8c237a4093096751a01`; PR #353 promoted develop to main at `211b0fb98a53f185d33f5b7063ade543821764cb`. Branch histories remain preserved.
- Current compare shows `main` is 14 commits ahead of `develop`, 0 behind, and the sole file difference is this project-memory checkpoint (`project-memory/START-HERE.md`, 12 lines added). Application source trees are identical. Backport this documentation checkpoint to develop before creating the next develop-based feature branch; do not redeploy staging for documentation-only synchronization.
- Browser acceptance remains **NOT ACCEPTED** until the local authenticated browser retest covers buyer, merchant and admin workflows, including role/permission enforcement. CI, Vercel READY, API readiness and CORS checks do not replace authenticated browser acceptance.
- Safety boundaries remain: no staging business-data mutation, migrations/seeds, payments/refunds, provider calls, worker activation, product-type publishing, QA artifact cleanup or RLS review. No production backend/database was launched. Keep RLS deferred as previously directed.

**Next:** backport this memory-only checkpoint to develop, then continue with the outstanding authenticated browser acceptance report and remaining release-readiness findings. Do not create another application feature branch until the browser findings are reconciled and the develop/main memory checkpoint is synchronized.


## 28 December 2026 — staging OTP, worker and deployment-safety recheck (read-only)

- **Scope:** inspected current `develop` source, Render service configuration, service-level environment-variable names (values not retrieved), deployment events, and application logs. No database connection/query, SQL, staging record mutation, restart, deploy, OTP send, provider call, worker activation, or secret/config change was performed. RLS/grant/policy review remains explicitly deferred by the user; do not begin it as part of this continuation.
- **Current Render service:** `scs-api-staging` (`srv-daklr78ae00c73bstr50`) is the only service returned by the connected Render account; there are no Render `background_worker` or `cron_job` resources. It tracks `develop`, auto-deploy is disabled, and its configured start command is `pnpm --filter @scs/api start:prod`. The API package's `start:prod` script is `node dist/main`; it does not run migrations or seeds at process startup. The latest deployment `dep-dcoo3oqvcj2c7394o1k0` is LIVE on exact develop SHA `42a9b6dc289cb13e5c8ba8c237a4093096751a01`.
- **Migration/release correction:** the current `.github/workflows/release.yml` is the mutating release path: it runs `db:migrate`, then `db:seed` (RBAC seed), verifies the migration ledger, and only then deploys the exact selected SHA and checks health. Do not dispatch this workflow for a log/security audit. This resolves the earlier uncertainty in the 25-Nov audit: the currently configured Render start command itself does not run migrations/seeds.
- **OTP logging source status:** current deployed source `apps/api/src/modules/notifications/otp-delivery.service.ts` logs only the channel/retryability for delivery outcomes and a bounded error class for thrown provider exceptions. It does not log raw provider exception messages, request subject/recipient, provider `errorReason`, or provider message IDs. `main.ts` redacts the entire request body plus OTP/code/password/token/secret/API-key paths. Regression tests `otp-delivery-log-redaction.spec.ts` and `otp-redaction.spec.ts` are present in the deployed source tree and are covered by the successful post-merge CI run #52169969397 on main (all 10 executed jobs passed). The source fix is therefore integrated and deployed to staging on SHA `42a9b6d...`.
- **OTP runtime evidence limit:** a read-only Render log search for `OTP delivery failed` and `Unexpected error during OTP delivery` returned no matching entries in the 27-Dec sample. This is not proof that an OTP delivery was exercised, nor proof that historical logs contain no exposed codes. No OTP was sent during this audit. Keep runtime verification pending until a controlled synthetic test is separately authorized; never print or retain a code in the verification report.
- **Always-on in-process workers confirmed:** because the modules are imported by `AppModule`, these workers run inside the single API web service, not in a separate Render worker process. Render logs show `AutoCompleteWorker` registered (30-second startup delay; default 60-second polling) and `ShippingCarrierWorker` registered (8-second delay; 5-second polling). Neither has a general environment enable gate in its current implementation. Both can perform business/provider-facing work when eligible records/events exist. No `Auto-completed order`/processed-order or `Processing carrier event` messages were found in the sampled 27-Dec logs.
- **Other active pollers:** `CarrierTrackingPoller` and `CarrierReconciliationService` are also registered without a global enable gate. Sampled logs show tracking cycles claiming 0 shipments and reconciliation/cancel cycles claiming 0 candidates. These pollers can invoke carrier providers if eligible shipment records exist; no provider operation was initiated by this audit.
- **Workers explicitly disabled / log-only:** `ReturnExpirationWorker` logs disabled because `P13_WORKER_ENABLED` is not set; `OutboxDispatcher` explicitly disables generic polling and leaves non-carrier events PENDING; `P13MonitorService` runs in log-only mode. Render logs also confirm disabled states for `MerchantDocumentCleanupWorker`, `MerchantVerificationNotificationWorker`, `CarrierLabelCleanupWorker`, `PaymentExpiryWorker`, and `PaymentProofCleanupWorker`. Do not enable these workers without a separately reviewed rollout and approved data/retention/provider plan.
- **Staging workflow gate:** do not run authenticated business workflows or treat staging as worker-isolated until the unconditionally registered auto-complete and carrier workers have explicit, environment-appropriate gates (or are isolated into a separately controlled worker process). This is now the next source-remediation item; do not enable any worker or alter Render environment variables as part of the audit.
- **Other existing blockers:** `CARRIER_CREDENTIALS_MASTER_KEY` remains absent from the service-level variable-name inventory; keep carrier credential encryption and credential operations disabled until an approved key is provisioned. The service-level key inventory omits values and linked environment-group keys; no secret values were retrieved.
- **Acceptance:** browser acceptance remains NOT ACCEPTED pending authenticated buyer, merchant and admin browser testing. The code CI and read-only operational evidence above do not replace that gate. Keep the RLS review deferred.

**Next:** implement and test explicit default-off staging gates for the unconditionally registered auto-complete and carrier workers as a source-only change, then obtain exact-head CI. Do not merge/deploy that change or run the release workflow until the worker behavior and staging release implications are reviewed; keep the current staging service untouched.


## 28 December 2026 — PR #354 scheduled worker opt-in gates merged to develop

- PR #354 (`fix(api): gate scheduled order and carrier workers behind explicit opt-in`) was merged into `develop` with a merge commit, preserving branch history. Merge commit: `0644b5bb13a36190a0bf53ae1221115802b77d02`; exact reviewed PR head: `44003da4cfa31e53c0589b523d29da80cf4b6309`.
- Exact-head GitHub Actions run `52178272010` completed SUCCESS. All executed jobs passed: Lint & Typecheck, Mobile analyze/test, Integration Tests, Migration Full Apply (disposable CI PostgreSQL only), Web & Admin App Tests, Boundary Lint (E6), Unit Tests + Coverage Gates, Container Build & Smoke Test, Build, and Contract Spec & Codegen. k6 Smoke Test and Trigger Staging Release were skipped; do not describe them as passed.
- The change adds strict fail-closed parsing: only a trimmed case-insensitive literal `true` enables scheduled execution. Four opt-in flags gate lifecycle timers: `AUTO_COMPLETE_WORKER_ENABLED`, `SHIPPING_CARRIER_WORKER_ENABLED`, `CARRIER_TRACKING_POLLER_ENABLED`, and `CARRIER_RECONCILIATION_WORKER_ENABLED`. Missing, blank or false values leave all these scheduled loops off. Environment templates set all four to false; enabled cadence/startup behavior remains unchanged.
- Scope includes the worker runtime helper, lifecycle guards/tests, environment templates and rollout documentation. Manual/admin recovery paths and generic OutboxDispatcher/P13 behavior are unchanged. Carrier credentials remain unavailable; do not enable carrier operations without a separate reviewed credential/provider plan.
- **Deployment status:** no Render variables were changed and no deployment/restart has yet been triggered for this merge. Render `scs-api-staging` (`srv-daklr78ae00c73bstr50`) tracks `develop` with auto-deploy disabled. The next operational step is a manual staging deploy of this exact develop integration, not the migration/seed release workflow. The API start command runs `node dist/main`; migrations/RBAC seed are a separate release workflow and must not be run for this worker-gate deployment.
- No database query/write, migration/seed, RLS/grant change, OTP send, carrier/provider call, worker opt-in or production backend/database action was performed. RLS review remains deferred.
- **Acceptance:** authenticated browser acceptance remains NOT ACCEPTED until the local agent's authenticated buyer, merchant and admin workflows and authorization/permission checks are completed. CI and API readiness do not substitute for that browser evidence.

**Next:** manually deploy the merged `develop` revision to Render staging without running the release workflow; verify the exact deployed SHA, `/v1/readyz` and all four disabled-worker startup messages. Only after that gate should `develop` be promoted to `main`.

## 28 December 2026 — PR #354 worker gates deployed and verified on staging

- Render deployment `dep-dcop20vb9u1s73fkr790` completed **LIVE** on exact develop commit `ec9b8c25a6d0f8e2ab0b4d641531f8f84c350895`. Build completed successfully; API started with the configured `pnpm --filter @scs/api start:prod` command. New instance: `srv-daklr78ae00c73bstr50-t5dlz`.
- Render health checks on the new instance returned HTTP 200 for `GET /v1/readyz` (observed 23–28 ms). Application bootstrap initialized DatabaseModule and RedisModule. The root path returned HTTP 404, as expected for this API-only service; it is not a readiness failure.
- Read-only startup log inspection on the new instance confirmed all four scheduled workers emitted their disabled warnings: `AutoCompleteWorker` / `AUTO_COMPLETE_WORKER_ENABLED`, `ShippingCarrierWorker` / `SHIPPING_CARRIER_WORKER_ENABLED`, `CarrierReconciliationService` / `CARRIER_RECONCILIATION_WORKER_ENABLED`, and `CarrierTrackingPoller` / `CARRIER_TRACKING_POLLER_ENABLED`. No opt-in was set. Carrier credential master key remains absent, and carrier provider operations remain disabled.
- No Render environment variables were changed. No migration/seed release workflow, SQL/database write, staging business-data mutation, OTP send, carrier/provider call, worker activation, or production backend/database deployment occurred. This was a normal application deploy only.
- The develop-to-main promotion PR #355 is open; it must pass exact-head CI and remain unmerged until all required jobs are green. Preserve main-only project-memory entries when resolving any GitHub mergeability issue.

**Next:** complete exact-head validation for PR #355, resolve any GitHub mergeability issue without dropping either branch's project-memory entries, then merge develop-to-main with a merge commit. Keep authenticated browser acceptance NOT ACCEPTED and RLS review deferred.
- Promotion CI note: the initial PR #355 head inherited a documentation commit marked `[skip ci]`, so no pull-request Actions run was created for that head. This checkpoint is intentionally committed without CI suppression to trigger consolidated exact-head validation; no application source changed after PR #354.


## 28 December 2026 — PR #357 merged; main frontends deployed

- Correction/supersession of the earlier pending-promotion notes: PR #357 is **MERGED** to `main` using a merge commit. Merge commit: `c967fb489ba98af76317658fd2c4aec840f89c5a`; it preserves the previous `main` commit `218c31e424fc6141858ab1331d8612f882e9bd02` and verified promotion head `15513ffa3f81ddcb896e63927c46e2cb77f28f0e` as its parents. Main and develop now share the same worker-gate source tree.
- PR #357 exact-head Actions run `52181994123` completed **SUCCESS**. All required jobs passed: lint/typecheck, mobile, migration full-apply validation in CI, web/admin tests, API unit/coverage, boundary lint, API integration, contract spec/codegen, build, and container build/smoke. The optional k6 smoke and `Trigger Staging Release` jobs were skipped; do not run the release workflow.
- Vercel production deployments for both `scs-platform-web` and `scs-platform-admin` are **READY** on exact main commit `c967fb489ba98af76317658fd2c4aec840f89c5a`. Deployment IDs: web `dpl_AtptfRubgEr8nD9hhiFpQGWRBPN5`; admin `dpl_2aovjZF7FSPo2RTbkPdjmMWY4rNw`.
- Render remains staging-only on develop commit `ec9b8c25a6d0f8e2ab0b4d641531f8f84c350895`; the four scheduled workers were confirmed disabled in startup logs. No production API/database was launched. No Render environment changes, DB writes, migrations/seeds outside isolated CI, RLS/grant changes, OTP sends, or provider calls were made.
- The main-branch push workflow `52186297272` is still running (last observed: lint/typecheck and mobile analysis/test). This does not change the successful exact-head PR validation or the READY Vercel deployments; record its terminal result when available.
- Authenticated browser acceptance remains **NOT ACCEPTED** until the local agent completes authenticated buyer, merchant, admin, and authorization/permission workflows with evidence. RLS review remains deferred by explicit project decision.

**Next:** monitor main push workflow `52186297272` to completion, then coordinate the outstanding authenticated browser acceptance with the local agent. Do not deploy a production API/database or run release migrations/seeds without a separate reviewed production plan.

## 28 December 2026 — PR #358 Admin analytics KPI corrections merged and staging verified

- PR #358 (`fix(admin): correct analytics totals and activation funnel`) was merged into `develop` with merge commit `3f7efe722fd804c336c9b38ed554243b4cae637e`; exact reviewed PR head `79d264e932744ee98a38a5d396470ecac3755cbe`.
- Exact-head GitHub Actions run `52187466119` completed SUCCESS. All 10 executed jobs passed: Lint & Typecheck, Mobile analyze/test, Boundary Lint, Web & Admin App Tests, Integration Tests, Unit Tests + Coverage Gates, Migration Full Apply (disposable CI PostgreSQL only), Container Build & Smoke Test, Contract Spec & Codegen, and Build. k6 and Trigger Staging Release were skipped.
- Analytics event counts now correctly normalize PostgreSQL bigint/string counts before aggregation, sorting, charting and display; regression coverage confirms `6 + 2 + 1 = 9`, not `0126`.
- The all-time activation funnel now uses one consistent wholesaler-organization population. Subsequent stages require active/verified organizations and stores; catalog readiness requires 20 non-deleted buyer-visible products; first/repeat stages require one/three distinct completed master orders.
- Render staging deployment `dep-dcoqc4tckfvc739ihd0g` is **LIVE** on `7bb14d7b719f547b902ac24f2736181a96e5a842` (the develop checkpoint commit). Build and API startup succeeded; the new instance returned HTTP 200 from `/v1/readyz`. All four scheduled worker gates logged disabled: `AUTO_COMPLETE_WORKER_ENABLED`, `SHIPPING_CARRIER_WORKER_ENABLED`, `CARRIER_TRACKING_POLLER_ENABLED`, and `CARRIER_RECONCILIATION_WORKER_ENABLED`.
- The Render deploy used the normal application deployment path; no migration/seed release workflow, staging business-data mutation, environment-variable change, OTP send, payment/provider operation, or RLS/grant/policy change occurred. RLS review remains deferred.
- PR #359 is the develop-to-main promotion for the verified KPI changes. The only divergence identified between main and develop is the project-memory file; main contains the PR #357 deployment checkpoint while develop contains the PR #358 checkpoint. Resolve this documentation-only divergence with a history-preserving merge, retaining both entries, then run exact-head promotion CI before merging PR #359. Vercel preview checks reported free-plan build-rate-limit failures; these are external deployment-capacity failures, not GitHub Actions test failures.
- Authenticated browser acceptance remains **NOT ACCEPTED** until the local agent completes authenticated buyer, merchant, admin and authorization/permission workflows with evidence. No production backend/database was launched.

**Next:** preserve both branches' project-memory entries in a two-parent merge, validate the resulting PR #359 head, and promote the staging-verified revision to main only after required checks pass. Keep browser acceptance pending and RLS review deferred.

## 28 December 2026 — develop/main history synchronization for PR #359

- Main-only project-memory checkpoint from PR #357 and the PR #358 develop checkpoint have been reconciled in one history-preserving two-parent merge commit: `74df32b69961de8a4f7a252270e4293a4b075459` (first parent previous develop `7bb14d7b719f547b902ac24f2736181a96e5a842`, second parent previous main `debeceff66a021ad66c1ff9b71085c2503fb3bdf`). The merged memory retains both branches' entries.
- GitHub compare now reports develop 6 commits ahead of main and 0 behind; the only file differences are the Admin KPI implementation/tests and this consolidated project-memory update. PR #359 is mergeable after the sync.
- Render staging remains LIVE on the previously verified application tree; this follow-up is documentation-only and does not require another staging deploy.
- Exact-head promotion CI for PR #359 must be observed before merging. Vercel preview statuses continue to report free-plan build-rate-limit failures; treat these as external capacity limits, not application test results.

**Next:** complete PR #359 exact-head CI, merge develop into main with a merge commit, then verify Vercel deployment status. Authenticated browser acceptance remains pending; RLS review remains deferred.


## 28 December 2026 — Arabic-first localization foundation integrated to develop

- PR #362 merged with history-preserving merge commit `385bdc4a15648194a1ee8ac2f91bf78a2372e3d0`; exact PR head `5c45ceed8f0509df16d6508f60c739bf440b93f5`; CI run `52279281561` passed all 10 mandatory jobs. The two Next.js apps now negotiate `/ar` and `/en` routes through middleware rewrites, set server-rendered document direction, persist guest cookie choice, and normalize paths before route authorization/navigation checks.
- PR #363 merged with merge commit `685115c25459cec37d543c1c8a43c81893f13471`; exact PR head `b8decd6228f6d14ea5be97b35e3ad71188b344d9`; CI run `52279160945` passed all 10 mandatory jobs. The API allows only `ar|en`, both phone/email account creation paths use Arabic default, and migration `0086` changes the DB column default only for future inserts. The Buyer account preference update includes locale only when explicitly changed. No existing locale values are backfilled.
- PR #364 merged with merge commit `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`; exact PR head `19900b8e6eb17b69092899533904d4e73c402bc9`; CI run `52279407898` passed all 10 mandatory jobs. Flutter `MaterialApp.router` now uses generated ARB localization delegates and a Riverpod/SharedPreferences locale controller; the app defaults to Arabic and switches direction with the locale. This is the foundation only; all mobile screens still need translation.
- The three PR-level runs each passed all mandatory jobs; k6 and Trigger Staging Release were skipped by workflow conditions. Consolidated develop push run `52284610195` on the merged head was pending at the checkpoint and must be checked before declaring the integrated branch green.
- PR #365 is the follow-up to persist shell switcher selections to authenticated profiles, while guests remain cookie-only. Its tests cover guest persistence, authenticated API persistence and fail-closed error handling. Exact-head CI is pending.
- No Render deploy, staging migration, database write/backfill, seed, OTP send, external provider/payment/shipping/notification call, worker activation, production API/database launch or RLS/grant/policy change occurred. Keep RLS review deferred and browser acceptance NOT ACCEPTED.

**Next:** finish exact-head CI for PR #365 and record the consolidated develop push result; merge #365 when green. Then implement the Buyer/Merchant/Admin translation catalogs and shell/page coverage, complete bilingual catalog display/import/search and notification localization, and translate the remaining Flutter screens. Keep all localization work on develop until complete acceptance; do not promote to main or deploy staging yet.


# Verified continuation — 31 December 2026 (PR #414 merged; Merchant Store Profile localization in PR #415)

## Verified GitHub state
- Repository: `nabeel2323/scs-platform`.
- PR #414 — Flutter Merchant Product Editor Arabic/English localization — merged into `develop` at `c02b116f80072fd1ede44a622af7e74dfb722bfe`.
- PR #414 exact-head GitHub Actions CI run #52864933011 completed successfully. Mobile (Flutter analyze/full test), Lint & Typecheck, Unit Tests + Coverage Gates, Integration Tests, Migration Full Apply, Boundary Lint, Web & Admin App Tests, Container Build & Smoke Test, Contract Spec & Codegen and Build all passed. k6 Smoke Test and Trigger Staging Release were skipped.
- PR #414 Vercel preview status included a free-plan daily deployment quota failure for the web preview; the Admin preview had a READY deployment. This is a preview-hosting limit, not a failed required GitHub Actions CI job.
- PR #415 — Flutter Merchant Store Profile localization — is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/415.
- PR #415 branch: `feat/flutter-merchant-store-profile-arabic-20261231`; exact head at this checkpoint: `1445e07c517021b14a857c3d852cc00ca8cd435e`; base SHA: `c02b116f80072fd1ede44a622af7e74dfb722bfe`.
- PR #415 exact-head CI had not yet appeared in the GitHub Actions workflow-run lookup after implementation and regression-test corrections. The branch reports no GitHub Actions run or commit status for head `1445e07c517021b14a857c3d852cc00ca8cd435e`; Vercel preview checks are blocked by the provider's daily free-plan deployment quota. Do not merge until exact-head CI runs and every required job succeeds.
- Vercel preview checks for PR #415 reported the same daily deployment quota failure; do not treat that as authenticated browser acceptance.
- No staging/production release, business-data write, provider/OTP call, worker activation, database migration, RLS/grant/role/policy change or operational environment change was performed.

## PR #414 — completed Product Editor localization
- Localized Flutter Merchant Product Editor in Arabic and English, including product create/edit fields, category/brand selectors, variants, media actions, feedback and validation/recovery messages.
- Added editable Arabic product title and description alongside English content; Product model now parses `descriptionAr`; existing API methods carry `titleAr` and `descriptionAr` without changing the API contract.
- Added Arabic variant title input through the existing `createVariant` API field and bilingual widget/model tests.
- Preserved `merchant:products:write`, existing payloads, and canonical English/Arabic content fields. No database or backend changes.

## PR #415 — current Store Profile implementation
- Localizes Flutter Store Profile and warehouse-management UI in Arabic and English: refresh/loading/recovery/no-store states, profile fields, currency/locale labels, timezone/city hints, read-only permission guidance, save feedback, warehouse list and add-warehouse dialog.
- Adds matching ARB entries and typed placeholders; reuses existing generic warehouse loading/recovery keys where semantics match.
- Adds bilingual widget coverage for populated/read-only store profile, no-store state and warehouse dialog.
- Preserves `merchant:stores:write`, organization scoping, canonical store/currency/locale values, and existing store/warehouse API payloads. No backend/API/database/business-data changes.

## Exact next actions
1. Obtain and inspect exact-head CI for PR #415 at `1445e07c517021b14a857c3d852cc00ca8cd435e`. If CI reports failures, fix source/tests/ARB together and verify a new run on the updated exact head.
2. Merge PR #415 into `develop` only after every required exact-head GitHub Actions job passes; then verify PR merged state, merge SHA, updated develop head and integrated develop CI.
3. Continue the next unfinished Flutter localization surface after inspecting its existing source, providers, permissions, recovery behavior and tests. Preserve Arabic-default/English-supported locale behavior and canonical business values.
4. Complete authenticated Arabic/English browser and mobile acceptance, including RTL shell geometry; preview deployment failures due quota do not satisfy this gate.
5. Keep `main` unchanged until broader localization and acceptance gates are complete. No staging or production deployment.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved locale preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, carrier/provider action, OTP/provider call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.


# Verified continuation — 31 December 2026 (PR #415 CI failure diagnosed and corrected)

## Repository and CI checkpoint
- Repository: `nabeel2323/scs-platform`.
- PR #414 remains verified merged to `develop` at `c02b116f80072fd1ede44a622af7e74dfb722bfe`; integrated develop push CI #52868270130 completed successfully.
- PR #415 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/415. Feature branch: `feat/flutter-merchant-store-profile-arabic-20261231`.
- PR #415 current head: `9d7b41e30f0bd93f889b3a919aa3cf48fde85cb1`; mergeable true; not merged.
- Exact-head CI run #52868598798 was for the previous head `07b51ad3e8e7161ac8827f59d1b1c2855640448b` and failed only in Mobile analysis. All other required jobs passed; k6 and Trigger Staging Release were skipped.
- Failure diagnosis from the actual analyzer log: `AppLocalizations.warehousesTitle` was referenced but absent from both ARB catalogs. Added the missing `warehousesTitle` key to English (`Warehouses`) and Arabic (`المستودعات`) catalogs. Verified both keys exist on the current feature branch.
- At the latest check, GitHub Actions had not yet listed a workflow run for the corrected exact head `9d7b41e30f0bd93f889b3a919aa3cf48fde85cb1`. Do not treat the earlier failed run as current-head validation and do not merge until exact-head CI is green.
- Vercel Admin/Web preview checks fail because the connected Vercel account hit its daily deployment quota. This is not a GitHub Actions CI result or authenticated browser acceptance.
- Current main head previously verified at `9416651fbaa99d7e18834197789c452e18f7502e`; keep main unchanged. PR #415 base is `c02b116f80072fd1ede44a622af7e74dfb722bfe`.

## PR #415 implementation status
- Flutter Merchant Store Profile UI is localized in Arabic and English: profile fields, store identity, locale/currency labels, timezone/city hints, read-only permission guidance, save feedback, warehouse section/list, refresh/recovery states, and add-warehouse dialog.
- Matching ARB messages and typed placeholders are present; the missing warehouse section heading has now been added to both catalogs.
- Bilingual widget tests cover read-only profile content, warehouse empty state, no-store state and warehouse creation dialog.
- Permission checks, organization scoping, canonical currency/locale values, store/warehouse API payloads and last-successful-data recovery behavior are preserved.
- No backend/API, schema, database, provider, staging, production or business-data changes.

## Uploaded Advanced UX Enhancement Prompt / security audit context
- The uploaded note reports read-only Supabase findings: 111/111 public tables have RLS disabled; no public-schema SECURITY DEFINER functions; anon/authenticated do not have BYPASSRLS; and an earlier advisor snapshot reported 55 unindexed foreign keys.
- The authoritative project audit file `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` contains a later 30 Dec inventory (119 tables and 61 unindexed FKs) and documents broad server-side runtime-role CRUD with application-layer authorization. Treat counts as dated snapshots, not interchangeable current measurements.
- No SQL, grants, RLS, roles, policies, service configuration, logs containing OTPs, worker flags, provider calls, business data, restarts or deployments were changed. RLS/grant review remains deferred and separately authorized only.

## Exact next actions
1. Check GitHub Actions for the corrected PR #415 head `9d7b41e30f0bd93f889b3a919aa3cf48fde85cb1`. If no run appears, create a harmless documentation checkpoint commit on the same PR branch to prompt CI, then verify the resulting run is for the new exact head.
2. If Mobile analysis/tests fail, inspect job logs, fix the source/ARB/test issue, and recheck the new exact head. Do not rerun or claim success against the stale head.
3. Merge PR #415 into `develop` only after all required exact-head GitHub Actions jobs pass; verify merge SHA, updated develop head and integrated develop CI.
4. Continue the next unfinished Flutter localization surface after inspecting existing code/tests; preserve Arabic-default/English-supported behavior and canonical business content.
5. Complete authenticated Arabic/English mobile and browser acceptance, including RTL sidebar/content geometry. Vercel quota failure is not acceptance.
6. Keep `main` unchanged until broad localization and acceptance gates are complete. No staging/production release or security/database remediation without separately reviewed authorization.

## Binding decisions and restrictions
- Arabic default; supported locales exactly `ar|en`. Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual Arabic/English.
- Arabic RTL and English LTR. Respect explicit URL locale and saved preference; do not infer from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- No staging/production deployment, provider/OTP call, business-data write, worker activation, RLS/grant/role/policy change, database remediation or staging cleanup without separate reviewed authorization.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work. Preserve operational permission, evidence, confirmation and recovery guards.


## Continuation checkpoint — 2026-12-31 (PR #416 CI correction)
- Repository: `nabeel2323/scs-platform`; branch: `feat/flutter-merchant-registration-arabic-20261231`; PR #416 targets `develop`.
- Latest implementation commit: `8181048b42983089587010bcdc490155df3a5918` (`fix(mobile): resolve localized registration success snackbar`).
- The first exact-head CI run exposed one Dart compile error: a `const SnackBar` contained a localized, non-constant `Text`. Removed the invalid `const`; this is a compile-only UI correction and does not change registration behavior or payloads.
- Previous CI run `52939994114` is failed and applies to the prior head; it does not validate the correction. Trigger and inspect a new run for the exact current head `8181048b42983089587010bcdc490155df3a5918`. Merge only after every required job passes.
- PR #416 still contains the five-step Arabic/English merchant registration localization and bilingual widget test. No backend, API, database, permission, or business-data operations were introduced.
- After PR #416 is merged and verified, the next implementation slice is Flutter Merchant Offer Create and Offer Detail localization, following an inspection of existing widgets/tests. Then complete remaining merchant shell localization.
- Acceptance blocker remains: authenticated visual verification of Arabic RTL sidebar/content-panel geometry in both apps; the reported hidden content area is not yet proven fixed. Keep `main` unchanged. No staging/production deployment or security/database remediation.


## CI head correction — 2026-12-31
The four project-memory updates themselves advanced the PR branch after the code fix. Therefore the required CI target is the final branch head after these documentation commits, not the implementation-only commit listed above. Current PR head observed immediately before this note: `eb06d8ab0416963e74b5104a3d336965aea61bf4`. Re-fetch PR #416 and use its returned `head_sha` as the authoritative exact-head target before accepting CI. Do not merge on results for an earlier SHA.


## Latest continuation — 2026-12-31 (PR #416 test correction)
- Verified PR #416 remains open against `develop`; current feature branch is `feat/flutter-merchant-registration-arabic-20261231`.
- CI run `52944802223` completed with all non-mobile required jobs successful, but Mobile tests failed: 304 passed and one failed. The failure was a contradictory assertion in `mobile/test/merchant_registration_localization_test.dart`: the English locale correctly rendered `Merchant Registration`, then the test unconditionally expected that same text to be absent. Arabic and English locale title assertions were already present. Removed only the contradictory final assertion; no production registration behavior changed.
- Fix commit: `ae108901f8a828497bcd6c1efe97cc34ad28d76a`. The previous run is not a passing validation. Update these documents and then trigger a fresh CI run for the final exact branch head. Merge PR #416 only after all required jobs pass.
- Next implementation after PR #416: inspect and localize Flutter Merchant Offer Create and Offer Detail, with bilingual widget tests; next remaining merchant shell strings. The Arabic RTL sidebar/content-panel overlap in both apps remains an authenticated visual-acceptance blocker.
- Keep `main` unchanged; no staging/production deployment, database/security changes, provider calls, worker activation, or business-data writes.


# Promotion checkpoint — 31 December 2026 (develop → main blocked)

- Verified develop head before documentation checkpoint: `995fa91aeaafb6b99c849bba1ecd25cff6fc65f6`; integrated push CI run `52956282189` completed successfully with all required jobs passing; k6 and staging release were skipped.
- Verified main head: `9416651fbaa99d7e18834197789c452e18f7502e`.
- Branches diverged from merge base `165b0ea242e3c63d1fdd7d993b0ed0b287616490`: develop is 73 commits ahead and main is 9 commits ahead.
- Promotion PR #418 is open: https://github.com/nabeel2323/scs-platform/pull/418. GitHub reports merge conflicts; attempted merge was rejected with HTTP 405 (“Pull Request has merge conflicts”). No merge occurred and neither branch was force-updated.
- Preserve main-only shipment/carrier localization and RTL shell changes while resolving conflicts; do not overwrite either branch. Exact next action: resolve PR #418 conflicts in a dedicated merge branch/PR, run exact-head CI, merge only after required checks pass, then verify main head and integrated main CI.
- PR #417 remains open against develop at `26de5f8d800f813c12812cbabc2e3602feb17291`. Exact-head CI `52956596372` failed Flutter analysis with two invalid-constant errors in `mobile/lib/screens/merchant/offer_create_screen.dart` (lines 469 and 630); other required jobs passed. PR #417 is not included in the current promotion.
- Until PR #418 is resolved and merged, the local agent should test the verified develop version rather than assume main contains it. No deployment, staging writes, provider/OTP calls, worker activation, database/security changes, or production operations were performed.


---

# Verified Offer Create analyzer correction checkpoint — 31 December 2026

- PR #417's exact-head Mobile job had failed because two widgets were incorrectly marked `const` while reading runtime `AppLocalizations` values. Both invalid const usages were removed in commit `e033f4b653ca6edc62cc0786ca4e7a4a3d9eb205`; the corrected source and matching ARB/test changes are preserved in this integration branch.
- The original PR #417 base was the earlier develop code head `995fa91aeaafb6b99c849bba1ecd25cff6fc65f6`, while current develop includes four later documentation-only commits at `de3fd82a4e82ec51fee9223a50f5233dc553e916`. To avoid a stale/conflicting memory-file diff, the integration branch is based on current develop and merges the feature commit as its second parent, preserving current project-memory state and the offer-create implementation.
- New PR #420 will carry the integrated feature to develop. Require fresh exact-head CI for PR #420 before merge. The earlier failed run #52956596372 is not validation for the corrected code.
- Preserve existing `catalog:offers:write` permission, canonical IDs/currency values, API payloads and price-list matching. No backend/database changes or business-data writes.


---

# Verified continuation checkpoint — 31 December 2026, 16:00 UTC+3

## GitHub state verified
- Repository: `nabeel2323/scs-platform`.
- `main` remains at `9416651fbaa99d7e18834197789c452e18f7502e`; promotion is not yet merged.
- `develop` includes PR #421 at merge commit `9fc898f68f9c80ca04dd950a00a00dbd10fad491`.
- PR #421 (Flutter Merchant Offer Create Arabic/English localization and analyzer fixes) merged successfully. Exact-head CI run #52966163542 completed successfully: Flutter analyze/tests, lint/typecheck/format, integration, migration full apply, boundary lint, unit/coverage, Web/Admin tests, container build/smoke, contract/codegen and build all passed. k6 and staging release were skipped.
- PR #419 passed all required exact-head checks on head `9f41662a00f4c99cdb9b545b17683f4ee4ce102d` (run #52965444242), but is stale because it does not include PR #421. Do not merge PR #419; replace it with a promotion based on current develop.
- PR #417 and PR #420 are superseded/closed. PR #421 is merged; verify actual PR and develop ref before relying on this note.
- Post-merge integrated push CI for `9fc898f68f9c80ca04dd950a00a00dbd10fad491` was not returned at checkpoint time; verify separately.

## Offer Create implementation
- Localized the Flutter Merchant Offer Create five-step wizard in Arabic and English, including product/variant selection, pricing, price-list guidance, commercial terms, review, navigation and status/error/empty/success feedback.
- Added bilingual ARB entries and widget coverage. Fixed two invalid `const` expressions and 11 redundant `AppLocalizations.of(context)!` assertions identified by successive analyzer runs.
- Preserved `catalog:offers:write`, API mutation payloads, canonical product/variant IDs, currency codes and price-list matching. No backend/database changes or business-data writes.

## Promotion reconciliation and next action
- Previous promotion PR #419 is mergeable and its CI passed, but represents an older develop snapshot and must not be merged after PR #421 changed develop.
- Create a fresh history-preserving merge commit with first parent current `main` (`9416651fbaa99d7e18834197789c452e18f7502e`) and second parent current `develop` (`9fc898f68f9c80ca04dd950a00a00dbd10fad491`), preserving main-only shipment/carrier localization and RTL shell changes. Verify merged tree and PR head/base.
- Open a replacement promotion PR to `main`; require fresh exact-head CI to pass before merge. After merge, verify PR merged state, exact `main` ref, merge commit and integrated main push CI.
- Once latest code is on main, the local agent can run the authorized isolated test-data full-workflow acceptance plan. Keep production data, real provider/OTP, payments, external notifications, workers, database/RLS/security changes and deployments outside that authorization.

## Acceptance and safety gates
- Authenticated Arabic/English visual acceptance remains outstanding. Prioritize the RTL main-content/sidebar overlap in Merchant Portal and Admin Web, plus buyer/admin/merchant cross-app workflows and Flutter.
- No staging/production deployment, business-data writes, provider/OTP calls, worker activation, RLS/grant/role/policy changes or database/security remediation has been performed by this source-only work.
- Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before staging/security work and honor its restrictions.


---

# Verified continuation checkpoint — 31 December 2026 (PR #422 promoted to main)

## Verified GitHub state
- Repository: `nabeel2323/scs-platform`.
- PR #422 — [promote latest develop to main](https://github.com/nabeel2323/scs-platform/pull/422) — is closed and verified merged.
- PR #422 final head: `c8a6d36bbb3537b8df3e2d9a6a14dac7990e707b`; GitHub merge commit: `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- Verified `main` branch ref equals merge commit `ca62eef7d32ffef24ac80b209818350032ab82e0`. The merge used GitHub's normal merge method and preserved branch ancestry; no force update.
- `develop` was verified at `88dfd5622753e5bf048ab595323d96336d6eb951` immediately before this documentation checkpoint.
- Exact-head PR CI run `52969589674` completed successfully: Mobile (Flutter analyze/tests), Lint & Typecheck, Integration Tests, Migration Full Apply, Web & Admin App Tests, Unit Tests + Coverage Gates, Boundary Lint, Contract Spec & Codegen, Container Build & Smoke Test, and Build all passed. k6 Smoke Test and Trigger Staging Release were skipped.
- Integrated develop push CI run `52969357356` also completed successfully across all ten required jobs; k6 and staging release were skipped.
- The combined status on the promotion head showed Vercel admin/web preview build-rate-limit failures, separate from GitHub Actions CI. After merge, combined Vercel statuses were pending. No successful preview deployment is claimed.
- No integrated main push workflow run was returned by GitHub immediately after merge; re-check for a run on merge SHA `ca62eef7d32ffef24ac80b209818350032ab82e0` before claiming integrated-main CI success.
- No staging/production deployment, provider/OTP call, real payment/notification, worker activation, database/security-policy change, or production/business-data write was performed.

## Where work stopped and what is next
- The latest develop source, including PR #421 Flutter Merchant Offer Create Arabic/English localization, is now promoted to main.
- The next project action is the previously scoped authenticated full-workflow acceptance using the local browser agent, with the user manually handling login. The agent may create test accounts and business records only inside the dedicated isolated staging/test tenant and only within the explicit test plan; it must not touch production or perform deployment, provider/OTP, real payment/notification, worker, database-policy or security remediation actions.
- Run the full Buyer Web, Merchant Portal and Admin Web workflow; verify product creation/publication, offer creation/publication, admin review/approval and buyer discovery/consistency. Test Arabic and English. Highest-priority visual check: Arabic RTL sidebar must not obscure or crop the main content panel in either Merchant Portal or Admin Web.
- Collect the five acceptance reports and evidence bundle specified in the local-agent prompt: full workflow acceptance, test-data inventory, missing functionality/business logic, advanced UX/localization audit, and production-readiness gaps. Include screenshots, reproducible steps, app/environment/build identity, execution logs and README. Do not invent pass results before evidence is returned.
- After the local-agent report, convert verified defects into prioritized implementation slices with tests and documentation; do not duplicate already completed localization work.
- In parallel, re-check integrated main push CI for the merge SHA above. If no run appears, record that as unavailable rather than treating PR CI as integrated CI.

## Continuing architecture and safety constraints
- Arabic is the default; supported locales are exactly `ar|en`. Arabic uses RTL and English LTR. Scope includes Buyer Web, Merchant Portal, Admin Web and Flutter Mobile. Product content remains bilingual.
- Respect explicit URL locale and saved preference; do not infer locale from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- Preserve API payloads, canonical IDs/enums/currency codes, tenant scope, route/operation permissions and recovery behavior in UI localization work.
- Before any staging/security work, read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md`. The latest audit records 119 public tables with RLS disabled and broad CRUD for the API runtime role on 117; worker activation/configuration remains unverified; historical plaintext OTP logs remain unresolved at runtime despite source redaction protections. These are read-only findings, not authorization to change grants, roles, RLS, policies, workers, providers or services.
- No staging/production deployment, database/security remediation, worker activation, provider/OTP calls, real payments/notifications or destructive cleanup without separate reviewed authorization.

---

# Verified continuation checkpoint — 31 December 2026 (Merchant Offer Detail localization in PR #424)

## Repository and CI state
- Repository: nabeel2323/scs-platform.
- Verified main head: ca62eef7d32ffef24ac80b209818350032ab82e0 (PR #422 merge).
- Verified develop head before this feature branch: 052ef7de82b80d787e3e6e9aa97e8b6d9a56321b (project-memory checkpoint after promotion).
- Integrated main push CI run 52974078835 completed successfully with all 10 required jobs passing; k6 and staging-release jobs were skipped.
- Integrated develop push CI run 52974242451 completed successfully with all 10 required jobs passing; k6 and staging-release jobs were skipped.
- PR #423 was closed as superseded because its branch was based on main and included unrelated ancestry/docs differences. Replacement PR #424 is open against develop, branch feat/flutter-merchant-offer-detail-arabic-20261231-clean, implementation head before this documentation checkpoint 4d9ab8ace0adc7ada5ea6f15dc61002d8d48d0fb. PR #424 is mergeable and changes only the intended implementation, ARB and test files before the docs checkpoint.
- Initial exact-head PR workflow run 53002569736 was still in progress at the checkpoint (Mobile Flutter and Lint & Typecheck jobs running). It targets the implementation-only head above. After this documentation commit advances the PR head, do not treat that run as final validation; verify a fresh workflow run for the new exact PR head.

## Completed in this slice — Flutter Merchant Offer Detail
- Localized the offer detail UI in Arabic and English: screen title/refresh, price and commercial-term labels, linked price list, availability, performance metrics and empty/error/retry states, trend controls, lifecycle metadata, permission notice, propose/withdraw/update-pricing actions, confirmation dialogs and success feedback.
- Added typed ARB placeholders for offer/product identifiers, discounted price, lead-time days, trend day range and refresh errors.
- Added bilingual widget tests for key translated sections and verified Arabic RTL / English LTR Directionality.
- Preserved existing API calls, mutation payloads, permission checks (catalog:offers:write), canonical status values, provider behavior and analytics semantics. No backend/API/database/migration/provider or business-data changes.
- Source file: mobile/lib/screens/merchant/offer_detail_screen.dart.
- Localization catalogs: mobile/lib/l10n/app_en.arb, mobile/lib/l10n/app_ar.arb.
- Test: mobile/test/offer_detail_localization_test.dart.
- Generated localization Dart is produced by the repository's Flutter localization generation workflow; it is not separately tracked in this repository.

## Exact next actions
1. Re-fetch PR #424 and its current final head after this docs commit; verify the new exact-head CI run and inspect Flutter analyzer, formatter and widget-test results.
2. Fix any failures, update this checkpoint with the new head, and require all mandatory exact-head jobs to pass before merging PR #424 into develop.
3. Verify merged PR, develop ref and integrated develop push CI.
4. Continue with the next unfinished Flutter merchant localization surface after inspecting it; do not duplicate Product Editor, Store Profile, Registration, Offer Create or this Offer Detail work.
5. Keep authenticated local-agent acceptance outstanding: full buyer/merchant/admin workflow, bilingual content, and especially Arabic RTL sidebar/content-panel visibility in Merchant and Admin. Collect the five acceptance reports and evidence bundle already specified in the local-agent prompt.

## Safety and architecture
- Arabic remains default; supported locales exactly ar|en; Arabic RTL and English LTR; product content bilingual.
- Preserve explicit URL locale and saved preference, canonical merchant content, API payloads, IDs/enums/currency values, permission and tenant-scope checks.
- No staging/production deployment, provider/OTP call, real payment/notification, worker activation, RLS/grant/role/policy change, database/security remediation or destructive cleanup was performed or authorized by this localization slice.
- Read project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md before any staging/security work and retain its separate authorization gates.


---

# Verified continuation checkpoint — 1 January 2027 (PR #424 Offer Detail test corrections)

## Repository and branch state
- Repository: `nabeel2323/scs-platform`.
- Verified `main` remains at `ca62eef7d32ffef24ac80b209818350032ab82e0` (PR #422 promotion).
- Verified `develop` remains at `052ef7de82b80d787e3e6e9aa97e8b6d9a56321b`; PR #424 has not been merged.
- PR #424 remains open against `develop`: https://github.com/nabeel2323/scs-platform/pull/424.
- Branch: `feat/flutter-merchant-offer-detail-arabic-20261231-clean`.
- Current implementation/test head before this documentation update: `725ad7e9fbd80da5697a04a81b9f57d890e0e3dc`.
- The earlier exact-head run #53002740678 failed: 304 tests passed and 5 failed. Root cause was localized widgets being built in pre-existing test fixtures without `AppLocalizations` delegates, plus two new localization-test assertion/scroll-fixture errors. No production runtime defect was indicated by those traces.
- Corrected the existing Offer Detail recovery and analytics test harnesses to register localization delegates and supported locales. Corrected English section-heading assertions to match the screen's uppercase section-card presentation. The bilingual localization test now supplies a matching zero-valued analytics row for the genuine no-sales state and uses `ensureVisible` rather than casting a `ListView` as a `Scrollable`.
- Exact-head CI run #53133402982 was queued for head `725ad7e9fbd80da5697a04a81b9f57d890e0e3dc` at the time of this checkpoint. This documentation update advances the branch head; re-fetch the latest run for the new exact head. Do not merge based on any earlier or cancelled run.

## Completed in PR #424 — Flutter Merchant Offer Detail
- Arabic/English localization covers screen title and refresh, product fallback, pricing, commercial terms, linked price list, availability, performance metrics and empty/error/retry states, trend controls, lifecycle metadata, permission notice, propose/withdraw/update-pricing actions, confirmation dialogs and success feedback.
- Added typed ARB placeholders for dynamic offer/product identifiers, discounted price, lead-time days, trend day range and refresh errors.
- Added bilingual widget coverage for translated sections and Arabic RTL / English LTR.
- Preserved offer API calls, mutation payloads, `catalog:offers:write` permission checks, canonical status values, provider behavior and analytics semantics. No backend/API/database/migration/provider or business-data changes.

## Exact next actions
1. Verify the latest exact-head CI run after this documentation commit. Inspect Flutter test and all other required checks; fix failures and rerun on the new head.
2. Merge PR #424 into `develop` only after all required exact-head checks pass. Verify merged PR state, merge SHA, actual `develop` ref and integrated develop push CI.
3. Continue with the next unfinished Flutter merchant localization surface: `mobile/lib/screens/merchant/merchant_shell_screen.dart`. Its bottom navigation destinations still contain hardcoded English labels (Dashboard, Orders, Catalog, Inventory, Account). Add Arabic/English labels and bilingual RTL/LTR widget coverage while preserving permission-based tab visibility and existing navigation behavior.
4. Keep the authenticated full-workflow acceptance outstanding until the local agent returns evidence. Prioritize the Arabic RTL main-content/sidebar overlap in Merchant Portal and Admin Web. No acceptance reports have been received in this checkpoint.

## Architecture and safety
- Arabic remains default; supported locales exactly `ar|en`; Arabic RTL and English LTR; product content remains bilingual.
- Respect explicit URL locale and saved preference; do not infer locale from browser language, mass-change saved preferences or overwrite canonical merchant-entered content.
- The latest read-only staging audit records 119 public tables with RLS disabled, broad CRUD for the API runtime role on 117 tables, historical plaintext OTP logging still requiring runtime correlation, and worker flags not verified through linked environment groups. Do not interpret these findings as authorization to change RLS, grants, roles, policies, workers, providers or services.
- No staging/production deployment, provider/OTP call, real payment/notification, worker activation, database/security remediation or destructive cleanup was performed or authorized by this localization slice. Read `project-memory/STAGING-SECURITY-AUDIT-2026-12-29.md` before any staging/security work.


---

## Validation follow-up — 1 January 2027

- Exact-head CI run #53133471868 on `2e0eed2859be19ca3bd0ba2814881c0f6ea214f4` completed with Flutter test failure: 307 passed, 2 failed. All other required jobs passed; k6 and staging-release remained skipped.
- Both failures were isolated to `mobile/test/offer_detail_localization_test.dart`: the test attempted to call `ensureVisible` for the no-sales message, but the finder had no matching element in the rendered state. This was a test-fixture/assertion issue; the production Offer Detail screen's ListView and localized Lifecycle section are present.
- Corrected the bilingual widget tests to scroll the screen's actual ListView with a drag and assert the localized Lifecycle section, while retaining Arabic/English section-heading and RTL/LTR assertions. Commit: `8ba0fc012f1b3049b06bf876e263c1d241faec19`.
- The previous CI run is not a passing validation. Re-fetch and inspect CI for the latest branch head after this checkpoint update. Do not merge PR #424 until the exact current head has all required checks green.
- After PR #424 is merged and integrated CI is verified, next implementation task remains Flutter Merchant Shell bottom-navigation localization in `mobile/lib/screens/merchant/merchant_shell_screen.dart` (Dashboard, Orders, Catalog, Inventory, Account), preserving permission-driven tab visibility and navigation behavior.


# Verified continuation — 1 January 2027 (DEF-V08 reconciled with current develop)

- PR #425 is merged into `develop` at `15f4e227fc896328fc9bf95e916bc564e9a7fcce`; exact-head CI passed all required jobs and integrated develop push CI #53159798822 completed successfully.
- PR #426 remains active for DEF-V08. Its earlier exact-head CI failed two test jobs only because a PostgreSQL integration assertion expected stale error wording. The assertion was corrected in commit `16e85e072607b1a5ce7df1f1d926d9bb78d3fad3`.
- This branch is reconciled onto the merged develop head while preserving the ten DEF-V08 source/test files. These project-memory docs are based on merged develop versions to avoid duplicate/conflicting checkpoints.
- Fresh exact-head CI is mandatory before merge. No claim of test success is made for the corrected assertion until CI verifies it.
- No database schema/migration, RLS/grant/role/policy, staging data, deployment, provider, payment, OTP, notification or worker changes.
- Next after DEF-V08: fix DEF-V01 variant-create payload compatibility and add transport-level client/server tests; then DEF-B01 public product read projection and DEF-B02 product-level offer purchasability. Keep `main` unchanged.


---

## Verified continuation checkpoint — 1 January 2027 (DEF-V08 merged; DEF-V01 in progress)

### GitHub state
- Repository: `nabeel2323/scs-platform`.
- PR #426 (DEF-V08 Product Studio typed attribute value integrity) is merged into `develop`. Exact-head CI run #53162491546 passed all 10 required jobs, including Flutter analyze/tests, lint/typecheck/format, unit/coverage, integration, migration full apply, boundary lint, web/admin tests, build, contract/codegen and container smoke. Both Vercel checks passed.
- Verified merge commit and `develop` head: `90ba6e79ab11d2f635663818a4f178e2ac51147f`.
- Integrated develop push CI run #53166137418 was in progress at the latest check; Lint & Typecheck and Mobile completed successfully, while Boundary Lint, Migration Full Apply, Unit/Coverage, Web/Admin and Integration were still running. Do not claim integrated CI success until all jobs and commit statuses are rechecked.
- `main` remains unchanged at `ca62eef7d32ffef24ac80b209818350032ab82e0`. No main promotion or deployment.

### DEF-V08 completion
- Product Studio product and variant attribute writes now use `{ attributeDefinitionId, value }`.
- API rejects malformed envelopes, absent/null/blank values, duplicate IDs, non-finite numeric values and invalid boolean values.
- All replacement rows are validated/coerced before existing typed rows are deleted; explicit empty arrays retain clear-all semantics.
- Service, controller and PostgreSQL integration regressions are included. No schema/migration or operational side effects.

### DEF-V01 — variant-create contract reconciliation (implementation in progress)
- Acceptance report identified Product Studio sending `attributes: JSON.parse(comboKey)`, where combo keys are arrays of `{ attrId, value }`; the API's legacy create input expects an object keyed by attribute-definition ID. The service used `Object.entries`, so the array indexes became IDs such as `"0"` and typed values were not correctly persisted.
- Branch: `fix/variant-create-contract-20270101`.
- Implementation commit: `f13321ffd6d23c1ae6a2f29916265266b6c52e0f`.
- Added an explicit `attributeValues` array contract to the web and API create types, mapped Product Studio combo keys to `{ attributeDefinitionId, value }`, preserved the legacy object form for older callers, and reject array-shaped legacy payloads instead of silently interpreting numeric indexes.
- Added web serialization/malformed-combination tests and API service regression tests for typed persistence and rejection of the broken array shape.
- Exact-head CI for the DEF-V01 branch has not yet been inspected; no test success is claimed. PR has not yet been opened at this checkpoint.
- No RLS/grant/role/policy changes, schema/migration changes, staging-data cleanup, deployment, provider/OTP calls, payments, notifications or worker activation.

### Exact next actions
1. Recheck integrated develop run #53166137418 and commit statuses for merge commit `90ba6e79...`; record final result.
2. Inspect the DEF-V01 branch diff and contract/codegen implications, then open a PR to `develop`.
3. Inspect exact-head CI and fix any failures before merging DEF-V01.
4. After DEF-V01, prioritize DEF-B01 public published-product read projection and correct buyer product-page HTTP status handling, then DEF-B02 product-level ACTIVE offer purchasability.
5. Keep `main` unchanged. Keep RLS/security architecture, staging cleanup, external providers, real payments/notifications, worker activation and deployment separately gated.


## Status correction — 1 January 2027 (PR #427 opened)

- PR #427 is now open against `develop`: https://github.com/nabeel2323/scs-platform/pull/427.
- PR head at opening: `3183f68d52933fe038bde8fdf5dc8aecd68f2334`; base/develop: `90ba6e79ab11d2f635663818a4f178e2ac51147f`. GitHub reports mergeable.
- Exact-head CI run #53166479660 was running when checked: Mobile analyze/tests and Lint & Typecheck were in progress; no failure or success conclusion was yet available. Vercel web/admin checks were pending. Re-check the exact latest head after this documentation commit because updating the PR branch starts a fresh validation cycle.
- Integrated develop run #53166137418 still had Unit/Coverage, Web/Admin and Integration jobs in progress; Lint & Typecheck, Mobile, Boundary Lint and Migration Full Apply had passed. Vercel web/admin statuses passed.
- Exact next action: inspect fresh exact-head PR #427 CI (all required jobs plus both Vercel checks), fix any failures, and merge only after every required check passes. Then verify the merge SHA, develop ref and integrated develop push CI. Keep `main` unchanged.


---

## Verified continuation checkpoint — 1 January 2027 (DEF-V01 merged; DEF-B01 implementation in progress)

### GitHub state
- Repository: `nabeel2323/scs-platform`.
- PR #427 (DEF-V01 variant-create contract) merged into `develop` at `fcba25967e1c6728451d4b835686d6a30850b52d`; exact-head CI run #53166610641 passed all 10 required jobs, and both Vercel checks passed.
- `develop` head is `fcba25967e1c6728451d4b835686d6a30850b52d`; `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- Integrated develop push CI run #53178997510: lint/typecheck, mobile, web/admin, boundary lint and migration full apply passed; unit/coverage and integration were still running at the latest check. Both Vercel checks passed. Recheck before recording integrated CI complete.

### DEF-B01 — public product read path (implementation in progress)
- Branch: `fix/public-product-read-20270101`.
- Latest branch head: `72620ceb4902ac44d21c9262ad77f22b3e323758`.
- Added a separate unguarded `PublicCatalogController` read surface under `/v1/public/products/:id`, including public variant matrix, active offers and ranked-offer reads. It uses explicit anonymous database actor context; existing JWT-protected catalog/merchant/admin controllers remain unchanged.
- Public product eligibility is fail-closed: product must exist, not be soft-deleted, and be ACTIVE; merchant-owned products additionally require publicly eligible active/verified store and organization. Hidden/unpublished products return 404.
- Public product detail has a separate anonymous cache key and a restricted response projection that omits governance internals, arbitrary metadata and legacy JSONB attributes. Cache invalidation now clears the anonymous key too.
- Buyer Product Detail page, metadata, variant matrix and offer clients now call the public endpoints. The SSR 404 regression test asserts the public endpoint.
- Added API controller/service visibility tests and cache invalidation coverage. No local tests were run in this session; exact-head CI remains the source of test verification.
- Diff is 4 commits ahead of current develop with no base divergence at the latest compare. PR has not yet been opened.

### Exact next actions
1. Review the DEF-B01 diff for compile/runtime and route contract issues, then open a PR against `develop`.
2. Inspect exact-head CI (all required jobs, both Vercel checks); fix failures before merging.
3. Verify PR merge SHA, develop ref and integrated develop push CI.
4. Then proceed to DEF-B02: product-level ACTIVE offer purchasability for zero-variant products, with API/cart and buyer UI tests.
5. Keep `main` unchanged. Do not modify RLS/security policies, clean staging data, deploy, call OTP/providers, perform payments/notifications, or activate workers without separate explicit authorization.


## Latest PR/CI correction — 1 January 2027

- DEF-B01 is now PR #428: https://github.com/nabeel2323/scs-platform/pull/428.
- Current PR head: `70da83e07fc7903ed1203cc17446ae88493bcf5c`; base/develop: `fcba25967e1c6728451d4b835686d6a30850b52d`. GitHub reports mergeable.
- Exact-head PR CI run #53179826680 is in progress. At the last check, Mobile analyze/tests and Lint & Typecheck were running; no conclusion yet. Vercel Admin passed; Vercel Web was pending. Recheck this exact head and every required check before merge.
- Integrated develop push CI run #53178997510 remains in progress: lint/typecheck, mobile, web/admin, boundary lint and migration full apply passed; unit/coverage and integration were still running. Both Vercel checks passed.
- Next action: finish CI verification for PR #428, fix failures if any, merge into develop only after all required checks pass, then verify merge commit, develop ref and integrated push CI. Keep main unchanged. Next implementation after B01: DEF-B02 product-level ACTIVE offer purchasability when a product has zero variants.


## Verified checkpoint — PR #428 merged; DEF-B02 implementation started (1 January 2027)

- PR #428 (DEF-B01 public buyer product read path) is merged into `develop`.
- Verified merge commit and current `develop` head: `f7b9f236567b7645f796e6ed893d2a703b0853a0`.
- Exact-head PR CI run #53192665766 completed successfully. Mobile, lint/typecheck, Web/Admin, boundary lint, unit/coverage, migration full apply, integration, build, container smoke and contract/codegen all passed. k6 and staging release were skipped.
- Integrated develop push CI run #53198034925 was in progress at the last check; verify its final status before relying on integration state.
- `main` remains unchanged at `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- DEF-B02 branch: `feat/product-level-offer-checkout-20270101`. Implementation now adds product identity to cart/order lines, permits nullable variant references for product-level offer purchases, adds migration 0087 with backfill and constraints, supports server-priced product-only cart add/update/validation, extends checkout and order persistence, and wires the buyer product-detail offer CTA for products with no active variants. Cart unit regression tests cover authoritative base-price use and reject missing product-level prices.
- The B02 branch has not yet had CI verification; no tests are claimed as passed. A PR should be opened against `develop` and all required checks reviewed before merge.
- Important remaining review points: confirm all order/cart consumers tolerate nullable `variantId`; verify migration 0087 full apply and rollback/replay behaviour; add checkout-level regression coverage for product-only lines; verify product-only offer price changes are included in merchant re-price guard.
- Exact next action: open/review PR for DEF-B02, fix CI/type/test failures, add missing checkout regression tests as needed, then merge into `develop` only after required checks pass. Keep `main` unchanged and retain all production/staging/RLS restrictions.


## PR #429 update — 1 January 2027

- DEF-B02 PR #429 is open: https://github.com/nabeel2323/scs-platform/pull/429.
- Current branch head: `9a7e4c89551b3fa04e78c4f05b7aede2f8fb7975`; base/develop: `f7b9f236567b7645f796e6ed893d2a703b0853a0`. GitHub reports mergeable.
- First exact-head CI run #53198520245 exposed API type errors caused by the nullable variant migration: nullable offer base-price narrowing, nullable variant handling in preview checkout/fingerprint, and return inventory filtering. These were corrected in follow-up commits.
- The superseding exact-head CI run #53198877769 is in progress. Recheck all jobs and both Vercel statuses; do not merge based on the earlier failed run.
- Integrated develop push CI #53198034925 remains in progress; lint/typecheck, mobile, web/admin, migration full apply and boundary lint passed, while unit/coverage and integration were still running at the last check.
- The previous instruction to open a B02 PR is superseded; PR #429 is now open. Exact next action: complete exact-head CI, inspect/fix any remaining failures, add checkout-level regression coverage if CI exposes gaps, then merge to develop only after required checks pass. Keep main unchanged.


## Verified continuation checkpoint — 2 January 2027 (DEF-B02 CI compatibility correction)

- Repository: `nabeel2323/scs-platform`; PR #429 targets `develop` and remains open: https://github.com/nabeel2323/scs-platform/pull/429.
- Verified `develop` = `f7b9f236567b7645f796e6ed893d2a703b0853a0`; verified `main` = `ca62eef7d32ffef24ac80b209818350032ab82e0`. Main remains unchanged.
- PR #429 head before this documentation update: `08a2282197e4ee4b9a13fcb0cea908e992f6b9e2`; GitHub reports mergeable. The previous exact-head CI run #53199028145 failed Integration and Unit/Coverage because legacy variant-backed SQL fixtures omit the newly required `product_id` on `cart_items` and `order_items`. Lint/typecheck, Flutter analyzer (tests subsequently completed in the run), Web/Admin, boundary lint and migration full apply passed; the failure was caused by compatibility at the database boundary, not by the new product-only cart code.
- Corrected migration 0087 with a non-`SECURITY DEFINER` trigger function that derives `product_id` from `variant_id` for legacy variant-backed inserts/updates. Product-only lines still must provide their product ID explicitly. Triggers are installed on both `cart_items` and `order_items`; existing backfill, NOT NULL and FK constraints remain.
- Correction commit: `08a2282197e4ee4b9a13fcb0cea908e992f6b9e2`. Exact-head CI run #53202643755 was queued and then running at the last check. Flutter analyze passed and Flutter tests were running; lint and typecheck passed and format check was running. Both Vercel Admin and Web statuses were successful. Do not merge until all required jobs, integration, unit/coverage and migration checks finish successfully.
- Integrated develop push CI #53198034925 completed successfully. No local tests were run in this session; do not claim local test success.
- No RLS, grants, roles, policies, staging data, production deployment, OTP/provider, payment, notification or worker changes were made.
- Exact next action: verify every job and status for the latest PR #429 head after this documentation commit; inspect/fix any failures and rerun CI. Merge into `develop` only after all required exact-head checks pass; verify merge SHA, develop ref and integrated push CI. Keep `main` unchanged. Next implementation priorities remain DEF-G01 cache invalidation observability and DEF-G03 conflict extension forwarding, followed by the separately authorized security/access-control and OTP-log audit work. Do not alter RLS/grants/policies or operational settings without explicit authorization.


## Verified continuation checkpoint — 2 January 2027 (DEF-G01 rebased after PR #429)

- PR #429 (DEF-B02 product-level offer checkout) was merged into `develop` by the normal GitHub squash-merge operation. Merge commit: `b554aa8a6554fca390b5b1044ee495df949f5ee7`. Its exact-head CI run #53202927414 passed all active CI jobs; k6 smoke and staging release were skipped. Integrated develop push CI #53212299736 was triggered and must be verified before relying on the integrated branch state.
- PR #430's original branch was based on the pre-#429 develop commit and has merge conflicts (primarily overlapping project-memory checkpoint append edits). The standard GitHub merge operation rejected it with HTTP 405, so it was not merged. A clean replacement branch `fix/product-detail-cache-invalidation-observability-20270102-rebased` was created from post-#429 develop. It reapplies only the two DEF-G01 implementation/test files, preserving all existing develop changes.
- DEF-G01 change: product detail cache invalidation remains best-effort but now emits a sanitized NestJS warning if any Redis delete fails; it does not log product IDs or raw Redis error messages and warns that stale data may remain until expiry. Unit tests assert all four keys and sanitized warning behavior.
- Replacement branch exact implementation commits: `963ac59503c79a5601cb2bee07cceada56930587` and `c352360195a4e708b71930d29131f729faa46d6f`. Current branch head must be re-read after project-memory updates and CI must target that final head.
- The original PR #430 CI run #53208805044 passed all active CI jobs (lint/typecheck, mobile, integration, Web/Admin, migration full apply, boundary lint, unit/coverage, contract/codegen, container smoke and build); k6 and staging release were skipped. The replacement branch still requires its own exact-head CI.
- PR #431 (DEF-G03) is based on the same pre-#429 develop base and also has merge conflicts due shared project-memory append updates. It remains unmerged. Rebase/recreate it on top of current develop after the DEF-G01 replacement branch is merged; do not attempt to merge the stale branch.
- Vercel Admin and Web status checks on the earlier heads failed because the provider daily deployment quota was exhausted. Do not bypass check protection or claim previews succeeded. Recheck fresh statuses on replacement branches; if still failed, report quota block and use only normal GitHub merge protection.
- No local tests were run. No deployments, RLS/grant/role/policy, staging-data, provider/OTP, payment, notification, worker activation, or main-branch changes. Keep `main` unchanged.
- Exact next action: finish memory update on the rebased DEF-G01 branch, create a replacement PR, verify exact-head CI and normal merge protections. Then recreate DEF-G03 on the updated develop branch, verify CI, and merge only through normal GitHub protections. Verify integrated develop push CI #53212299736 and all resulting merge SHAs.


## Verified continuation checkpoint — 2 January 2027 (DEF-G03 recreated after DEF-G01)

- PR #432 (DEF-G01 product-detail cache invalidation observability) was merged into `develop` at `543eb0bf064911185c7360224bde8043baa0b7ac`. Its integrated develop push CI run #53214469653 completed successfully: Mobile, Lint & Typecheck, Migration Full Apply, Web & Admin App Tests, Integration Tests, Boundary Lint, Unit/Coverage, Container Build & Smoke, Contract Spec & Codegen, and Build all passed. k6 Smoke and Trigger Staging Release were skipped by workflow configuration. Vercel Web preview status reported the daily build-rate quota failure; Vercel Admin status succeeded. No preview quota/check was bypassed.
- `develop` base for this task: `543eb0bf064911185c7360224bde8043baa0b7ac`. `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0` and is unchanged.
- DEF-G03 (optimistic-lock conflict metadata) has been recreated on fresh branch `fix/governance-conflict-response-metadata-20270102-rebased`, based on the post-PR-432 develop head. The implementation allowlists `currentStatus` and `currentUpdatedAt` as response extensions, preserves an explicitly supplied RFC 7807 `type`, and continues excluding arbitrary exception payload fields. Regression tests cover metadata, custom type and internal-field exclusion.
- No local tests were run in this session. The new branch requires exact-head GitHub Actions CI; do not merge until all required jobs pass and normal GitHub protections permit it. Vercel quota failures must be reported, not bypassed.
- No production/staging deployment, database/RLS/grant/role/policy change, staging-data cleanup, provider/OTP call, payment/notification, worker activation, or `main` change was performed.
- Exact next action: inspect PR CI for the final DEF-G03 head, repair any failures, merge only through normal protections, then verify the merge SHA and integrated `develop` CI. After DEF-G03, proceed to DEF-G04 (merchant offers endpoint must reject missing storeId with 400) and DEF-G05 (publish/unpublish HTTP status contract), each with focused regression tests and synchronized project-memory updates.


## Verified continuation checkpoint — 2 January 2027 (PR #433 CI test correction)

- PR #433 remains open against `develop`; source head before this correction was `0bb63097b241752419855fef5627fc0ebcfa6358`. The base branch is `develop` at `543eb0bf064911185c7360224bde8043baa0b7ac`; `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- Exact-head GitHub Actions run #53217111498 completed with failure. Mobile, Lint & Typecheck, Integration Tests, Boundary Lint, Web & Admin App Tests, and Migration Full Apply passed. Unit Tests + Coverage failed one existing HTTP tenant-isolation assertion in `p4-http-authorization.postgres.spec.ts` (HA-22); 367 test files and 5,509 tests passed, with 1 failed test and 6 skipped files / 110 skipped tests. Build, contract/codegen, container smoke, k6 and staging release were skipped because the unit/coverage dependency failed.
- Failure cause was a brittle serialized-string assertion: it searched the complete 403 problem response for substring `5000`, while the generated request UUID in the standard `instance` field happened to contain those digits. The returned response was a 403 problem document with only the standard fields and no return reason/refund amount. This was not evidence of an authorization leak.
- Corrective test now asserts the exact allowed problem-document keys (`type`, `title`, `status`, `detail`, `instance`) and checks the sensitive reason/refund value only in the human-readable `detail` field. This keeps the tenant-isolation guarantee while avoiding false positives from opaque identifiers.
- Exact-head Vercel Admin status succeeded; Vercel Web failed due the provider daily build-rate quota. No quota/check was bypassed. No local tests were run.
- DEF-G03 implementation remains unchanged: allowlisted optimistic-lock metadata and explicit RFC 7807 type preservation, with arbitrary exception fields excluded. No database/security-policy, staging-data, provider/OTP, payment, notification, worker, deployment, or `main` changes.
- Exact next action: verify the new PR #433 head and fresh exact-head CI. Merge into `develop` only after all required checks pass and normal GitHub protections permit it; then verify merge SHA, updated `develop`, and integrated develop CI. After that continue DEF-G04 (missing `storeId` must return 400), then DEF-G05 (publish/unpublish HTTP status contract).


## Verified continuation checkpoint — 2 January 2027 (DEF-G03 merged; DEF-G04 implementation)

- PR #433 (DEF-G03 optimistic-lock conflict metadata) merged successfully into `develop` at `14f91d7f3bf2c9a4ee8cad205440fd43c12e2bce`. Exact-head CI run #53218528242 completed successfully: Mobile, Lint & Typecheck, Migration Full Apply, Integration Tests, Boundary Lint, Unit/Coverage, Web & Admin App Tests, Container Build & Smoke, Contract Spec & Codegen, and Build passed. k6 Smoke and Trigger Staging Release were skipped by workflow configuration. Vercel preview build checks reported provider daily build-rate quota failures; no quota or check was bypassed.
- `develop` was verified at `14f91d7f3bf2c9a4ee8cad205440fd43c12e2bce`; `main` remains unchanged at `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- Integrated develop push CI run #53220404759 was triggered for the merge commit and was still queued/in progress at this checkpoint; verify its final result before relying on integrated CI.
- DEF-G04 implementation is in progress on branch `fix/merchant-offers-require-store-id-20270102`, based on the verified develop merge commit. `GET /v1/merchant/offers` now throws NestJS `BadRequestException` (HTTP 400) when `storeId` is absent, empty, or whitespace-only, rather than returning an empty list. A focused unit regression test checks all three inputs and verifies tenant lookup and offer service are not called. Valid store-scoped behavior and authorization remain unchanged.
- Scope deliberately excludes the separate merchant offer analytics and trend endpoints, which retain their existing missing-storeId behavior pending a separate product-contract decision.
- No local tests were run. No database/migration, role/RLS/policy, staging-data, provider/OTP, payment, notification, worker, production deployment, or `main` changes.
- Exact next action: finish the DEF-G04 PR, verify exact-head CI, merge only under normal protections, and verify integrated develop CI. Then implement DEF-G05 publish/unpublish HTTP status contract with focused tests.


## Verified continuation checkpoint — 2 January 2027 (DEF-G04 merged; DEF-G05 in progress)

- PR #434 (DEF-G04: require a non-empty merchant offer-list `storeId`) merged successfully into `develop` by squash merge. Merge commit and verified `develop` HEAD: `e1caa578a061649f24d7a845a6da904db0497f7b`. PR #434 is closed/merged. Its exact-head CI run #53220550359 passed all active jobs: Lint & Typecheck, Mobile, Unit/Coverage, Migration Full Apply, Web & Admin Tests, Integration Tests, Boundary Lint, Container Build & Smoke, Build, and Contract Spec & Codegen. k6 and staging release were skipped. The integrated develop push run had not yet appeared in the commit-run lookup at the time of this checkpoint; verify it separately.
- `main` remains unchanged at `ca62eef7d32ffef24ac80b209818350032ab82e0`. No main promotion was performed.
- DEF-G05 is being implemented on `fix/catalog-publish-unpublish-http-200-20270102`, based on the verified post-PR-434 develop head. The merchant product publish and unpublish routes are NestJS `@Post` endpoints whose implicit status is 201; the intended established client contract is HTTP 200. The focused change adds explicit `@HttpCode(HttpStatus.OK)` to both routes and tests the Nest route-method/status metadata for each.
- Existing controller behavior, tenant ownership resolution, permission checks, governance service calls, request body and optimistic-lock handling remain unchanged. No database/migration, RLS/grant/role/policy, staging data, provider/OTP, payment, notification, worker, deployment or `main` changes.
- The uploaded Advanced UX/security prompt repeats the earlier 111-table / 55-unindexed-FK snapshot. The later verified read-only audit in `STAGING-SECURITY-AUDIT-2026-12-29.md` records 119 public tables and 61 unindexed foreign keys; preserve that later inventory as the current audit snapshot rather than reverting to the older figures.
- No local tests have been run in this session. Require exact-head CI after the final branch/memory commit; do not claim local test success.
- Exact next action: finish DEF-G05 route metadata tests and synchronized memory updates, open a PR against `develop`, verify all exact-head CI and normal merge protections, merge only when permitted, then verify merge SHA and integrated develop push CI. Keep `main` unchanged.


## Verified continuation update — 2 January 2027 (DEF-G05 PR opened)

- PR #435 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/435. Branch `fix/catalog-publish-unpublish-http-200-20270102`; current implementation head at this update: `637176887e5405366e652e269ac1b36dca6a9e9e`. The PR changes only the two merchant publish/unpublish route status decorators, the focused controller metadata test, and these four memory documents.
- PR exact-head CI run #53272206665 has started. At the latest observation, only Lint & Typecheck and Mobile had appeared and both were in progress; no pass/fail conclusion is available yet. Vercel Preview Comments completed successfully. Do not merge until all mandatory exact-head checks finish successfully and normal GitHub protections permit it.
- Integrated develop push CI for PR #434 merge commit `e1caa578a061649f24d7a845a6da904db0497f7b`, run #53272092507, was still in progress at the latest observation; verify its final result independently.
- Exact next action: monitor PR #435's exact-head CI and run #53272092507; inspect logs and fix any failures, then merge PR #435 only after all required checks pass. Verify the resulting merge SHA, updated `develop` ref and integrated push CI. Keep `main` unchanged.


## Verified continuation checkpoint — 2 January 2027 (DEF-G05 merged; next defect investigation)

- PR #435 (DEF-G05: explicit HTTP 200 for merchant product publish and unpublish) merged successfully into `develop` by squash merge. Merge commit and verified `develop` HEAD: `63a6482873d87822d3b573a43ab673e7e5c30d75`. PR #435 is closed/merged.
- Exact-head PR CI run #53272284653 completed successfully. Mobile, Lint & Typecheck, Unit Tests + Coverage Gates, Boundary Lint, Integration Tests, Web & Admin App Tests, Migration Full Apply, Build, Container Build & Smoke Test, and Contract Spec & Codegen all passed. k6 Smoke Test and Trigger Staging Release were skipped by workflow configuration. The prior integrated develop push run #53272092507 for PR #434 also completed successfully across all active jobs; k6 and staging release were skipped.
- `main` remains unchanged at `ca62eef7d32ffef24ac80b209818350032ab82e0`. No main promotion or deployment was performed.
- DEF-G05 implementation: `CatalogController` merchant publish and unpublish POST routes now declare `@HttpCode(HttpStatus.OK)`; regression tests assert Nest route metadata is POST and HTTP 200 for both handlers. Existing authorization, tenant ownership, governance lifecycle, and optimistic-lock behavior are unchanged.
- No local tests were run in this session. CI is the verified test evidence.
- Next priority is DEF-V02, described in the accepted defect backlog as raw database errors being exposed to merchants. The precise route/component and existing error-handling architecture must be traced from current source and the originating acceptance evidence before changing code. Do not blanket-mask all 4xx validation/business errors or expose raw database/SQL/constraint details. Keep internal diagnostics server-side and return stable, safe client-facing errors. Add focused regression tests for the actual leak path and preserve expected validation/conflict semantics.
- Other queued defects remain DEF-V03 (internal attribute UUIDs leaking into merchant UI), DEF-V04 (non-enumerable DECIMAL variant dimensions silently dropped), DEF-B03 (type-level options shown for products with zero variants), DEF-E01/LOC-B02 (Buyer ProductDetailClient mojibake), and the recorded Arabic localization/RTL gaps. Continue one bounded defect at a time with implementation, tests, and memory updates.
- Security restrictions remain: no RLS/grant/role/policy changes, no staging-data cleanup, no provider/OTP calls, no payments/notifications, no worker activation, and no production/staging deployment without separate explicit authorization. Preserve the later read-only audit snapshot (119 public tables, 61 unindexed foreign keys) over the older uploaded prompt's 111/55 snapshot.
- Exact next action: inspect current API exception filters/interceptors and locate the merchant-facing raw database error path plus its originating report/evidence; define a narrow sanitization boundary, add regression tests, update all four memory docs, then open a PR against `develop`. Verify exact-head CI and normal merge protections before merge; keep `main` unchanged.


## Verified continuation checkpoint — 2 January 2027 (DEF-V02 implementation prepared)

- PR #435 (DEF-G05) merged successfully into `develop` at `63a6482873d87822d3b573a43ab673e7e5c30d75`. Its exact-head CI run #53272284653 passed all active jobs: Mobile, Lint & Typecheck, Unit/Coverage, Boundary Lint, Integration Tests, Web & Admin App Tests, Migration Full Apply, Build, Container Build & Smoke, and Contract Spec & Codegen. k6 Smoke and Trigger Staging Release were skipped. Integrated develop push CI for PR #434 merge commit (run #53272092507) completed successfully across all active jobs.
- The four project-memory files were then updated in commit `c4a4c7f1dd9c1a4d1c4f2fabc112d079b2a71832`; `develop` was verified at that memory commit. `main` remains unchanged at `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- DEF-V02 was traced to `apps/api/src/common/filters/all-exceptions.filter.ts`: for six mapped PostgreSQL SQLSTATEs (22P02, 22007, 22001, 23514, 23505, 23503), the global filter mapped status/title but copied the raw driver `exception.message` into the public RFC 7807 `detail`. PostgreSQL messages may contain SQL/constraint names and submitted values. Unexpected/unmapped errors already return a generic 500 response and log sanitized diagnostics; preserve that behavior.
- DEF-V02 implementation is prepared on branch `fix/sanitize-postgres-errors-merchant-responses-20270102`, based on `c4a4c7f1dd9c1a4d1c4f2fabc112d079b2a71832`. Each mapped SQLSTATE now has a stable reviewed client-safe detail string; raw driver messages are not returned. HTTP status, title, error-family URI and existing SQLSTATE `code` extension remain unchanged. A table-driven unit regression test covers all six SQLSTATEs and asserts that a realistic private constraint/field/value message is absent from both the response and logs.
- No local tests were run. Exact-head GitHub Actions CI is required before merge. The integrated develop push run for PR #435 merge commit `63a6482873d87822d3b573a43ab673e7e5c30d75`, run #53276081287, was still in progress at the latest observation; verify its final conclusion independently.
- No database/schema/migration, RLS/grant/role/policy, staging data, provider/OTP, payment, notification, worker, production/staging deployment or `main` changes.
- Exact next action: finish the four memory-file updates on the DEF-V02 branch, open a PR against `develop`, verify all exact-head CI jobs and normal merge protections, repair any failures, and merge only when permitted. Verify the merge SHA, `develop` ref and integrated push CI. Then proceed to DEF-V03. Keep `main` unchanged.


## Verified continuation update — 2 January 2027 (DEF-V02 PR #436 opened)

- PR #436 is open against `develop`: https://github.com/nabeel2323/scs-platform/pull/436. Branch: `fix/sanitize-postgres-errors-merchant-responses-20270102`. Implementation and memory-update head before this checkpoint: `f75e17bb80c960c11123b2eccda57b6d541de3bb`; verify the final branch head after this checkpoint commit.
- PR #436 exact-head checks have started. At the latest observation, Vercel Preview Comments succeeded, Mobile was in progress and Lint & Typecheck was queued/in progress. No overall CI conclusion is available yet. The PR was reported mergeable by GitHub. Do not merge until all mandatory exact-head checks complete successfully and normal merge protections permit it.
- DEF-V02 scope is deliberately limited to raw PostgreSQL driver messages for the six already-mapped SQLSTATEs in the global exception filter. Safe stable details replace driver messages; existing HTTP status/title/type and SQLSTATE code extension are preserved. Unmapped/unexpected database failures retain the generic 500 response and sanitized diagnostic logging.
- Integrated develop push CI for DEF-G05 merge commit `63a6482873d87822d3b573a43ab673e7e5c30d75`, run #53276081287, remained queued/in progress at the latest observation. Verify it independently; its earlier jobs had Lint & Typecheck and Mobile passed, with other active jobs still pending/in progress.
- Exact next action: verify the final PR #436 head after this memory commit, monitor exact-head CI, inspect and fix any failed jobs, and merge only after all mandatory checks pass under normal protections. Verify merge SHA, `develop` ref and integrated develop CI. Then proceed to DEF-V03. Keep `main` unchanged.


## Verified continuation checkpoint — 2 January 2027 (DEF-V03 merchant attribute label remediation)

- PR #436 (DEF-V02 PostgreSQL error-response sanitization) merged successfully into `develop` at `fe16d1bd4dbf71778a82a1b6e85fa331e7569ebd`. Exact-head GitHub Actions run #53276330588 completed successfully: Lint & Typecheck, Mobile, Migration Full Apply, Integration Tests, Web & Admin App Tests, Boundary Lint, Unit Tests + Coverage, Container Build & Smoke, Build, and Contract Spec & Codegen all passed; k6 Smoke and Trigger Staging Release were skipped. Integrated develop push run #53278478817 was pending at the time this checkpoint was authored; verify its terminal result independently.
- The current verified `develop` base for DEF-V03 is merge commit `fe16d1bd4dbf71778a82a1b6e85fa331e7569ebd`; `main` remains `ca62eef7d32ffef24ac80b209818350032ab82e0` and is unchanged.
- DEF-V03 was traced in Merchant Product Studio to raw UUID fallbacks in `apps/web/src/app/merchant/product-studio/steps/StepVariants.tsx` (variant create/edit attribute labels) and `apps/web/src/app/merchant/product-studio/components/VariantMatrix.tsx` (variant dimension heading). When an attribute definition has no usable human-facing name/code, the UI fell back to `attributeDefinitionId`, exposing an internal UUID.
- The remediation adds a shared display-label resolver that prefers a readable name, then a non-UUID code, and otherwise shows the localized `Unnamed attribute` fallback. It preserves UUIDs internally for API writes, state keys, and React identity; no request payload, API contract, database, or authorization behavior changes. Arabic fallback translation and unit/component regression coverage are included.
- No local tests were run through this session. A fresh exact-head GitHub Actions run is required for the final branch head; do not treat source edits or preview status as test evidence.
- No database/migration, RLS/grant/role/policy, staging-data, OTP/provider, payment, notification, worker, deployment, or `main` changes.
- Exact next action: verify the DEF-V03 branch head and open PR against `develop`; inspect all exact-head CI jobs, repair failures and rerun as needed. Merge only after required checks pass under normal GitHub protections. Verify merge SHA, updated `develop`, and integrated develop push CI. Then proceed to DEF-V04. Keep `main` unchanged.


## Verified continuation checkpoint — 2 January 2027 (DEF-V03 merged; DEF-V04 implementation prepared)

- PR #437 (DEF-V03: prevent internal attribute-definition UUIDs from appearing as merchant-facing variant labels) merged successfully into `develop` at `2bc290d32bed6fed60d6fb4367609d419627632f`. Exact-head GitHub Actions run #53278867066 completed successfully: Mobile, Lint & Typecheck, Integration Tests, Migration Full Apply, Boundary Lint, Web & Admin App Tests, Unit Tests + Coverage, Contract Spec & Codegen, Build, and Container Build & Smoke all passed; k6 Smoke and Trigger Staging Release were skipped. Both Vercel Admin and Vercel Web checks passed. Integrated develop push run #53280775253 was pending when checked; verify its terminal result independently.
- `develop` was verified at `2bc290d32bed6fed60d6fb4367609d419627632f`; `main` remains unchanged at `ca62eef7d32ffef24ac80b209818350032ab82e0`.
- DEF-V04 was traced to `CatalogService.getVariantMatrix()` in `apps/api/src/modules/catalog/catalog.service.ts`. The matrix sourced dimension choices only from `attribute_options`, which is appropriate for enumerated SELECT dimensions but empty for non-enumerable DECIMAL attributes. It also attempted to read typed variant values from the deprecated `product_variants.attributes` JSONB instead of the authoritative `variant_attribute_values` table, so typed DECIMAL values were not available to populate combinations.
- The bounded remediation reads authoritative typed variant attribute rows for active variants, keys them by attribute-definition ID, derives distinct DECIMAL dimension options from the stored numeric values, and uses those typed values to build each active variant combination. Existing configured options for enumerated dimensions remain unchanged. Inactive variants do not introduce buyer-selectable DECIMAL values.
- Added focused API unit regression coverage for DECIMAL options, combination values, enum-option preservation, and inactive variant exclusion. No schema/API shape/migration changes are intended.
- No local tests were run in this session. Exact-head CI must verify implementation, tests and memory updates before merge; do not claim local test success.
- No database/schema/migration, RLS/grant/role/policy, staging-data, provider/OTP, payment, notification, worker activation, deployment, or `main` changes.
- Exact next action: inspect the DEF-V04 diff and exact-head PR CI, repair any failures and rerun. Merge only after all required checks and Vercel statuses pass under normal GitHub protections. Verify merge SHA, updated `develop`, and integrated develop push CI. Then proceed to DEF-B03. Keep `main` unchanged.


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


## Verified staging synchronization preflight — 2 January 2027

- Read-only staging ledger query: 86 applied migrations through 0086; current develop has 87 files and exactly one pending migration, 0087_product_level_offer_checkout.sql.
- Read-only data checks: cart_items and order_items are both empty; variant_id remains NOT NULL and no orphaned variant references were found. Migration 0087 is additive and its backfill has no current rows to modify. Integrated develop CI run #53282920598 passed the isolated full migration apply gate.
- Render staging is still on 7d95b63 (28 December), auto-deploy disabled. A deploy alone does not apply migrations.
- Correct one-time release path is CI workflow_dispatch on develop with release_staging=true. It reruns mandatory CI then invokes release.yml; ordinary merges/pushes do not release staging.
- IMPORTANT authorization boundary: that full workflow also runs RBAC seed and creates a new scs_rt_* runtime role, grants application CRUD/sequence/function/default privileges, updates Render DATABASE_URL, and retires/revokes previous runtime roles. This is more than a migration/deploy and requires explicit approval for role/grant/default-ACL and RBAC mapping effects. No release was triggered.
- The release workflow has no backup/restore step or database down-migration. Migration 0087 is additive; after successful migration, any deployment failure must be handled by compatible application rollback or forward-fix, not schema rollback.
- Detailed evidence: project-memory/STAGING-SYNC-PREFLIGHT-2027-01-02.md.

### Exact next action

Keep PR #439 and #440 blocked until required exact-head GitHub Actions and Vercel checks pass. After both merge and integrated develop CI succeeds, obtain explicit authorization for the full release workflow's runtime role/grant/default-ACL and RBAC seed changes before any one-time staging dispatch.

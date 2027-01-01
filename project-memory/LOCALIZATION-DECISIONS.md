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

## Implementation status — 29 December 2026

The localization decisions remain unchanged:

- Default language: **Arabic**.
- Application scope: **all applications**.
- Product content: **both Arabic and English**.
- Supported locales: exactly `ar|en`; Arabic RTL, English LTR; preserve explicit/saved preferences and never overwrite canonical merchant-entered content.

PR #388 delivered shared Admin management localization and merged into develop. PR #389 promoted it to main at `5b2b0ffa59cd778e06f260b3b970179b33e870a0`. PR #389's exact-head CI passed; post-merge main CI #52557003845 is still running.

PR #390 is open at `52563cea8e1b17af6fbc29b641eb2c3487711519`, adding Arabic/English product moderation actions and RTL/LTR direction. Exact-head CI #52557378254 is still running. The user's earlier report that Arabic was not visible in the UI remains a manual browser-acceptance item; a green build alone does not prove the rendered experience is correct.

After PR #390 is validated and merged, continue with offer governance, dispute resolution, user status/membership, category/brand editors, and Admin product create/edit forms. Preserve permission gates and do not change business workflow semantics while translating.
---

# Current continuation checkpoint# Current continuation checkpoint — 28 December 2026 (acceptance remediation merged)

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

# Localization decisions — 28 December 2026 (current implementation checkpoint)

**Status:** Arabic-first architecture and foundations integrated to develop; broad UI/catalog/notification localization remains in progress.

## Owner decisions
- Default locale: Arabic (`ar`); supported locales Arabic and English (`en`).
- Scope: Buyer Web, Merchant Portal, Admin Web and Flutter Mobile.
- Product content must be bilingual Arabic/English.
- Arabic RTL; English LTR.
- New visitors and new registrations default to Arabic when no explicit saved preference exists.
- Explicit saved account preference takes precedence; preserve existing user preferences and do not mass-update.
- Locale allowlist is exactly `ar|en`.

## Integrated behavior
- Shared `@scs/i18n` package supplies locale normalization/negotiation, direction, bilingual fallback, common messages, Intl formatting and bidi isolation.
- Web/Admin use locale-prefixed `/ar` and `/en` URLs with middleware resolution and SSR `lang`/`dir`.
- Locale switchers preserve current route/query/hash. Guests save a locale cookie; authenticated Buyer/Merchant and Admin shell changes persist through `PATCH /v1/me` (PR #365).
- API new-account flows use Arabic default; profile locale is constrained to `ar|en`.
- Migration 0086 changes only the default for future inserts, not existing rows. It was applied to staging by unintended release #52284610195; do not reapply or run further migrations without controlled release approval.
- Flutter has ARB/gen-l10n foundation, delegates and Arabic-first persisted locale state; most screen strings still need translation.
- Existing paired Arabic catalog fields should be reused; avoid duplicate translation tables without a complete schema/API audit.

## Merge checkpoints
- PR #360 architecture docs merged.
- PR #361 shared foundation merged; exact-head CI #52274423601 passed.
- PR #362 Web/Admin routing merged; exact-head CI #52279281561 passed.
- PR #363 API locale defaults/validation merged; exact-head CI #52279160945 passed.
- PR #364 Flutter localization foundation merged; exact-head CI #52279407898 passed.
- PR #365 authenticated switcher persistence merged; exact-head CI #52285251519 passed.
- PR #366 manual-only staging release gate merged; exact-head CI #52297916955 passed.
- Current develop: `a3c5cfc9bdb60f22c5279166dbad3844306ef620`; main remains `f14a6916c4ff29230838271f294a9012e3010f8f`.

## Remaining localization work
1. Buyer/Merchant translation catalogs and complete screen/flow coverage.
2. Admin translation catalogs and complete screen/flow coverage.
3. Full RTL CSS logical-property, typography, bidi and accessibility remediation.
4. Bilingual product/category/brand/variant/media editing, display and import/export parity.
5. Arabic product-title search predicates and appropriate index; migration authoring/CI only until controlled rollout.
6. Locale-aware notification templates and API-facing messages without external provider activation.
7. Translate remaining Flutter screens and test persisted locale, formatting and RTL.
8. Arabic/English functional, visual, accessibility and authenticated browser/mobile acceptance.

## Separate staging incident and safety boundaries
- Two unintended staging releases were triggered by CI's former push-to-develop release condition. Full evidence: `docs/operations/STAGING-RELEASE-INCIDENT-2026-12-28.md`.
- PR #366 now gates release behind explicit manual dispatch and `release_staging=true` on develop. Do not dispatch without separately reviewed release plan.
- No further staging migration/seed/backfill/business-data write, provider call, worker activation, production launch, database rollback or grant restoration without separate authorization.
- RLS/grant/security-policy review remains deferred; no changes are authorized as part of localization.
- Browser acceptance remains NOT ACCEPTED until local agent supplies authenticated buyer, merchant, admin and authorization evidence.
# SCS Platform — Arabic-first localization decision

**Decision date:** 2026-12-28  
**Status:** Approved; shared foundation, web/admin routing, API locale contract and Flutter localization foundation are merged to develop. Broad UI/catalog/notification localization remains in progress.

## Owner decisions
- Default locale: Arabic (`ar`).
- Supported locales: Arabic (`ar`) and English (`en`).
- Scope: Buyer + Merchant Web (same Next.js app; merchant route group), Admin Web (separate Next.js app), and Flutter Mobile.
- Product content: bilingual Arabic and English content, not UI-only translation.
- Arabic direction: RTL. English direction: LTR.
- New visitors/users without a saved preference start in Arabic.
- Explicit saved account preference takes precedence over browser-language negotiation.
- Existing account preferences must be preserved; do not backfill or mass-update existing users.

## Architecture and implementation decisions
- Shared framework-neutral `@scs/i18n` package centralizes supported locales, default Arabic, BCP-47 normalization, locale negotiation, direction, bilingual fallback, common terminology, Intl formatting and bidi isolation.
- Web/Admin use locale-prefixed public URLs `/ar` and `/en` with middleware rewrites into the existing App Router route trees. Do not move all routes under dynamic `[locale]` segments.
- Middleware resolves explicit URL locale > saved `scs_locale` cookie > `Accept-Language` > Arabic default. It passes the resolved locale to server layouts for SSR `lang` and `dir`.
- Route authorization and Admin active-navigation checks strip locale prefixes before evaluating existing route contracts.
- Buyer/Merchant and Admin language switchers preserve current path/query/hash. Guests persist the cookie. Authenticated switcher profile synchronization is being completed in PR #365.
- API profile locale is restricted to `ar|en`; both phone-OTP and email-OTP new-account creation paths use the Arabic default.
- Migration `0086_users_locale_default_arabic.sql` changes only the `users.locale` default for future inserts. It does not backfill existing rows and has not been applied to staging or production; it was only exercised by disposable CI migration validation.
- Buyer account profile updates omit `locale` unless the user explicitly changes it, preserving existing saved locale during unrelated profile edits.
- Flutter uses ARB/gen-l10n, generated delegates in `MaterialApp.router`, Arabic-first Riverpod locale state and SharedPreferences restoration. Flutter's locale delegates provide app-level text direction. The initial ARB catalog is a foundation, not full screen translation.
- Do not add a parallel catalog translation table before completing an audit of existing Arabic paired fields.
- Search currently needs a targeted correction to include `products.title_ar` in full-text/trigram/substring search and an appropriate index; author/CI-test migration only until a controlled rollout is reviewed.
- Notification templates must resolve recipient locale and provide Arabic/English variants, but external notification providers must remain inactive.

## Confirmed source observations
At main release commit `f14a6916c4ff29230838271f294a9012e3010f8f`:
- Buyer/Merchant is `apps/web`; Admin is `apps/admin`; Flutter is `mobile/`; API is NestJS + Drizzle + PostgreSQL.
- Catalog already has paired Arabic fields for products, categories, brands, variants, media alt text and typed taxonomy. Merchant Product Studio already exposes Arabic product title/description inputs; other edit/import/admin/mobile surfaces still need review.
- Buyer product detail can display Arabic title, but search predicates historically used `p.title` only and omitted `p.title_ar`.
- Notifications currently have English-only templates and need recipient-locale resolution.
- CSS has left/right assumptions that need a complete RTL audit; use logical properties and isolate embedded LTR identifiers.
- Both web/admin root layouts now derive `lang` and `dir` from the middleware request header.

## Merge and validation checkpoints
- PR #360 architecture documentation merged to develop; exact-head CI run `52267318797` passed.
- PR #361 shared `@scs/i18n` foundation merged to develop at `7f6bf38ba024b143eb640018407b3d21c8b7010d`; exact-head CI `52274423601` passed all 10 mandatory jobs.
- PR #362 web/admin routing shell merged at `385bdc4a15648194a1ee8ac2f91bf78a2372e3d0`; exact PR head `5c45ceed8f0509df16d6508f60c739bf440b93f5`; CI `52279281561` passed all 10 mandatory jobs.
- PR #363 API locale defaults/validation merged at `685115c25459cec37d543c1c8a43c81893f13471`; exact PR head `b8decd6228f6d14ea5be97b35e3ad71188b344d9`; CI `52279160945` passed all 10 mandatory jobs.
- PR #364 Flutter localization foundation merged at `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`; exact PR head `19900b8e6eb17b69092899533904d4e73c402bc9`; CI `52279407898` passed all 10 mandatory jobs.
- PR #365 authenticated locale-switcher profile persistence is open/draft on branch `feat/persist-locale-switcher-preference-20261228`, head `4db732cef68f1f75c059814ae393a5e8165ff9c5`; exact-head CI pending.
- Consolidated develop push run `52284610195` for the merged PR #362–#364 head was pending at last check.

## Existing project constraints remain in force
- Feature -> develop -> main, preserve branch history, exact-head CI.
- Keep main as the user's testing branch; do not promote localization until all phases and acceptance are complete.
- No production backend/database launch or production data writes.
- No migration/seed/backfill against staging or production without a separately reviewed controlled plan.
- RLS/grant/security-policy review remains deferred and must not be mixed into localization.
- Do not change payment/shipping/notification providers, secrets or worker flags as part of localization.
- Authenticated browser acceptance remains NOT ACCEPTED until the local agent completes buyer, merchant, admin and authorization/permission workflows with evidence.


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

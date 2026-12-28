# Implementation roadmap — 28 December 2026 (post-merge)

## Immediate operational checkpoint
1. Verify develop push CI #52300760670 to terminal success and confirm the staging-release job is skipped under PR #366's manual-only gate.
2. Merge documentation PR recording unintended staging releases and reconcile project memory.
3. Do not dispatch the release workflow. Migration 0086 has already been applied to staging by unintended run #52284610195; no reapplication is permitted outside a separately reviewed release plan.

## Localization phases
| Phase | Scope | Status |
|---|---|---|
| 0 | Source/product audit: app topology, route guards, locale fields, catalog/search and notifications | Initial bounded audit documented; deeper audits remain |
| 1 | Shared locale contracts, Arabic default, negotiation, bilingual fallback and formatting | **Integrated** via PR #361; CI #52274423601 passed |
| 2 | Web/Admin locale-prefixed routing, guest cookie, SSR direction, switchers and normalized path guards | **Integrated** via PR #362; CI #52279281561 passed |
| 3 | API locale allowlist, new-account Arabic defaults, authenticated preference persistence | **Integrated** via PRs #363 and #365; CI #52279160945 and #52285251519 passed |
| 4 | Buyer/Merchant UI catalogs and all screen/flow translations | Outstanding |
| 5 | Admin translations and complete RTL layout remediation | Outstanding |
| 6 | Bilingual catalog edit/display/import/export and Arabic search | Partially supported; end-to-end completion outstanding |
| 7 | Flutter ARB/gen-l10n, persisted locale and RTL foundation | Foundation integrated via PR #364; most screens still require translation |
| 8 | Locale-aware notification templates and API-facing messages | Outstanding; no external provider activation |
| 9 | Arabic/English functional, visual, accessibility and authenticated acceptance | Outstanding |

## Next implementation slices
1. Buyer/Merchant shell and workflow translations: navigation, product discovery, cart/checkout UI, account, merchant dashboard, product forms, orders, inventory, finance and support screens; include validation, errors, empty/loading states, dialogs, tables and accessible labels.
2. Admin translations across navigation, dashboards, merchant onboarding/verification, catalog, orders, disputes, support, finance, settings and permission surfaces.
3. RTL audit across all Buyer/Merchant and Admin routes. Use CSS logical properties, Arabic-capable font fallback, appropriate text alignment, mirrored directional icons where semantically required, and bidi isolation for IDs/SKUs/URLs/phone numbers.
4. Bilingual catalog parity: product/category/brand/variant/media fields across merchant, admin, buyer, mobile and import/export. Extend search to Arabic title with an authored/CI-tested index migration; do not run it against staging/production without controlled release approval.
5. Localize in-app and notification templates by recipient locale; do not send OTPs or invoke external providers.
6. Translate remaining Flutter screens; test locale restoration, app-wide switching, date/number/currency formatting and RTL.
7. Run authenticated Arabic/English browser/mobile acceptance with evidence; then prepare history-preserving develop-to-main promotion PR with exact-head CI.

## Release and safety
- Feature branch -> develop -> main; preserve history and exact-head CI.
- Main stays unchanged until localization and acceptance are complete.
- PR #366 requires `workflow_dispatch` plus `release_staging=true` on develop. Never invoke without separate reviewed release plan.
- No staging migration/seed/backfill/business-data write, provider call, worker opt-in, production launch, RLS/grant/policy change or rollback without separate reviewed authorization.
- RLS/grant/security review remains deferred.
- Browser acceptance is NOT ACCEPTED pending authenticated local-agent evidence.
# SCS Platform implementation roadmap — 28 December 2026

## Localization workstream

| Phase | Scope | Status |
|---|---|---|
| 0 | Source/product audit: app topology, route guards, locale fields, catalog/search and notifications | Initial bounded audit documented; deeper end-to-end audit remains |
| 1 | Shared locale contracts, Arabic default, locale negotiation, bilingual fallback and formatting | **Complete on develop** via PR #361; exact-head CI `52274423601` passed |
| 2 | Web/Admin locale-prefixed routing, guest cookie, SSR `lang`/`dir`, language switchers and normalized path guards | **Integrated** via PR #362; exact-head CI `52279281561` passed. Authenticated switcher profile sync is PR #365 |
| 3 | API locale allowlist, new-account Arabic defaults and profile preference persistence | **Integrated foundation** via PR #363; exact-head CI `52279160945` passed. Migration `0086` is authored/CI-validated only, not applied. PR #365 adds switcher-to-profile sync |
| 4 | Buyer and Merchant translation catalogs, common shell and screen/flow translations | Not started beyond locale switcher labels and shared common terms |
| 5 | Admin translations and complete RTL layout remediation | Not started beyond locale shell and route handling |
| 6 | Bilingual product/category/brand/variant/media editing, display, import/export and Arabic search | Partially supported in source; full end-to-end audit and Arabic search correction remain |
| 7 | Flutter ARB/gen-l10n, locale persistence and RTL foundation | **Foundation integrated** via PR #364; exact-head CI `52279407898` passed. Most screens still require translation |
| 8 | Locale-aware in-app/push/email/SMS templates and API-facing messages | Not started; do not activate external providers |
| 9 | Arabic/English functional, visual, accessibility and authenticated acceptance; controlled release | Not started |

## Next implementation slice
1. Complete exact-head CI for PR #365 and record terminal success for consolidated develop push run `52284610195`; merge #365 to develop with a merge commit only when green.
2. Build typed, key-parity-checked Buyer/Merchant/Admin catalogs; translate common shell and all visible navigation, forms, errors, loading/empty states, tables, dialogs and accessibility labels.
3. Audit RTL across all 50 Buyer/Merchant routes and 56 Admin routes using CSS logical properties and Arabic typography fallback. Preserve English LTR.
4. Complete bilingual catalog display/edit/import/export for product, category, brand, variant and media fields; extend search predicates/indexes to Arabic title. Author and CI-test migrations only; do not execute against staging/production without a reviewed rollout.
5. Localize notification templates by recipient locale without calling unconfigured external providers.
6. Translate all remaining Flutter screens and test app-wide locale switching, persisted preferences, formatting and RTL.
7. Complete Arabic/English functional, visual, accessibility and authenticated browser/mobile acceptance; then promote develop to main via a history-preserving PR with exact-head CI.

## Release order and project boundaries
- Feature branch -> develop -> main; preserve branch history and exact-head CI.
- Main is the user's testing branch.
- No production promotion until all localization phases and acceptance are complete.
- No unreviewed migrations, seeds, backfills, staging business-data writes, provider actions, worker opt-in or production API/database launch.
- RLS/grant/security review remains deferred.

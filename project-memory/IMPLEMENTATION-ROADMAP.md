# SCS Platform implementation roadmap — 28 December 2026

## Localization workstream

| Phase | Scope | Status |
|---|---|---|
| 0 | Source and product audit; app topology, route guards, locale fields, catalog/search and notifications | Initial bounded audit documented; deeper audits remain |
| 1 | Shared locale contracts, default Arabic, locale negotiation, bilingual fallback and formatting | **Complete on develop** via PR #361; CI run `52274423601` passed |
| 2 | Web/Admin locale-prefixed routing, guest preference cookie, SSR `lang`/`dir`, language switchers and safe path normalization | **In progress** via PR #362; exact-head CI pending |
| 3 | API profile locale validation, new-account Arabic defaults, authenticated preference persistence | Not started |
| 4 | Buyer and Merchant translation catalogs, common shell and screen/flow translations | Not started |
| 5 | Admin translations and complete RTL layout remediation | Not started |
| 6 | Bilingual product/category/brand/variant/media editing, display, import/export and Arabic search | Partially supported in source; end-to-end completion not started |
| 7 | Flutter ARB/gen-l10n, locale persistence, RTL and screen translations | Not started |
| 8 | Locale-aware in-app/push/email/SMS templates and API-facing messages | Not started |
| 9 | Arabic/English functional, visual, accessibility and authenticated acceptance; controlled release | Not started |

## Next implementation slice
1. Obtain exact-head CI for PR #362 and verify locale middleware behavior against deep links, auth routes, API/static exclusions and path guards.
2. Merge #362 to develop only after green exact-head CI and source review.
3. Add strict `ar|en` API locale validation and set only new account defaults to Arabic for both phone and email registration paths. Preserve existing user values. Persist explicit authenticated preference through the existing profile update flow.
4. Translate buyer/merchant/admin UI incrementally with parity checks and full RTL layout audits.
5. Complete bilingual catalog wiring and Arabic search indexing/query support. Author migrations and CI-test them only; do not run against staging/production without a reviewed controlled rollout.
6. Wire Flutter localization delegates and locale state, then translate screens.
7. Localize notification templates without activating external providers.
8. Complete browser and mobile acceptance in both locales; then promote develop to main via a history-preserving PR with exact-head CI.

## Release order and project boundaries
- Feature branch -> develop -> main; preserve branch history and exact-head CI.
- Main is the user testing branch.
- No production promotion until all localization phases and acceptance are complete.
- No unreviewed migrations, seeds, backfills, staging business-data writes, provider actions, worker opt-in or production API/database launch.
- RLS/grant/security review remains deferred.

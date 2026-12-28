# SCS Platform — Arabic-first localization decision

**Decision date:** 2026-12-28  
**Status:** Approved product direction; architecture merged to develop; shared localization foundation in implementation.

## Owner decisions

- Default locale: Arabic (`ar`).
- Supported locales: Arabic (`ar`) and English (`en`).
- Scope: Buyer + Merchant Web (same Next.js app; merchant route group), Admin Web (separate Next.js app), and Flutter Mobile.
- Product content: bilingual Arabic and English content, not UI-only translation.
- Arabic direction: RTL. English direction: LTR.
- New visitors/users without a saved preference start in Arabic.

## Architecture direction

- Shared framework-neutral localization contracts package (proposed `@scs/i18n`).
- Next.js App Router-compatible locale integration for Buyer Web and Admin; evaluate `next-intl` against the existing Next.js 14.2.5 baseline.
- Locale-prefixed web routes `/ar` and `/en`, preserving auth callbacks, deep links and query parameters.
- Mobile is Flutter under `mobile/`; use Flutter gen-l10n/ARB with existing `flutter_localizations` and `intl` dependencies, then wire delegates and locale state into `MaterialApp.router`.
- API is NestJS 10 + Drizzle + PostgreSQL. `users.locale` already exists and currently defaults to `en`; change only the new-user default to `ar` via a reviewed migration and preserve existing user preferences.
- Catalog already has Arabic paired fields including product title/description, category/brand names, variant title, media alt text and taxonomy labels/options. Trace existing end-to-end support before adding schema; avoid a duplicate translation table by default.
- Catalog search documents Arabic normalization (`normalize_arabic()` in migration `0007_search`), but the inspected full-text/trigram/substring predicate searches `p.title` only and omits `p.title_ar`; Arabic-title search needs a specific correction.
- Catalog API already accepts and persists optional `titleAr`/`descriptionAr` for products, `titleAr` for variants and `altTextAr` for media. Merchant Product Studio already exposes Arabic title and description inputs; inspect other edit/import/admin/mobile surfaces and publication completeness.
- `identity.service.ts` explicitly writes `locale: 'en'` in both phone-OTP and email-OTP account creation paths; changing the schema default alone is insufficient.
- Buyer/Merchant and Admin currently have no Next.js middleware. Merchant route permission checks and Admin active-nav logic use pathnames, so locale-prefixed rewrites need a shared path-normalization helper.
- `NotificationsService` contains English-only templates and renders them without resolving the recipient locale.
- Notification templates are currently hard-coded in English and need locale-aware rendering.
- Typed, namespaced Arabic and English catalogs with CI key parity and missing-key checks.
- PR #360 merged to develop (`e4b21fb7f81bdf656bb5f5092fc916911e2e455e`); exact-head CI run `52267318797` passed all 10 mandatory jobs. No staging deployment was triggered.
- Foundation branch `feat/arabic-first-i18n-foundation-20261228` adds the dependency-light `@scs/i18n` package, locale negotiation, direction, bilingual-field fallback, common messages and Intl formatting helpers; app routing/default switching remains a later integration slice.
- Root document `lang`/`dir` must be server-rendered to prevent direction flash/hydration mismatch.
- CSS logical properties, Arabic-capable typography, bidi isolation for LTR identifiers and explicit locale-aware formatting.
- Bilingual catalog content requires a schema/API/search audit before choosing a backwards-compatible translation data model.

## Confirmed source observations

At main release commit `f14a6916c4ff29230838271f294a9012e3010f8f`:
- `apps/web` and `apps/admin` use Next.js 14.2.5 and App Router root layouts.
- Both root layouts currently hard-code `lang="en"` and `dir="ltr"`.
- Both use Inter with Latin-only font subsets.
- Both consume `@scs/ui-kit`; its package entry point did not expose localization functionality in the bounded audit.
- Flutter app is under `mobile/`; `mobile/pubspec.yaml` already includes `flutter_localizations`, `intl`, Riverpod and GoRouter, with `flutter: generate: true`. `mobile/lib/core/app.dart` currently creates `MaterialApp.router` without localization delegates or supported locales. The profile screen already reads/updates locale and defaults its local preference to `ar`; app-wide localization remains unwired. No `l10n.yaml` or standard `lib/l10n/app_*.arb` catalogs were found.
- No product schema, migration, profile preference, mobile implementation or API localization changes have been made by this decision.

## Work status and next step

- Architecture/implementation plan: documented in `docs/architecture/LOCALIZATION-ARABIC-FIRST-RTL.md`.
- Shared foundation: PR #361 merged to develop at `7f6bf38ba024b143eb640018407b3d21c8b7010d`; exact-head CI run `52274423601` passed all 10 executed jobs.
- Web/Admin routing shell: PR #362 open/draft on `feat/web-locale-routing-shell-20261228`; latest head `7249afda444dda3e5ee85bc29a10d5c812730cdd`; exact-head CI pending at checkpoint. Adds `/ar` and `/en` prefixes through middleware rewrites, guest locale cookie negotiation, SSR document direction, locale switchers and path normalization before route guards. No route-tree moves or permission changes.
- Authenticated profile locale persistence, UI message catalogs, broad RTL remediation, API/account defaults, product/search, notifications and Flutter localization remain unimplemented.
- Database migrations/backfills: not authorized or performed.
- Next: finish the shared `@scs/i18n` foundation PR and its exact-head CI; then implement web locale middleware/path normalization and shell switchers, API locale validation/new-account defaults, Arabic search, locale-aware notifications, and Flutter gen-l10n. Keep DB migration unexecuted until reviewed; preserve existing user locale values. Then implement shared foundation and web/admin in focused, testable increments.

## Existing project constraints remain in force

- Feature -> develop -> main, preserve branch history, exact-head CI.
- Keep the current post-PR #359 browser acceptance work separate; do not destabilize its test target with an unreviewed localization deployment.
- No production backend/database launch or production data writes.
- No migrations/seeds/backfills or staging business-data writes without a reviewed rollout plan.
- RLS/grant/security-policy review remains deferred and must not be mixed into localization.
- Do not change payment/shipping providers, secrets or worker flags as part of localization.

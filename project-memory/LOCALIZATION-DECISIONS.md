# SCS Platform — Arabic-first localization decision

**Decision date:** 2026-12-28  
**Status:** Approved product direction; architecture documented; implementation not yet started.

## Owner decisions

- Default locale: Arabic (`ar`).
- Supported locales: Arabic (`ar`) and English (`en`).
- Scope: Buyer Web, Merchant Portal, Admin Portal and Mobile.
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
- Catalog API already accepts and persists optional `titleAr`/`descriptionAr` for products, `titleAr` for variants and `altTextAr` for media; inspect web/mobile forms and publication completeness.
- `identity.service.ts` explicitly writes `locale: 'en'` when creating a phone-OTP account; changing the schema default alone is insufficient.
- `NotificationsService` contains English-only templates and renders them without resolving the recipient locale.
- Notification templates are currently hard-coded in English and need locale-aware rendering.
- Typed, namespaced Arabic and English catalogs with CI key parity and missing-key checks.
- Root document `lang`/`dir` must be server-rendered to prevent direction flash/hydration mismatch.
- CSS logical properties, Arabic-capable typography, bidi isolation for LTR identifiers and explicit locale-aware formatting.
- Bilingual catalog content requires a schema/API/search audit before choosing a backwards-compatible translation data model.

## Confirmed source observations

At main release commit `f14a6916c4ff29230838271f294a9012e3010f8f`:
- `apps/web` and `apps/admin` use Next.js 14.2.5 and App Router root layouts.
- Both root layouts currently hard-code `lang="en"` and `dir="ltr"`.
- Both use Inter with Latin-only font subsets.
- Both consume `@scs/ui-kit`; its package entry point did not expose localization functionality in the bounded audit.
- Flutter app is under `mobile/`; `mobile/pubspec.yaml` already includes `flutter_localizations`, `intl`, Riverpod and GoRouter, with `flutter: generate: true`. `mobile/lib/core/app.dart` currently creates `MaterialApp.router` without localization delegates or supported locales. No `l10n.yaml` or standard `lib/l10n/app_*.arb` catalogs were found.
- No product schema, migration, profile preference, mobile implementation or API localization changes have been made by this decision.

## Work status and next step

- Architecture/implementation plan: documented in `docs/architecture/LOCALIZATION-ARABIC-FIRST-RTL.md`.
- Implementation: not started.
- Database migrations/backfills: not authorized or performed.
- Next: Phase 0 source audit of Flutter locale/settings integration, web route/auth architecture, existing paired Arabic catalog fields and their DTO/form wiring, all account-creation paths for `users.locale`, Arabic search indexing/query behavior, and notification template delivery. Then implement shared foundation and web/admin in focused, testable increments.

## Existing project constraints remain in force

- Feature -> develop -> main, preserve branch history, exact-head CI.
- Keep the current post-PR #359 browser acceptance work separate; do not destabilize its test target with an unreviewed localization deployment.
- No production backend/database launch or production data writes.
- No migrations/seeds/backfills or staging business-data writes without a reviewed rollout plan.
- RLS/grant/security-policy review remains deferred and must not be mixed into localization.
- Do not change payment/shipping providers, secrets or worker flags as part of localization.

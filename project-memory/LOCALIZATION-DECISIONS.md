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

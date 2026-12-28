# SCS Platform localization source audit — 2026-12-28

**Scope:** source-only inspection of `develop` at architecture merge `e4b21fb7f81bdf656bb5f5092fc916911e2e455e`. No runtime code, database or environment was changed by this audit.

## Application topology
- Buyer and Merchant Portal are the same Next.js 14.2.5 app: `apps/web`; merchant routes live under `apps/web/src/app/merchant`.
- Admin is a separate Next.js 14.2.5 app: `apps/admin`.
- Mobile is Flutter under `mobile/`, with Riverpod and GoRouter.
- API is NestJS 10 + Drizzle + PostgreSQL.
- Both web root layouts hard-code `lang="en"`, `dir="ltr"`, and Inter's Latin subset. Neither app currently has middleware.
- Both web apps use `@scs/ui-kit`; no localization package or Next.js i18n integration currently exists.

## Locale preference and identity
- Drizzle `users.locale` exists, non-null, with database/ORM default `en`.
- `IdentityService` explicitly writes `locale: 'en'` in both phone-OTP and email-OTP new-user creation paths.
- `GET/PATCH /v1/me` already exposes and updates locale. Buyer Account UI already has an Arabic/English selector but its initial unsaved form fallback is `en`.
- `UpdateProfileDto.locale` currently accepts any string up to eight characters; it does not constrain to supported `ar`/`en`.
- Flutter profile UI reads and updates `UserProfile.locale`, defaults its local preference to `ar`, and sends it on profile update. Flutter `MaterialApp.router` does not yet receive localization delegates or supported locales.

## Bilingual catalog
- Existing schema fields include product `title_ar`/`description_ar`; category and brand `name_ar`; variant `title_ar`; media `alt_text_ar`; and Arabic taxonomy labels/options.
- Product API create inputs accept optional `titleAr`/`descriptionAr`; service persists them.
- Merchant Product Studio's identity step already renders Arabic product-title and description inputs with `dir="rtl"`.
- Other product edit, import/export, Admin taxonomy/product editors, mobile forms and buyer-facing localized field selection still need an end-to-end pass.
- Arabic catalog content is optional in the existing data model. Publication/completeness rules are not enforced yet.

## Search
- Migration `infra/drizzle/migrations/0007_search.sql` defines immutable `normalize_arabic()`.
- Current `SearchService` full-text, trigram score and substring predicates inspect `p.title` only; they do not search `p.title_ar`. Arabic normalization therefore does not make Arabic product titles searchable through this path.
- Before changing indexes, inspect the actual 0007 indexes and later migrations, then add Arabic title to both search and count predicates and validate query plans in disposable CI PostgreSQL.

## Notifications
- `NotificationsService.TEMPLATES` contains English-only strings and `send()` calls `template.render(data)` without resolving the user's `users.locale`.
- IN_APP notifications are persisted and emitted through realtime. SMS/PUSH/WhatsApp adapters currently mark notifications NOT_CONFIGURED; do not enable or call providers as part of localization.
- Locale-aware template rendering must cover both regular `send()` and the outbox IN_APP path, preserving transaction/idempotency semantics.

## Route/RTL integration risks
- No middleware exists in either web app. Locale routing must preserve route paths, query parameters, deep links and auth callbacks.
- Merchant route authorization and Admin active-nav logic inspect `usePathname()` and assume unprefixed paths. Introduce and test a shared locale-prefix normalization helper before enabling rewrites.
- Existing styles include physical left/right positioning and spacing. A repository-wide RTL audit is still required; changing document direction alone is not full RTL support.
- Arabic typography, locale-aware formatting and mixed-direction identifier isolation are not yet wired app-wide.

## Immediate implementation sequence
1. Land the pure `@scs/i18n` shared foundation and unit tests; keep it non-invasive.
2. Integrate web routing, SSR `lang/dir`, preference persistence and language switchers with path-guard tests.
3. Validate API locale allowlist and make only new-account defaults Arabic; preserve existing account values. Add a reviewed migration changing the column default only; do not mass-update data.
4. Correct Arabic product search and index strategy.
5. Add locale-aware notification templates without activating external providers.
6. Wire Flutter gen-l10n/ARB, Riverpod locale state and RTL; then migrate user-visible strings app by app.
7. Complete visual/accessibility and end-to-end tests in both locales.

## Safety
- No migrations, seeds, backfills, staging business-data writes, provider calls, RLS/grant changes or deployments were performed.
- The separate database RLS/security review remains deferred.

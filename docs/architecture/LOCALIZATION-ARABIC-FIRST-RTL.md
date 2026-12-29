# Arabic-First Localization Architecture (AR/EN)

**Status:** Shared foundation, Web/Admin locale routing, API locale contract and Flutter localization foundation merged to develop; broad UI/catalog/notification localization and acceptance remain in progress.  
**Decision owner:** Project owner  
**Decision date:** 2026-12-28  
**Target applications:** Buyer + Merchant Web (one Next.js app with `/merchant` route group), Admin Web (separate Next.js app), Flutter Mobile  
**Default locale:** `ar` (Arabic)  
**Supported locales:** `ar`, `en`

## 1. Product decisions

The product is Arabic-first and fully bilingual:

- New visitors and users without a saved preference start in Arabic.
- English remains a complete first-class locale.
- Users can switch between Arabic and English.
- Buyer, merchant, admin and mobile experiences are all in scope.
- Product and merchant-managed catalog content must support Arabic and English, not just translated interface labels.
- Arabic pages use RTL; English pages use LTR.
- A saved explicit user preference takes precedence over browser-language detection.
- Existing account, authorization, pricing, order and business rules must not change as a side effect of localization.

## 2. Initial source audit findings

The following are confirmed from the current `main` source at release commit `f14a6916c4ff29230838271f294a9012e3010f8f`:

- The root workspace uses pnpm 9.15.9 and Turborepo.
- Buyer and Merchant Web share `apps/web`, Next.js 14.2.5; Merchant Portal is the `/merchant` route group, not a separate deployable Next.js app.
- Admin is `apps/admin`, Next.js 14.2.5.
- Both applications use `src/app/layout.tsx` and therefore the App Router layout convention.
- Both root layouts currently hard-code `lang="en"` and `dir="ltr"`.
- Both use Inter with Latin-only font subsets.
- Both applications consume the shared `@scs/ui-kit` package.
- The shared UI kit currently exports design tokens, icons, common controls, layout primitives and toast support, but no localization API was visible in its package entry point.
- The Flutter application is under `mobile/` (`mobile/pubspec.yaml`, `mobile/lib/main.dart`, `mobile/lib/core/app.dart`). It uses Flutter SDK >=3.22, Riverpod, GoRouter, `flutter_localizations` and `intl`; `flutter: generate: true` is enabled. `ScsApp` currently builds `MaterialApp.router` without localization delegates or supported locales. The profile screen already reads and updates the API locale, defaulting its local selection to Arabic, but this preference is not yet applied to the app-wide MaterialApp direction or generated localization delegates. No `mobile/l10n.yaml` or standard `lib/l10n/app_*.arb` catalog was found in the bounded audit.
- The API is a NestJS 10 modular monolith using Drizzle ORM and PostgreSQL.
- `users.locale` already exists, is non-null, and currently defaults to `en`; Arabic-first behavior therefore needs coordinated app/API/schema default handling for new accounts while preserving existing saved preferences.
- The catalog already has several Arabic twin columns: products (`title_ar`, `description_ar`), categories (`name_ar`), brands (`name_ar`), variants (`title_ar`), product media (`alt_text_ar`), attribute definitions/groups/options and product types. Do not add a parallel translation table before auditing the existing fields and their end-to-end use.
- `SearchService` documents full-text and trigram search with Arabic normalization via migration `0007_search`, but the inspected full-text/trigram/substring predicate currently applies to `p.title` only; `p.title_ar` is not included in that predicate. Product search therefore needs a specific Arabic-title query/index correction, not just locale-aware display.
- Catalog API inputs already accept optional `titleAr` and `descriptionAr` for products, `titleAr` for variants and `altTextAr` for media; the catalog service persists product Arabic fields. Merchant Product Studio already exposes Arabic product-title and description inputs with `dir="rtl"`; other edit/import/admin surfaces and translation completeness/publication behavior still need review.
- Buyer Web's Account page already exposes a locale selector and PATCHes `/v1/me`; its local form fallback is currently `en`. `UpdateProfileDto` accepts any string up to eight characters rather than restricting locale to the supported `ar`/`en` set.
- No Next.js middleware file was found in either app. The route trees are currently flat. Merchant route authorization uses `usePathname()` and permission checks against unprefixed `/merchant/...` paths; Admin navigation also uses `usePathname()`. Any locale-prefixed route/rewrite strategy must normalize paths before these checks and preserve auth callback/return URLs.
- `identity.service.ts` explicitly creates new users through both phone-OTP and email-OTP flows with `locale: 'en'`; changing only the Drizzle column default would not make Arabic the new-account default. Both paths must be changed consistently.
- The notification template registry currently contains hard-coded English titles and bodies; `NotificationsService.send()` renders a template without first resolving the recipient locale. Notification rendering needs locale-aware templates.
- The repository's `project-memory/START-HERE.md` exists. The expected separate `HANDOFF.md`, `CURRENT-STATE.md` and `IMPLEMENTATION-ROADMAP.md` paths were not found at those exact paths during this audit; do not invent their contents.

These findings are not a complete source audit. Route structure, middleware, auth flows, product schema, API contracts, mobile runtime and all hard-coded UI strings still require inspection before implementation.

## 3. Architecture principles

### Foundation implementation checkpoint (2026-12-28)

- PR #360 merged the architecture and owner decisions to `develop` (merge commit `e4b21fb7f81bdf656bb5f5092fc916911e2e455e`). Exact PR head `405781bd3f5f2450c33bbdba6f5833cb5f5e1bf9` passed all 10 mandatory CI jobs; staging release was skipped.
- The first implementation slice is a dependency-light, framework-neutral `@scs/i18n` workspace package. It centralizes locale IDs, Arabic default, direction, locale negotiation, bilingual field fallback, shared terminology and explicit-locale Intl formatting. It does not yet switch app defaults or route traffic until platform integration and path-guard behavior are tested.


### Web/Admin routing and shell checkpoint (2026-12-28)

- PR #361 merged the shared `@scs/i18n` package to develop (merge commit `7f6bf38ba024b143eb640018407b3d21c8b7010d`); exact-head CI run `52274423601` passed all 10 executed jobs.
- PR #362 implements locale-prefixed public URLs in both Next.js applications using middleware rewrite into the existing flat App Router tree. It sets a request locale header for server rendering, persists guest selection in the `scs_locale` cookie, and resolves explicit URL locale before cookie, browser language and Arabic default.
- Both root layouts read the request locale and render the correct root `lang` and `dir` before first paint. Web navbar and Admin sidebar have route-preserving language controls.
- Merchant route authorization, Admin auth public-route checks and Admin active-navigation checks normalize locale-prefixed paths with `stripLocalePrefix`. Permission requirements and API authorization are unchanged.
- PR #362 is not yet merged; latest head `7249afda444dda3e5ee85bc29a10d5c812730cdd`. Exact-head CI and browser behavior must be verified before merge. The switcher currently persists a guest cookie only; authenticated profile preference persistence is a later step.
- This is routing and shell plumbing, **not complete Arabic translation or RTL remediation**. Existing app strings remain largely English, and sidebars/forms/tables/charts/CSS still need RTL review. No staging deploy or database operation was performed.

### 3.1 One localization contract, platform-specific adapters

Create a small shared workspace package, proposed name `@scs/i18n`, for framework-neutral contracts:

- Supported locale identifiers and default locale.
- Locale parsing/validation and fallback policy.
- Message-key types and shared terminology where appropriate.
- Locale-aware number, date and currency formatting helpers that accept explicit locale and currency.
- Direction metadata (`ar => rtl`, `en => ltr`).
- Shared validation helpers and test fixtures.

Do not put Next.js server APIs or Flutter APIs in this framework-neutral package.

Web and Admin can use a Next.js App Router-compatible adapter (recommended evaluation: `next-intl`, pinned to a version compatible with the repository's Next.js 14 baseline). Mobile is Flutter, and its existing `flutter_localizations` and `intl` dependencies plus `generate: true` make Flutter's built-in gen-l10n/ARB workflow the preferred starting point. Add `l10n.yaml`, Arabic and English ARB catalogs, generated `AppLocalizations`, `localizationsDelegates`, `supportedLocales` and locale-aware `MaterialApp.router` configuration. Persist mobile locale using the existing preferences layer after its current settings/provider design is audited. All adapters must consume the same locale identifiers, message-key conventions and approved terminology.

Do not add competing localization libraries to each app without a documented reason.

### 3.2 URL and locale resolution

For Buyer + Merchant Web and Admin, the target URL contract is explicit locale-prefixed routes:

- `/ar/...` for Arabic.
- `/en/...` for English.

Arabic is the default for new visits. The root route should resolve to the saved preference when present, otherwise Arabic. A deliberate language switch updates the locale route and persists the preference. A valid explicit locale in the URL must not be silently overridden by stale browser state. Because existing route trees are flat and path-based permission/navigation checks exist, implement a shared locale-path normalization helper and test those guards before enabling middleware rewrites; do not move the entire route tree or bypass authorization.

Preserve query parameters and the current logical page when switching locale. Preserve deep links, auth callback routes and return URLs. Add redirects or compatibility handling for existing unprefixed URLs only after enumerating current routes and auth callbacks. Do not introduce redirect loops.

For Admin, locale prefixes must not weaken authentication or authorization. Middleware is for locale negotiation and routing, never a replacement for API authorization.

### 3.3 Locale preference

Resolution precedence:

1. Valid locale explicitly present in the URL.
2. Saved authenticated-user locale preference, when no explicit locale is present.
3. Saved guest preference (cookie or equivalent).
4. Browser `Accept-Language` only when no saved preference exists; default to Arabic if there is no supported match.

Persist the chosen locale for authenticated users through the existing `users.locale` field (already present in the Drizzle identity schema) via the existing PATCH `/v1/me` profile flow. Its current database default and both OTP account-creation paths use `en`; change the default for new users to `ar` only through a reviewed, backward-compatible migration and matching registration/API defaults. Preserve existing users' saved locale values; do not mass-update existing accounts. Guests should use a same-site, secure cookie with appropriate expiry and consent/security behavior. Avoid introducing a new auth/session mechanism.

### 3.4 Translation catalogs

Use typed, namespaced message catalogs. Separate app-specific namespaces (buyer, merchant, admin, mobile) from shared terminology (common, validation, dates, order statuses, currencies). Avoid one enormous dictionary. Establish one canonical translation-key/terminology inventory and a build-time parity check across Next.js catalogs and Flutter ARB output; do not maintain independently edited translations that can drift.

Requirements:

- No visible user-facing strings hard-coded in components after migration.
- No silent fallback for missing production keys; CI must detect missing keys.
- English and Arabic catalogs must have matching required keys.
- Rich text and interpolation must be safe and typed.
- Translation keys must be stable and semantic, not based on English sentences.
- Keep server and client message loading scoped to the active route/namespace to avoid shipping every catalog to every page.
- Translation review must be performed by a fluent Arabic reviewer; machine-generated draft translations are not final copy.

### 3.5 RTL and layout

Set `lang` and `dir` on the document root from the active locale on the server, before first paint. Avoid client-only direction changes that cause hydration mismatch or layout flash.

Use CSS logical properties throughout shared UI and app styles:

- `margin-inline`, `padding-inline`, `inset-inline`
- `border-inline`, `text-align: start/end`
- `inline-size`, `max-inline-size`
- `border-start-start-radius`, `border-end-end-radius`

Avoid using left/right as layout primitives. Audit absolute positioning, transforms, grid/flex ordering, sidebars, drawers, dropdown alignment, tables, pagination, breadcrumbs and charts. Do not blindly mirror semantic icons (e.g. currency, media controls, logos); direction-sensitive arrows and navigation affordances may need mirroring.

Use `dir="ltr"` or Unicode bidi isolation for values that must remain LTR inside Arabic screens: email addresses, URLs, phone numbers, SKUs, product codes, tracking numbers, and mixed-language identifiers. Test copy/paste and screen-reader output as well as visual alignment.

### 3.6 Typography

Use an Arabic-capable font with Arabic and Latin glyph coverage, weights and subsets verified. Noto Sans Arabic is the proposed baseline; retain an appropriate Latin face for English and mixed content. Prefer self-hosted or build-time bundled font assets to avoid runtime font-service dependencies. Verify font licensing and include license notices where required.

Do not assume that changing the font alone makes the UI RTL-ready.

### 3.7 Formatting and business data

Use `Intl.NumberFormat` and `Intl.DateTimeFormat` with an explicit active locale. Currency formatting must also receive the actual ISO currency code; never infer currency from locale. Preserve existing money precision/minor-unit contracts and calculations.

Keep internal timestamps, decimal amounts, IDs, phone numbers and currency codes in canonical machine formats. Localize only presentation. Avoid converting stored values into localized strings.

Use Gregorian dates for operational business records unless a separately approved product requirement calls for an additional calendar. Keep timezone handling explicit and unchanged.

Arabic-Indic digits may be used in Arabic presentation where appropriate, but identifiers, SKUs, phone numbers and tracking codes should retain stable readable formatting. Do not transform identifiers.

## 4. Bilingual product and merchant content

UI translation alone does not satisfy the product decision. The catalog must be able to store and return Arabic and English content.

Before selecting a schema, audit current product, category, brand, store and attribute models, API DTOs, search/indexing, imports, exports, POS/invoice flows and existing records.

Preferred data-model direction, subject to that audit:

- Keep canonical product identity, SKU, inventory, prices, currency, seller ownership and operational fields in their existing records.
- Prefer the existing paired canonical/Arabic fields already present in the Drizzle catalog schema (for example `title`/`titleAr`, `description`/`descriptionAr`, `name`/`nameAr`, `title`/`titleAr` for variants and `altText`/`altTextAr` for media). First trace these fields through create/update DTOs, validation, import/export, product cards, APIs, buyer/merchant/admin forms and search. Add missing paired columns or a normalized translation table only where the audit proves the current model cannot represent the required bilingual content; do not create a competing translation model unnecessarily.
- Start with product display name and description; assess category names, brand display names, attribute labels/values, store name/about text, SEO metadata and notification content for inclusion.
- Avoid duplicating prices, inventory, SKU, ownership or order state by locale.
- Preserve existing API consumers with backwards-compatible DTO/response behavior. Existing `*_ar` fields are optional today in the inspected schema, so define publication/read fallback behavior and a controlled completeness policy before requiring Arabic content.
- For a requested locale, return that translation when present and expose translation completeness/fallback metadata to merchant/admin editing surfaces.
- Allow drafts to be saved while translations are incomplete if the current business model supports drafts. Define a clear publication rule so Arabic-first buyer experiences do not silently show blank or untranslated required fields.
- Merchant create/edit forms should let the merchant enter both languages and see translation completeness. Admin must be able to review both.
- Search must index both locales and return locale-appropriate results. The current inspected search predicate only searches `p.title` despite returning `titleAr` in result cards; extend full-text, trigram and substring search to Arabic title fields, and audit generated vectors/indexes, normalization and query plans before implementation.

Do not create or run a migration until the current schema, migration conventions, backfill strategy and release workflow are reviewed. No staging or production data writes are authorized by this architecture document.

## 5. API, validation and notifications

- API responses should carry locale-independent canonical values wherever possible; presentation translation belongs at the client boundary.
- Server-generated user-facing errors and notification templates must support locale selection based on the user's saved preference or an explicitly supplied request locale.
- Never trust a client-supplied locale for authorization, pricing, tax, currency conversion or business decisions.
- Validation codes should be stable and translatable; avoid parsing English error strings.
- Email/SMS templates need Arabic and English variants, RTL-safe HTML, plain-text alternatives and reviewed fallback behavior.
- Logs, audit records, event names, enum values and machine integrations remain language-neutral.
- Preserve existing API contracts and mobile compatibility during rollout.

## 6. Testing and quality gates

Add automated checks for:

1. Catalog key parity: every required key exists in both Arabic and English.
2. No missing-key fallback in production builds.
3. Locale routing, default Arabic behavior, explicit URL precedence and saved preference.
4. SSR document `lang`/`dir` correctness with no hydration mismatch or direction flash.
5. Auth, deep links, callback URLs and route switching.
6. RTL layout coverage for shared UI, navigation, forms, modals, tables, charts and responsive breakpoints.
7. Mixed-direction values: email, phone, URL, SKU, product code and tracking number.
8. Number, currency and date formatting without changing stored values or arithmetic.
9. Bilingual catalog create/edit/read/search and translation fallback/completeness.
10. Accessibility: keyboard navigation, focus order, labels, screen readers and contrast in both directions.
11. Mobile layout, navigation, push/in-app notifications and platform-specific direction behavior.
12. Visual regression screenshots for critical Buyer, Merchant and Admin flows in both locales.

Run existing unit, integration, web/admin, mobile, boundary and build CI suites. Do not repeat already-passed tests unless source changes affect them.

## 7. Phased implementation plan

### Phase 0 — Complete source and product audit (first)
- Map all applications and route trees; Flutter is confirmed under `mobile/`, so inspect its route, settings and Riverpod preference architecture.
- Trace existing Arabic catalog columns (`titleAr`, `descriptionAr`, `nameAr`, `altTextAr` and taxonomy equivalents) through API DTOs, services, imports, cards and client forms; identify which fields are already fully supported and which are only partially wired.
- Audit the existing `users.locale` default (`en`) and every registration/profile update path before changing the default for new accounts.
- Verify and correct the Arabic search index/query paths; current service normalizes Arabic but the inspected product search predicate searches `p.title` without `p.title_ar`.
- Trace all user creation paths; the phone-OTP path explicitly writes `locale: 'en'`, overriding the schema default.
- Replace English-only notification template rendering with a design that selects approved Arabic/English content using the recipient's locale.
- Inventory current localization, hard-coded strings, date/currency helpers and CSS left/right usage.
- Audit auth, cookies, middleware, profile preferences and URL callbacks.
- Audit product/category/store/attribute schemas, API contracts, search, imports/exports and notification templates.
- Record compatibility risks and affected tests.
- Deliver an audit report before choosing schema migrations or mass component changes.

### Phase 1 — Shared foundation
- Add `@scs/i18n` contracts, typed locale IDs, default Arabic and direction metadata.
- Add complete shared terminology and key-parity CI.
- Add server-resolved locale context and locale switcher contract.
- Establish Arabic typography and CSS logical-property conventions.
- Add localization lint/check scripts and test fixtures.

### Phase 2 — Buyer Web
- Introduce `/ar` and `/en` routes without breaking existing links.
- Migrate root layout, navigation, authentication and core buyer flows.
- Localize catalog display, search, cart, checkout, orders and account pages.
- Validate RTL at desktop/tablet/mobile widths.

### Phase 3 — Merchant Portal
- Localize onboarding, store profile, catalog, bilingual product editing, inventory, pricing and order workflows.
- Add translation completeness and preview for merchant-managed content.
- Preserve business calculations and permissions.

### Phase 4 — Admin Portal
- Localize shell, navigation, dashboards/KPIs, analytics, merchant review, user management, tables, filters, forms and operational actions.
- Ensure charts and data visualizations remain semantically correct in RTL.
- Test admin permission boundaries in both locales.

### Phase 5 — Catalog/API/data support
- After schema audit, implement backwards-compatible translation storage and APIs.
- Complete end-to-end wiring of existing Arabic product/category/brand/variant/media/taxonomy fields through DTOs, forms, imports and APIs; add only the missing paired fields identified by audit.
- Add Arabic title to product full-text/trigram/substring search and validate index/query performance; extend import/export support for both languages.
- Backfill existing content using a controlled, reviewed process; do not invent translations or overwrite merchant text.

### Phase 6 — Mobile (Flutter)
- Add `mobile/l10n.yaml` and canonical Arabic/English ARB catalogs; configure Flutter gen-l10n.
- Wire generated `AppLocalizations`, `GlobalMaterialLocalizations`, `GlobalWidgetsLocalizations` and `GlobalCupertinoLocalizations` into `MaterialApp.router`.
- Set supported locales and a locale-aware app delegate/provider; default to Arabic and persist an explicit user choice through the existing settings/preferences pattern.
- Audit and correct RTL behavior in GoRouter navigation, drawers, forms, cards, lists, dialogs, icons, images, charts and responsive layouts.
- Use `intl` for locale-aware number/date/currency display while keeping canonical values unchanged.
- Validate device-level layout, keyboard, safe areas, notifications, push content and deep links in both locales.

### Phase 7 — Notifications and operational content
- Refactor the current English-only notification template registry to resolve each recipient's `users.locale` and render reviewed Arabic/English titles and bodies for in-app, push, SMS and email channels.
- Localize user-facing API errors and system messages.
- Keep logs and machine-readable operational records language-neutral.

### Phase 8 — Bilingual acceptance and release
- Execute complete Buyer, Merchant, Admin and Mobile workflows in Arabic and English.
- Include role/tenant isolation, auth callbacks, mixed-direction values, accessibility and visual regression.
- Promote feature work through feature branch -> develop -> main with exact-head CI.
- Deploy to staging only after the existing release/acceptance gates permit it; production rollout requires the separate production-readiness approval process.

## 8. Rollout and safety constraints

- Implement behind a controlled locale rollout where necessary; Arabic is the product default once the release is accepted.
- Keep English available and complete.
- Do not change production environment variables, secrets, DNS, payment/shipping providers or worker flags as part of localization.
- Do not run database migrations, seeds, backfills or staging/production data writes until schema review and an explicit rollout plan are complete.
- Do not alter RLS, grants or database roles as part of localization. The separate database security review remains its own production gate.
- Do not weaken auth or authorization to accommodate locale routing.
- Do not merge or deploy untested RTL changes directly to main.

## 9. Definition of done

Localization is complete only when:

- Arabic is the default for new users and guests.
- English is complete and switchable.
- All four applications support both locales.
- Arabic screens render RTL from first paint; English screens render LTR.
- All user-facing strings are translated and key parity is enforced in CI.
- Product/catalog content can be authored, stored, searched and displayed in both languages.
- Existing prices, inventory, orders, IDs, auth and permissions remain unchanged in meaning.
- Mixed-direction values remain readable and copyable.
- Arabic and English end-to-end acceptance suites pass.
- Accessibility and responsive RTL checks pass.
- Release evidence and project memory are updated.

## 10. Open questions to resolve during Phase 0 (not blockers for this architecture)

- Whether the existing Flutter app needs a new locale-preference provider or can extend an existing settings provider; exact RTL coverage of current screens.
- How the existing `users.locale` field is set/read across registration, profile updates, web sessions and mobile preferences.
- Existing product/category/store/attribute schema and current API response contracts.
- Current search/indexing technology and multilingual analyzer support.
- Which merchant-managed fields must be bilingual at launch versus a later phase.
- Whether the product requires a Hijri calendar in addition to Gregorian operational dates.
- Which Arabic terminology/translation reviewer will approve customer-facing wording.


## Integrated implementation checkpoint — 28 December 2026

- PR #362 merged Web/Admin locale-prefixed routing and SSR direction; exact-head CI `52279281561` passed all 10 mandatory jobs.
- PR #363 merged API locale allowlist, Arabic defaults for both new-account flows and migration `0086` for future inserts only; exact-head CI `52279160945` passed all 10 mandatory jobs. Migration was not applied outside disposable CI.
- PR #364 merged Flutter ARB/localization delegate and persisted locale foundation; exact-head CI `52279407898` passed all 10 mandatory jobs. Screen-by-screen translation remains outstanding.
- PR #365 is implementing authenticated profile synchronization from the Web/Admin locale switchers; guest preference remains cookie-only. Exact-head CI pending at this checkpoint.
- Consolidated develop push run `52284610195` was pending after the PR #362–#364 merges. No staging deployment, DB migration, seed, data backfill, provider action or production release was performed.
- Next: merge PR #365 after exact-head CI, then complete UI catalogs, RTL remediation, bilingual catalog/search, notifications and full Arabic/English acceptance before any main promotion.

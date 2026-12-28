# Current state — 28 December 2026 (post-merge)

## Git and CI
| Item | State |
|---|---|
| Main | `f14a6916c4ff29230838271f294a9012e3010f8f`; unchanged |
| Develop | `a3c5cfc9bdb60f22c5279166dbad3844306ef620` |
| PR #366 | Merged `940c99eb12726ef9eb09351e44825b328a58147a`; exact-head CI #52297916955, 10/10 required jobs passed |
| PR #365 | Merged `a3c5cfc9bdb60f22c5279166dbad3844306ef620`; exact-head CI #52285251519, 10/10 required jobs passed |
| Develop push CI | #52300760670 was pending at last check; confirm terminal result and release job skipped |

## Localization
- Integrated: shared `@scs/i18n`; Buyer/Merchant and Admin locale-prefixed routing, cookie preference and SSR `lang`/`dir`; API `ar|en` locale contract and Arabic defaults for new registrations; Flutter localization delegates/ARB foundation; authenticated locale-switcher persistence.
- Authenticated shell locale changes persist via `PATCH /v1/me`; guests use the locale cookie. Existing saved user locale preferences are preserved.
- Migration `0086_users_locale_default_arabic.sql` changes the default for future inserts only. It was applied to staging by unintended release #52284610195; do not reapply or run additional migrations without controlled release review.
- Outstanding: Buyer/Merchant/Admin screen translations; full RTL logical CSS, Arabic typography and bidi/accessibility audit; bilingual product/category/brand/variant/media edit/display/import/export; Arabic product search; localized notification templates; broad Flutter screen translations; end-to-end acceptance.

## Staging incident
Two unintended releases occurred because CI automatically invoked release on successful pushes to develop. The second release applied migration 0086, ran RBAC seed, deployed Render and retired runtime roles with grant/default-privilege revocations. See `docs/operations/STAGING-RELEASE-INCIDENT-2026-12-28.md`. PR #366 now requires manual dispatch with explicit opt-in. No rollback or grant restoration has been attempted. Do not manually dispatch the release workflow.

The user-supplied staging audit reports RLS disabled on 111/111 tables, plaintext OTPs in application logs, worker topology requiring tracing, and 55 foreign keys without covering indexes. These are separate workstreams; RLS/grant review remains deferred and no policy/privilege changes are authorized.

## Acceptance / release constraints
- Authenticated browser acceptance remains NOT ACCEPTED pending local-agent evidence for buyer, merchant, admin and role/permission workflows.
- Main is the user's testing branch; do not promote incomplete localization.
- No further staging migrations/seeds/backfills/business-data writes, provider calls, OTP sends, worker activation, production launch, RLS/grant changes or database recovery actions without separate reviewed authorization.
# SCS Platform current state — 28 December 2026

## Git and CI
| Item | State |
|---|---|
| Main | `f14a6916c4ff29230838271f294a9012e3010f8f` (PR #359); user testing branch |
| Develop | `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6` |
| PR #361 | Merged; shared `@scs/i18n`; exact-head CI `52274423601` successful |
| PR #362 | Merged at `385bdc4a15648194a1ee8ac2f91bf78a2372e3d0`; exact-head CI `52279281561` SUCCESS |
| PR #363 | Merged at `685115c25459cec37d543c1c8a43c81893f13471`; exact-head CI `52279160945` SUCCESS |
| PR #364 | Merged at `7d95b63ad32665a1d6ed7bb825b15fc8aa47d2f6`; exact-head CI `52279407898` SUCCESS |
| PR #365 | Open/draft; authenticated locale switcher persistence; head `4db732cef68f1f75c059814ae393a5e8165ff9c5`; exact-head CI pending |
| Develop push CI | Run `52284610195` pending on integrated develop head at last check |

Each PR #362–#364 run passed all 10 mandatory jobs; k6 and Trigger Staging Release were skipped. Do not substitute these PR runs for the pending consolidated develop push result.

## Localization status
- Owner decisions: Arabic default, English supported, Buyer Web + Merchant Portal + Admin + Flutter Mobile, bilingual product content.
- Shared `@scs/i18n` package is merged. It defines locales, Arabic default, direction, locale negotiation, bilingual-field fallback, common terminology, Intl formatting and bidi isolation.
- Web/Admin middleware now provides locale-prefixed `/ar` and `/en` URLs, cookie/browser negotiation, SSR document `lang`/ `dir`, route-preserving switchers and path normalization before permission/nav checks.
- API profile locale is restricted to `ar|en`; phone and email new-account paths default to Arabic. Buyer account profile changes persist locale only when explicitly selected. Migration `0086` changes the DB default for future inserts only; it has not been applied outside disposable CI validation.
- Flutter app uses ARB-generated delegates, Arabic-first locale state and SharedPreferences. The initial catalog contains common strings only; most mobile screens remain untranslated.
- PR #365 adds authenticated profile synchronization to shell switchers; until merged, account-page preference updates persist, but changing locale from the shell only updates the guest cookie.
- Still outstanding: Buyer/Merchant/Admin page translations, full RTL CSS/font/accessibility remediation, bilingual catalog completion and Arabic search, localized notifications, broad Flutter screen translations and end-to-end acceptance.
- Existing user locale values are not backfilled or mass-updated.

## Staging and acceptance
- Render `scs-api-staging` last verified LIVE on develop commit `7bb14d7b719f547b902ac24f2736181a96e5a842`; readiness HTTP 200; all four scheduled worker flags logged disabled.
- Render auto-deploy is disabled. No localization deployment or migration has occurred.
- Authenticated browser acceptance remains NOT ACCEPTED until buyer, merchant, admin and authorization workflows are tested by the local agent with evidence.
- Main remains the user's testing branch; localization must not be promoted to main until complete.

## Non-negotiable boundaries
No unreviewed DB migrations/seeds/backfills or staging business-data writes; no production API/database launch; no OTP/provider/payment/shipping/notification calls; no worker activation; no RLS/grant/security-policy changes. RLS review remains deferred.

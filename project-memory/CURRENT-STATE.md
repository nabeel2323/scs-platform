# SCS Platform current state — 28 December 2026

## Git and CI
| Item | State |
|---|---|
| Main | `f14a6916c4ff29230838271f294a9012e3010f8f` (PR #359) |
| Develop | `7f6bf38ba024b143eb640018407b3d21c8b7010d` (PR #361 merge) |
| PR #361 | Merged; shared `@scs/i18n` foundation; exact-head CI `52274423601` successful |
| PR #362 | Open/draft; web/admin locale routing shell; latest branch head `7249afda444dda3e5ee85bc29a10d5c812730cdd`; exact-head CI pending |

PR #362 initial run `52277658990` was queued on an earlier head and must not be treated as validation of the latest commit.

## Localization status
- Owner decisions: Arabic default, English supported, Buyer Web + Merchant Portal + Admin + Flutter Mobile, bilingual product content.
- Shared package `@scs/i18n` is merged to develop. It defines locales, Arabic default, direction, locale resolution, bilingual field fallback, common terminology, Intl formatting and bidi isolation.
- PR #362 adds locale-prefixed web/admin middleware, guest cookie preference, server-rendered `lang`/`dir`, language controls and normalized route checks.
- Not yet complete: authenticated profile persistence, API locale allowlist and account-creation defaults, UI translations, full RTL styling, bilingual product content/search, notifications and Flutter app localization.
- Do not update existing user preferences en masse.

## Staging and acceptance
- Render `scs-api-staging` last verified LIVE on develop commit `7bb14d7b719f547b902ac24f2736181a96e5a842`; readiness HTTP 200; all four scheduled worker flags logged disabled.
- Render auto-deploy is disabled. No localization deployment has occurred.
- Authenticated browser acceptance remains NOT ACCEPTED until buyer, merchant, admin and authorization workflows are tested by the local agent with evidence.
- Main remains the user's testing branch; localization must not be promoted to main until complete.

## Non-negotiable boundaries
No unreviewed DB migrations/seeds/backfills or staging business-data writes; no production API/database launch; no OTP/provider/payment/shipping/notification calls; no worker activation; no RLS/grant/security-policy changes. RLS review remains deferred.

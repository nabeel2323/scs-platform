# @scs/i18n

Framework-neutral localization contracts shared by Buyer/Merchant Web, Admin Web and Flutter.

- Product locales: `ar` and `en`; Arabic is the default for new visitors/accounts.
- Locale selection: explicit URL locale, then saved account/guest preference, then Arabic. Browser `Accept-Language` is intentionally ignored so new visitors start in Arabic.
- Direction: Arabic RTL, English LTR.
- Existing bilingual catalog fields are resolved with an explicit fallback result, so callers can detect English fallback on an Arabic screen.
- Number/date formatting requires an explicit locale. Currency formatting also requires an ISO 4217 code; it does not perform exchange-rate conversion or alter stored money.
- LTR identifiers can be wrapped in Unicode bidi isolates.

This package does not translate arbitrary app strings or automatically change document direction. Each platform adapter must load reviewed catalogs and apply `lang`/`dir` at its root. Missing production translation keys must be caught by CI.

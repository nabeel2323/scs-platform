# Currency minor-unit compatibility audit — 30 November 2026

## Status

**Merge blocker for PR #190.** The ISO country/currency reference-data work is preserved in draft PR #190, but its currency-specific 0/2/3-decimal arithmetic must not be merged until the platform's persisted money-unit contract is made explicit and backward compatible.

This is a source-level audit only. No database was queried, no historical rows were inspected, and no migration or staging operation was performed.

## Finding

The existing application has consistently used a fixed `/100` display and `*100` input convention across multiple currencies. The financial schemas store integer `*_minor` values and a currency code, but they do not persist a per-record minor-unit scale. Several schemas explicitly describe amounts as minor units / halalas, but there is no universal `currency_minor_units` or `scale_version` column in the relevant tables.

PR #190's initial port:
- changes shared web `formatMinor` and mobile `formatMinor` from fixed `/100` to ISO-specific scaling;
- changes selected new offer writes from `*100` to ISO-specific scaling;
- does not migrate historical amounts or add a scale snapshot to persisted price/order/payment records;
- does not update every money writer/reader across the full platform.

Therefore, historical values in currencies with 0 or 3 ISO minor units may be displayed at a different magnitude after the global formatter change. For example, a legacy KWD amount written as `major * 100` would be interpreted as `major * 1000` after the new formatter; a legacy JPY amount written as `major * 100` would be interpreted as `major * 1`. The exact impact on stored records is unknown because no database audit was run.

## Source inventory — money-bearing schema fields

| Domain | Fields (integer/bigint money values) | Currency/scale context |
|---|---|---|
| Merchant offers | `base_price_minor`, `compare_at_price_minor` | `merchant_offers.currency`; no scale column |
| Price lists | `price_tiers.unit_price_minor` | `price_lists.currency`; no scale column |
| Cart | `carts.total_minor`, `cart_items.price_minor`, `line_total_minor` | Cart schema does not snapshot a scale; line price is an offer/price snapshot |
| Orders | subtotal, discount, delivery fee, tax, total; order-item unit and line totals; financial breakdown amounts | `orders.currency` snapshots currency; no scale snapshot |
| Payments | amount, confirmed amount, payment/settlement gross, refund, commission, fee and net amounts | Payment/settlement currency fields; no scale column |
| Promotions | discount value, minimum order, maximum discount, applied discount | Store/promotion context; amount scale must be traced per write path |
| Shipping | base fee, minimum order, free-above threshold, override fee | Shipping method currency; no scale column |
| Returns/financial | requested/actual refund, commission reversal, reversal amount, expected/actual/delta, USD equivalent | Order/ledger currency fields and FX rate; no scale column |

The inventory is schema-level and not an exhaustive call-site or historical-data ledger. The next audit must trace every writer and reader for these fields.

## Source evidence

- `apps/api/src/modules/orders/order-pricing.ts` describes the platform convention as integer minor units (halalas) and computes amounts with integer arithmetic.
- `apps/api/src/modules/pricing/pricing.schema.ts` describes `unit_price_minor` as the smallest currency unit (halalas for SAR), while `price_lists.currency` is stored separately.
- `apps/api/src/modules/orders/orders.schema.ts` snapshots the order currency, but not a minor-unit scale.
- `apps/api/src/modules/payments/payments.schema.ts` stores integer minor amounts with currency codes, but no scale metadata.
- Existing web/mobile formatters used fixed `/100`; existing merchant offer creation paths used `*100`. The initial PR #190 changes shared formatters and only selected write paths.

## Additional source-level writer/reader callsites — 30 November 2026

A bounded follow-up inspected representative web entrypoints and API domain services on `develop`. This expands the evidence but is not yet a complete repository-wide callsite ledger.

| Area | Observed behavior | Compatibility implication |
|---|---|---|
| Web merchant offer creation | `apps/web/src/app/merchant/offers/page.tsx` converts major-unit input with `Math.round(Number(formPrice) * 100)`; offer display and revenue use shared `formatMinor`. | Existing writer remains fixed-2 even when the currency selector accepts other currency codes. |
| Web product studio | `apps/web/src/app/merchant/product-studio/steps/StepOffer.tsx` accepts a field explicitly labeled minor units and previews with `basePriceMinor / 100`. | UI assumes a 100-unit scale independent of selected currency. |
| Web price lists | `apps/web/src/app/merchant/pricing/page.tsx` displays tiers with `n / 100` and creates tier values with `Math.round(parseFloat(input) * 100)`. | Price-list read/write remains fixed-2. |
| Web cart and checkout | `apps/web/src/app/cart/page.tsx` and `apps/web/src/app/checkout/page.tsx` render item, line, delivery and totals through the shared `formatMinor`; cart totals aggregate integer line totals. | A global formatter change affects multiple persisted money domains, not only offer creation. |
| Web returns | `apps/web/src/app/returns/[id]/page.tsx` and `apps/web/src/app/merchant/returns/[id]/page.tsx` divide requested/actual refund values by 100 and label them SYP directly. | These views are both fixed-2 and hard-code a currency label instead of deriving the displayed currency from the record. This is a separate correctness issue to resolve before claiming full multi-currency UI support. |
| Web shipping configuration | `apps/web/src/app/merchant/shipping/page.tsx` labels base fee and thresholds as halalas and submits integer values directly. | The configuration UI exposes the fixed platform unit rather than an ISO-derived scale. |
| Shared web formatter | `apps/web/src/components/Shared.tsx` computes `minor / 100` and renders two decimal places. | The common display contract is fixed-2 across its callers. |
| API cart/order | `apps/api/src/modules/orders/cart.service.ts` snapshots the resolved tier's integer `unitPriceMinor`; `order-pricing.ts` explicitly documents integer minor units/halalas; `orders.schema.ts` snapshots currency but has no scale/version field. | Server-side snapshots preserve the integer but cannot later distinguish fixed-2 from ISO-scale values. |
| API price lists | `apps/api/src/modules/pricing/pricing.schema.ts` stores `price_lists.currency` separately from `price_tiers.unit_price_minor`; `pricing.service.ts` writes the supplied integer tier value without a currency-scale conversion. | The API relies on callers to agree on the unit convention; the schema does not record that convention. |
| API payments and settlements | `apps/api/src/modules/payments/payments.schema.ts` stores integer amounts and currency codes for payments, refunds and settlement aggregates without scale metadata; `payments.service.ts` validates integer minor amounts. | Financial records preserve currency identity but not the scale used to interpret their integer amounts. |
| API returns and reversals | `apps/api/src/modules/returns/returns-financials.ts` and `commission-reversal.service.ts` perform exact integer/BigInt proportional calculations; `financial.schema.ts` stores currency alongside reversal and adjustment amounts without scale metadata. | Arithmetic remains exact in integer units but cannot repair an inconsistent upstream scale contract. |
| API shipping | `apps/api/src/modules/shipping/shipping.schema.ts` stores fee/threshold integers and a currency code; `shipping-cost.resolver.ts` compares and returns those integers without scale conversion. | Shipping fees must use the same canonical unit as order subtotals and merchant configuration. |
| Settlement adjustment | `apps/api/src/modules/returns/settlement-adjustment.service.ts` includes a fixed `thresholdMinor: 1000` annotated as $10.00 in cents. | This is additional evidence of fixed-2 assumptions in a financial policy threshold; any scale redesign must review thresholds and rounding rules, not just formatters. |

### Follow-up findings

1. The incompatibility is not limited to PR #190's changed formatter and offer writer. Existing web offer creation, price-list creation, product-studio previews, shipping configuration, and refund views continue to encode fixed-2 assumptions.
2. API services largely accept and propagate integer amounts without applying a currency conversion. That is internally consistent only if every producer agrees on one canonical unit. Adding ISO scale to a selector does not automatically make these service boundaries ISO-aware.
3. The two returns detail pages hard-code `SYP` while the surrounding order/payment/settlement model is multi-currency. Treat this as a separate UI correctness item; do not silently fold it into a currency-scale migration without tracing API response contracts and legacy records.
4. A complete audit still needs a repository-wide search of all amount writers/readers, including mobile, admin, promotions/discounts, taxes, and any indirect API DTO/client adapters. No claim of exhaustive coverage is made here.

No database was queried, no rows or currency distribution were inspected, and no code, migration, or runtime behavior was changed as part of this source review.

### Additional admin and mobile callsites

A second bounded pass included the active `mobile/` tree and admin application (not the archived scratch copy under `.m73b6-scratch/`).

| Area | Observed behavior | Compatibility implication |
|---|---|---|
| Mobile shared formatter | `mobile/lib/models/models.dart` implements `formatMinor` as `minor / 100` with two decimal places. | The mobile app's common display path is fixed-2, not ISO-scale-aware. |
| Mobile offer creation/edit | `mobile/lib/screens/merchant/offer_create_screen.dart` converts base and compare-at major-unit inputs with `*100`; `offer_detail_screen.dart` displays edit values with `/100` and writes updates with `*100`. | Both mobile offer creation and edit remain fixed-2 across selected currencies. |
| Mobile cart/checkout/orders | `cart_screen.dart`, `checkout_screen.dart` and `order_detail_screen.dart` route cart, delivery, tax, order, refund and line-item amounts through `formatMinor`. | A shared formatter change affects mobile commerce and refund surfaces broadly. |
| Admin commission/settlement | `apps/admin/src/app/commission/page.tsx`, `settlements/page.tsx` and `settlement-adjustments/page.tsx` format integer values with `/100`. | Admin financial oversight also assumes fixed-2. |
| Admin payments/refunds | `apps/admin/src/app/payments/page.tsx` formats refunds with `/100` and defaults missing currency to SYP; `returns/[id]/page.tsx` divides refund values by 100. | Admin refund views repeat fixed-2 assumptions and fallback currency behavior. |
| Admin offer analytics | `apps/admin/src/app/offers-kpis/page.tsx` formats revenue with `/100`; `offers-trend/page.tsx` uses `/100` in its revenue formatter. | Analytics and KPI displays would also be reinterpreted by a global scale switch. |

This confirms that the scale contract is shared across active web, mobile, admin and API layers. The bounded scan did not include every DTO, API adapter, discount/promotion/tax rule, or every admin/mobile feature; the complete writer-reader ledger remains outstanding.

## Required decision and safe implementation sequence

1. **Choose the canonical contract.** Explicitly decide whether all platform amounts use a fixed two-decimal platform unit, or whether they use ISO 4217 minor units per currency. Do not mix the two.
2. **If retaining fixed two-decimal units:** keep the global formatters and all write paths consistently at `/100` and `*100`. ISO minor-unit metadata may be retained for reference/validation, but must not silently change persisted arithmetic. Decide separately whether zero-decimal currencies are supported at all.
3. **If adopting ISO minor units:** first add a versioned/explicit scale snapshot to every persisted amount boundary that needs historical interpretation (offers, price lists, cart/order snapshots, payments, shipping, returns/settlement as applicable). Trace all write/read paths and FX/rounding rules.
4. Produce a complete migration inventory for every affected monetary column and currency source. Only after an authorized read-only database audit may a data migration be designed for existing rows. Never guess the current currency distribution or historical scaling.
5. Add regression tests for JPY (0), USD (2), KWD/BHD/OMR (3), legacy fixed-2 rows, new ISO-scale rows, order snapshots, payment/refund/settlement, shipping fees, price tiers and cross-currency comparisons.
6. Only then remove the draft hold from PR #190 and merge after one consolidated CI run passes.

## Current disposition

- PR #190 remains OPEN / DRAFT / UNMERGED.
- PR #175 is closed as superseded; its 12-file feature was ported to a clean branch based on current develop.
- No DB query, migration, seed, reset, staging release, deployment or worker activation was performed.
- Do not merge PR #190 while global formatters and only selected write paths use ISO-specific scaling without legacy-data/scale-snapshot compatibility.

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

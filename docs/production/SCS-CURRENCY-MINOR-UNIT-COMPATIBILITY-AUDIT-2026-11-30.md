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

## Follow-up source audit — frontend formatters and amount-entry paths (30 November 2026)

This follow-up inspected the current `develop` source at `2162014c9dff34a9203364dc3aceb85b64ec56f2` and compared the exact 12-file behavior in draft PR #190. It remains source-only; no database was queried and no historical values were inspected.

### Confirmed persisted arithmetic contract

- Core API order pricing describes all money as integer minor units and performs arithmetic directly on those integers. Cart tier resolution copies `unitPriceMinor` from the price tier; checkout snapshots the same integer values into cart/order/payment/settlement records. No currency-specific scale conversion occurs in these API paths.
- Payments validate and aggregate integer minor amounts, refunds, commissions, fees and settlement net amounts without currency-scale normalization.
- Promotions accept fixed discount/minimum-order/maximum-discount values as integer minor amounts. The percentage calculation operates on the same integer total.
- Shipping fee, minimum-order and free-shipping thresholds are stored/compared as integer minor values. The existing merchant UI labels these as halalas and passes the entered integer directly.
- The API schemas and reviewed pricing/order/payment/return/settlement/shipping financial paths carry currency codes, but the reviewed amount snapshots do not carry a per-record minor-unit scale/version.

### Formatter parity gap introduced by PR #190

| Surface | Current develop behavior | PR #190 behavior |
|---|---|---|
| Shared web formatter (`apps/web/src/components/Shared.tsx`) | `minor / 100`, 2 decimals | Uses ISO currency precision |
| Mobile shared formatter (`mobile/lib/models/models.dart`) | `minor / 100`, 2 decimals | Uses ISO currency precision |
| Admin detail formatter (`apps/admin/src/components/detail/formatUtils.ts`) | `minor / 100`, 2 decimals | Unchanged |
| Admin settlement adjustments and commission pages | `minor / 100`, 2 decimals | Unchanged |
| Buyer and merchant return detail pages | Hard-coded SYP `minor / 100`, 2 decimals | Unchanged |

Thus, even if the PR #190 ISO formatter changes were correct for newly created values, the same persisted amount would render differently in web/mobile versus admin and return surfaces. The PR does not migrate those remaining readers.

### Offer and other amount-entry paths

- Web merchant offers currently converts the major-unit price input to `basePriceMinor` using `* 100`; PR #190 changes only this path to `10 ** currencyMinorUnits(currency)`.
- Mobile offer creation currently converts price and compare-at inputs using `* 100`; PR #190 changes these paths to `currencyMinorUnitScale(currency)`.
- Web Product Studio's offer input is already a raw integer `basePriceMinor`; PR #190 changes its explanatory label and preview divisor to the ISO scale, without introducing a matching versioned scale field in the API/database.
- Other existing web monetary forms still pass raw integer minor values: promotions minimum order and max discount, and shipping base fee/minimum/free-above thresholds. They do not convert the entered major-unit amount by ISO precision. Their labels/documentation continue to use SAR/halalas assumptions.
- API catalog offer create/update persists the supplied `basePriceMinor` and `compareAtPriceMinor` unchanged. The price resolver/cart/order paths then copy and snapshot those integers; they do not infer scale from currency.

### Compatibility conclusion

The source evidence reinforces the original blocker: PR #190 changes only selected writers and two shared formatters to ISO precision while the rest of the platform continues to store, calculate and display the legacy fixed-two-decimal integer convention. That creates both historical-data reinterpretation risk and live cross-surface inconsistencies.

**Recommended compatibility-first contract:** retain a platform-wide fixed-two-decimal persisted amount unit for existing `*_minor` fields until a deliberate, versioned ISO-scale migration is designed. Keep ISO 4217 minor-unit metadata for reference/validation only; do not use it to scale existing persisted amounts or the offer write paths. Under that policy, amount formatting remains `minor / 100`, and major-unit inputs continue to write `round(major * 100)` consistently. Currency selectors can still expose the expanded ISO currency list, but must not imply that persisted amounts already use each currency's ISO minor-unit scale.

If the product instead requires true ISO minor-unit persistence, that is a separate platform-wide migration: define a versioned scale snapshot, cover every persisted amount boundary and every web/mobile/admin/API writer and reader, and design historical-data conversion only after an authorized read-only data audit. Do not mix the two contracts.

### Scope still outstanding

- Complete the full API/web/mobile/admin writer-reader matrix for less common financial domains and any imports/exports or external provider payloads.
- Confirm API validation and documentation for raw `*_minor` inputs are explicit about the current fixed-two-decimal contract.
- No decision or code change has been applied to PR #190; it remains OPEN / DRAFT / UNMERGED and must not merge while the current mixed-scale implementation remains.


### Additional mobile price-edit paths confirmed

A focused pass through the mobile cart/checkout/order/offer/price-list screens found additional fixed-two-decimal paths not changed by PR #190:

- `mobile/lib/screens/merchant/offer_detail_screen.dart` renders the edit seed value using `basePriceMinor / 100` and writes edited prices using `round(major * 100)`.
- `mobile/lib/screens/merchant/price_list_detail_screen.dart` seeds tier edit fields using `unitPriceMinor / 100` and creates/updates tiers using `round(major * 100)`.
- `mobile/lib/screens/merchant/offer_create_screen.dart` is the only one of these offer entry paths changed by PR #190 to use ISO scale; the edit/detail and price-list paths remain fixed at 100.
- Cart, checkout, order detail, product detail, merchant offer list/detail and order list display through the shared `formatMinor` helper. PR #190 changes that helper to ISO scaling, so all these screens change interpretation together, while the separate admin formatter and hard-coded return views remain fixed at 100.

This further confirms that the scale is a shared persisted-data contract, not a local formatting preference. A partial conversion creates inconsistent entry/edit behavior even within mobile: new offers use ISO scale while editing existing offers and price-list tiers continue to use fixed `*100`.



### External provider and schema evidence

- The Aramex adapter explicitly converts carrier quote amounts from provider major units into SCS minor units using `Math.round(amountMajor * 100)` for amount, tax and total. It converts COD and customs values back using `minor / 100`. This is a live integration contract that would be wrong for 0- or 3-decimal ISO currencies if only selected frontends switched to ISO scaling.
- Shipping provider interfaces label COD, declared value and quote amounts as minor units, but do not carry a scale/version field. The adapter assumes the same fixed factor of 100 at the external boundary.
- Payment provider/manual-verification types carry `amountMinor` and `currency` independently; no per-record scale metadata is provided. Payment schema comments identify integer minor amounts for the SYP deployment, while order schemas snapshot currency separately and describe amount columns as minor units.
- Pricing schema documentation calls the amount the smallest currency unit (with SAR halalas as its example), but no schema field snapshots the number of decimal places. That wording is not sufficient to make legacy persisted values ISO-scale-aware.

These provider and schema paths make the compatibility-first fixed-two-decimal recommendation stronger: changing only web/mobile formatters and offer-entry multipliers would also disagree with carrier quote/COD/customs conversions and the API's existing raw-integer financial model.



### API boundary and documentation gap

- The reviewed Drizzle schemas store money as integer/bigint `*_minor` columns beside a three-character currency code, but do not persist a scale or scale version. The pricing schema comment uses "smallest currency unit" with SAR halalas as its example; the orders schema says "minor units of orders.currency"; payments describe integer minor units for the SYP deployment. These comments are not a consistent, explicit platform-wide contract for currencies with ISO precision 0 or 3.
- Several controllers expose inline request-body types such as `amountMinor`, `verifiedAmountMinor`, and `amountCollectedMinor` without describing the expected major/minor conversion or ISO precision. Shipping provider types say "minor units" but similarly do not state a fixed scale.
- Service validation is inconsistent by domain: payments require positive safe integer minor amounts; shipping fee inputs primarily check non-negative values and do not centralize a currency-scale contract. This is separate from the scale mismatch but makes future multi-currency conversion harder to validate safely.
- The API currently treats these values as opaque integers after input. It does not derive or normalize them from the currency code. Any true ISO-scale transition must therefore change request validation/docs, all clients, persistence snapshots, provider adapters and financial calculations together.

Recommended follow-up if the compatibility-first contract is adopted: add a shared API money-contract constant/helper and explicitly document all `*_minor` request/response fields as platform minor units at 100 units per major unit, independent of ISO 4217 display precision. Centralize safe-integer/non-negative validation where appropriate. This is a future implementation task, not part of PR #190's reference-data selector scope.

### Catalog CSV import/export compatibility findings (30 November 2026)

A focused source review of the merchant CSV catalog pipeline found another fixed-scale dependency:

- `apps/web/src/app/merchant/import/page.tsx` labels the required field `priceMinor` as “Price (minor units)” and instructs merchants to enter halalas (for example, 10.50 SAR as 1050).
- `apps/api/src/modules/catalog/catalog.service.ts` parses the mapped `priceMinor` field as an integer and rejects non-integer/negative values; the error explicitly describes the expected value as minor units (example 1050). It persists the integer directly as `price_tiers.unit_price_minor`; no currency-derived conversion occurs at import.
- The same service's merchant product CSV export emits the stored `unitPriceMinor` directly as the `priceMinor` column. The CSV does not include a currency or scale/version column, so the file itself cannot distinguish platform fixed-2 values from ISO 0/3-decimal values.
- The import path's `getOrCreateDefaultPriceList` currently creates a missing default price list with `currency: 'SAR'`. The import mapping does not accept a currency/scale field. If that path creates a price list for a store whose intended currency is not SAR, the imported integer is still persisted without currency normalization. This is a separate import-currency correctness issue that should be resolved explicitly before treating the CSV as a general multi-currency interchange format.
- The separate full-catalog XLSX template/export pipeline (`TemplateGeneratorService`) exports product/catalog taxonomy sheets and does not currently define a monetary price column in its sheet headers; do not conflate that workbook with the merchant price-bearing CSV export.

Implication: the fixed-two-decimal contract is present in merchant catalog data interchange, not only in UI and financial services. A future CSV format that supports true ISO scales must carry explicit currency and scale/version metadata and define conversion/validation rules. Until then, preserve the current integer semantics and document the expected platform scale. The hard-coded SAR default-price-list creation path should be tracked as a distinct compatibility/correctness issue; no data was inspected and no import was run.

### Payment provider implementation scope clarification

The payment abstraction and request/response types carry `amountMinor` and `currency` separately, without scale metadata. The current registry's default/only built-in implementation is `ManualVerificationProvider`; it logs and returns the amount/currency without converting to an external provider's major-unit representation, and it does not support webhooks. The interface is designed to accommodate future digital providers, but this source pass did not establish an active digital gateway integration. Therefore, the confirmed external fixed-`100` conversion in this audit is the Aramex shipping adapter; payment provider scale risk is presently an API contract/future-adapter concern, not evidence of an active payment gateway conversion.

### Bounded scope update

This pass covered the named merchant CSV import/export paths, catalog price filtering, the catalog workbook template headers, the payment provider registry/default implementation, and the already-reviewed Aramex boundary. It remains a bounded source review, not a complete scan of every import/export route, every dynamically registered provider, or every financial call site. No database was queried, no file was imported/exported against live data, and no provider was called.

### Price-list currency defaults — additional source trace

The pricing module confirms that currency is not inferred consistently from the store:

- `apps/api/src/modules/pricing/pricing.service.ts:createPriceList` writes `input.currency || 'SAR'`.
- `apps/api/src/modules/pricing/pricing.schema.ts` defines `price_lists.currency` with a database default of `SAR`.
- The merchant CSV import helper `CatalogService.getOrCreateDefaultPriceList` also hard-codes `currency: 'SAR'`.
- The generic price-list create input allows an optional currency, but the reviewed create path does not show a scale/version snapshot or an explicit validation tying the list currency to the store's configured currency.

These defaults may be intentional for the current deployment, but they are unsafe assumptions for a generalized multi-currency catalog unless the product contract explicitly limits the supported store currencies or callers always supply/validate currency. Before changing the default, trace all price-list creation callers and the authoritative store currency source; do not silently substitute store currency because that may alter existing deployment behavior. Record this as a separate price-list currency-default audit item, not as proof that current production data is mislabelled.

### Authoritative store-currency source and price-list default behavior

The source trace now identifies the store currency field:

- `apps/api/src/modules/merchant/merchant.schema.ts` defines `stores.currency` as a required three-character code with a database default of SAR.
- `PricingService.createPriceList` accepts optional `input.currency`, but defaults it to SAR instead of resolving the owning store's configured currency.
- `CatalogService.getOrCreateDefaultPriceList` also hard-codes SAR when creating a missing default price list during merchant CSV import.
- The generic pricing controller checks caller access to `input.storeId` and delegates creation; the service create path itself writes the supplied/default currency and does not visibly compare it with the store's currency.

Because stores themselves also default to SAR, this may be benign for a SAR-only deployment and may have been intentional. It is nevertheless an inconsistency for stores explicitly configured with another currency: a price list can be created with SAR by omission even when the owning store has a different currency. This is a confirmed source-level behavior, not a claim about the current database distribution. A safe implementation must decide whether price-list currency is intentionally independent of store currency (valid for multi-currency lists) or should default to the owning store currency, and then apply one consistent rule to API creation and CSV-import auto-creation. Do not silently force equality if multi-currency price lists are a supported product feature.

### Store currency lifecycle and price-list coupling

The merchant service adds two further facts to the default review:

- Store creation accepts an optional currency and defaults it to SAR.
- Store update permits changing `stores.currency` directly; the reviewed update path does not cascade a currency change to price lists or rewrite price tiers. That may be correct if price lists intentionally retain their own currency, but it means store currency is not a reliable substitute for each price list's currency after creation.
- Pricing list creation independently accepts an optional currency and defaults to SAR; catalog CSV auto-creation independently defaults to SAR. The current source therefore has three separate currency-default points: store creation, price-list creation, and import-created price list.
- The system returns store currency in store-facing responses, while pricing responses return each price list's currency. That separation supports the possibility that a store can own price lists denominated in currencies different from the store's default.

Recommended product/API rule to resolve before implementation: define `stores.currency` as the store's default/display currency, while each price list's `currency` is authoritative for its tier amounts. When creating a price list, either require explicit currency or default it from the store's current currency; CSV import should use the same rule. A later store-currency update must not mutate existing price-list currencies or price-tier amounts. If the intended model is single-currency-only, enforce that explicitly and design a controlled transition rather than silently cascading updates. This is a contract recommendation, not an applied change.

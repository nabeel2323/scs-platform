# G-002 migration / Drizzle constraint reconciliation — 29 November 2026

**Baseline:** `develop` at `fc5e077e8043926db65732f3f6f1bcf204a5997e`  
**Scope:** Static source inspection only. No database connection, migration execution, CI dispatch, staging mutation or deployment.

## Inventory counts

A fresh scan was performed against all 77 numbered files under `infra/drizzle/migrations` and all 25 module schema files re-exported by `apps/api/src/drizzle/schema.ts`.

| Source | Count | Method / qualification |
|---|---:|---|
| Numbered SQL migrations | 77 | Complete, non-truncated Git tree at the baseline SHA |
| SQL `REFERENCES` tokens | 182 | Case-insensitive token count across all 77 files |
| SQL DDL `REFERENCES` clauses | 179 | Excludes three comment-only mentions: `0006_pricing.sql` buyer-segment note, `0041_shipping.sql` label-storage note, and `0075_payment_proof_upload_intents.sql` recovery note |
| Drizzle `.references()` declarations | 178 | Counted across the 25 schema modules re-exported by the schema barrel |
| Drizzle `foreignKey()` declarations | 0 | No table-level `foreignKey()` calls found in those schema modules |
| Staging catalog FK constraints | 182 | Prior SELECT-only catalog snapshot documented in `G-002-MIGRATION-OBJECT-CROSSWALK.md`; not re-queried in this source-only pass |

These are different layers and must not be compared as if they were guaranteed to have identical counts. The SQL count is cumulative migration source, the Drizzle count is the current application schema declaration surface, and the 182 catalog count is a historical live snapshot. Later migrations may drop, rename, or replace constraints; live objects may also reflect historical/out-of-band changes. **The 179 / 178 / 182 counts are a reconciliation signal, not proof of a missing or extra constraint.** Do not add or drop DDL based on count arithmetic.

## Important source-level tenant-lineage observations

Foreign keys prove that a referenced row exists; they do not, by themselves, prove that two related rows belong to the same organization or store. The following independent-FK patterns require explicit service predicates and actor context:

| Relationship | What the FK structure proves | Additional invariant required |
|---|---|---|
| `verification_requests.store_id` + `org_id` | Store and organization each exist | `stores.org_id = verification_requests.org_id` |
| `products.store_id` + `category_id` | Store and category each exist | Category is platform-level or belongs to the same store, according to the catalog policy |
| `cart_items.store_id` + `variant_id` | Store and variant each exist | Variant → product → store equals the cart line's store |
| `orders.store_id` + `master_order_id` + `buyer_id` | Each referenced row exists | Master order buyer equals order buyer; variant/order/store lineage is verified on line items |
| `order_items.order_id` + `variant_id` | Order and variant each exist | Variant's product belongs to the order's store |
| `shipments.order_id` + `store_id` | Order and store each exist | `orders.store_id = shipments.store_id`; current carrier worker resolver enforces this before tenant-specific provider/write work |
| `carrier_configurations.credential_id` + `store_id` | Credential and store each exist | Credential organization equals store organization and provider keys match |
| Return request `sub_order_id` + `payment_record_id` + `buyer_id` | All referenced records exist | Payment/order/buyer identity and merchant-store lineage must agree |
| `reconciliation_runs.superseded_by` | Referenced run exists | Same period, currency and org; increasing version; one successor; acyclic history. Current develop 0074 preflight checks these invariants before rewriting history |

These are review targets, not newly discovered authorization defects. Existing source has explicit protections in several of these paths; notably the carrier shipment resolver and migration 0074 are already on `develop`. The next step is to attach exact service predicates/tests to each row, not to duplicate their implementation.

## Migration-level notes

- `0074_reconciliation_tenant_version_integrity.sql` on develop includes fail-closed preflight for dangling, cross-scope, non-increasing, branching, cyclic and duplicate-version history before it rewrites legacy pointers.
- `0072_carrier_webhook_credential_scoping.sql` binds webhook rows to a credential and quarantines ambiguous/mismatched historical links; `0077_carrier_webhook_legacy_manual_review.sql` detaches legacy shipment links with no credential binding.
- `0075_payment_proof_upload_intents.sql` has a direct FK from upload intents to payment records. Its cleanup safety also requires checking whether the exact storage object is still referenced by a committed payment before deletion; the FK alone does not protect object storage.
- `0076_public_api_role_privilege_hardening.sql` changes grants/default ACLs but does not enable RLS or establish the API runtime/migration principal. Keep role/ACL/RLS changes behind the separate principal and ownership review.

## Remaining reconciliation work

1. Produce a machine-readable per-table/per-column FK crosswalk: migration file/line, current Drizzle table/column, referenced table/column, nullability, delete action, and whether the FK was later altered or dropped.
2. Reconcile each of the 179 source DDL clauses against the 178 current Drizzle declarations and explain every non-1:1 mapping before labelling a schema omission.
3. Reconcile the result against the 182-FK catalog snapshot only after obtaining a fresh, approved read-only catalog export; classify legacy/out-of-band constraints separately.
4. Add the tenant-equality predicate and test evidence for each high-risk cross-row relationship. Do not add composite FKs until uniqueness, nullable/global-scope semantics, historical data and migration lock impact are reviewed.
5. Extend constraint inventory to unique indexes, partial indexes, CHECK constraints, exclusion constraints, and their matching Drizzle declarations. Keep indexes distinct from unique constraints and comments distinct from DDL.

## Safety boundary

- No SQL was executed against any database.
- No migration, seed, reset, bootstrap, grant/default-ACL/RLS change or schema mutation was performed.
- No staging connection, provider call, worker activation, Render change, deployment, restart or release occurred.
- No CI run was triggered for this documentation-only inventory.


## Verified application-predicate evidence — 29 November 2026

The following source ranges were inspected on the same `develop` baseline. They demonstrate that several cross-row invariants already have explicit service enforcement; they are not candidates for duplicate implementation:

| Invariant | Current source evidence | Result / remaining boundary |
|---|---|---|
| Document `store_id` belongs to supplied `org_id` | `MerchantService.assertDocumentUploadScope` checks both `stores.id` and `stores.org_id`, then requires ACTIVE org and store membership for non-privileged callers | Verified for document-upload scope |
| Cart line store comes from variant/product or selected offer | `CartService.addItem` and batch add resolve variant → product; optional offer must match the exact variant or product, then supplies the authoritative store | Client-supplied store is not trusted; this does not replace checkout revalidation |
| Checkout item and offer match store/product/variant | `OrdersService` locks products/offers, validates active variant/product, verifies product store versus cart store, and validates offer store/product/variant before creating order rows | Verified for the reviewed checkout path |
| Shipment order belongs to shipment store | `OrdersService.assertShipmentAccessibleForException` independently loads store and order, rejects missing org or `order.storeId !== shipment.storeId` before driver/platform role handling | Verified for this exception-access path; carrier worker has its own shared resolver |
| Carrier config credential/store share org/provider | `CarrierConfigurationsService.create` validates credential org/provider/active status and store org; `resolveForStore` constrains store and config by org/store/provider and validates active credential | Verified for create/resolve paths inspected |
| Return refund links agree across ledgers | `ReturnsService.markRefunded` locks payment, refund and return rows and checks payment/order/refund/requester/currency/returnRequest lineage before accepting success | Verified for the reviewed finalization path |
| Merchant payment verification is tenant-scoped | `PaymentsService.verifyPayment` loads payment/order and requires `assertStoreInOrg` for non-platform callers | Verified for the reviewed verify path |

### Still requiring targeted predicate review

- Product category linkage: confirm the current CatalogService mutation paths reject foreign-store categories while allowing platform-level categories only where intended.
- All cart mutation/read paths: the initial add paths were reviewed; update, merge, restore and checkout callers must preserve the same offer/store/variant lineage.
- Every payment/refund/settlement/return entry point: the reviewed verify and return-finalization paths are not a substitute for full method/caller coverage.
- All shipment reads and mutation routes: the reviewed exception path and carrier worker resolver are bounded samples, not a complete shipment endpoint proof.
- The source count difference (179 SQL DDL references vs 178 Drizzle declarations) remains unresolved at object/column level. No DDL or schema change should be made until that mapping is complete.


- Product category linkage is also covered in current develop: `CatalogService.assertCategoryAvailableForStore` permits only active platform categories or active categories owned by the product's store. Product create and category-change paths call it; category creation/reparenting applies the same parent ownership predicate. `catalog-category-ownership.spec.ts` includes foreign-store denial tests for product creation, category changes, parent assignment and reparenting, plus platform-only public category visibility. This item is therefore verified for the inspected paths and is not a new implementation gap.


## Object-level finding — migration 0059 refund back-links — 29 November 2026

A targeted object-level check was completed for the cyclic payment/returns/disputes relationship:

| SQL migration object | SQL declaration | Current Drizzle representation | Classification |
|---|---|---|---|
| `refunds.return_request_id → return_requests.id` | `0059_return_requests.sql`, lines 71–79; nullable column and `ON DELETE SET NULL` FK | `payments.schema.ts` declares the nullable `returnRequestId` column but intentionally does not call `.references()` | Migration-owned FK; omission is explicitly documented to avoid a reverse module dependency |
| `refunds.dispute_id → disputes.id` | `0059_return_requests.sql`, lines 71–84; nullable column and `ON DELETE SET NULL` FK | `payments.schema.ts` declares the nullable `disputeId` column but intentionally does not call `.references()` | Migration-owned FK; omission is explicitly documented to avoid a reverse module dependency |
| `disputes.return_request_id → return_requests.id` | `0059_return_requests.sql`, lines 86–94; nullable FK with `ON DELETE SET NULL` | `reviews/support.schema.ts` declares `returnRequestId` with `.references(() => returnRequests.id, { onDelete: 'set null' })` | Matched |
| `dispute_events.dispute_id → disputes.id` | `0059_return_requests.sql`, lines 96–102; non-null FK with `ON DELETE CASCADE` | `reviews/support.schema.ts` declares `disputeId` with `.references(() => disputes.id, { onDelete: 'cascade' })` | Matched |

The two refund back-links are real migration-defined constraints that are intentionally absent from Drizzle's inline reference declarations. The comments in `payments.schema.ts` explicitly state that migration 0059 owns both FKs and explain the module-cycle reason. They must therefore be represented as migration-owned edges in the crosswalk, not automatically classified as defects or removed.

This targeted finding does **not** reconcile the global 179 SQL DDL / 178 Drizzle declaration difference: two migration-owned edges alone cannot explain a net difference of one. The remaining object-level inventory must identify all SQL-only, Drizzle-only, and later-altered/dropped edges before the count delta is explained. No schema or DDL change is proposed.

Source lines were checked directly at baseline `fc5e077e8043926db65732f3f6f1bcf204a5997e`:
- `infra/drizzle/migrations/0059_return_requests.sql`: lines 71–115.
- `apps/api/src/modules/payments/payments.schema.ts`: `refunds.returnRequestId` and `refunds.disputeId` declarations and their explanatory comment.
- `apps/api/src/modules/reviews/support.schema.ts`: `disputes.returnRequestId` and `disputeEvents.disputeId` references.



## Additional bounded service-predicate review — cart, shipping, payments and returns — 29 November 2026

The following source checks extend the earlier predicate review. They are bounded path findings, not exhaustive call-graph claims:

| Surface | Verified source evidence | Boundary |
|---|---|---|
| Buyer cart mutation routes | `cart.controller.ts` applies `TenantDatabaseContextInterceptor` at controller scope. `updateItemQuantity` and `removeItem` resolve the active cart for the authenticated user and reject a line whose `cartId` differs; `clearCart` deletes lines only for that resolved cart ID. | Covers the inspected HTTP mutation routes. It does not establish all internal callers or all checkout invariants. |
| Cart quantity repricing | `updateItemQuantity` reloads the selected offer, rejects inactive/unavailable offers, re-runs quantity/MOQ checks and resolves a new price tier; non-offer lines re-resolve pricing from the line's stored store/variant. | This is repricing and availability evidence, not a full proof of offer-to-variant/store lineage on every cart read/update path. Checkout's separate locked revalidation remains essential. |
| Shipping methods and delivery zones | `ShippingService.assertStoreInOrg` resolves the store's owning org, requires it to equal the caller's active org, and requires active org membership. The inspected list/get/create paths call this helper. Cross-link validation also rejects a delivery zone whose store differs from its shipping method and queries method/zone IDs constrained by the same store. | Covers the inspected shipping-method/delivery-zone paths, not all shipment reads, mutation routes, or carrier worker paths. |
| Refund requests and settlement calculation | `PaymentsService.requestRefund` resolves payment and order, enforces buyer ownership or the constrained merchant-rejection path, locks the payment, rechecks refundable state/balance and verifies idempotency identity against payment/order/currency/amount/reason/requester. `calculateSettlement` is privileged-only, locks the payment, checks confirmed/captured/refunded status, ties settlement to the order/payment and writes the authoritative order store as merchant store. | Service-level predicate evidence only; route actor-context coverage and all alternate callers remain separate audit dimensions. |
| Return workflow HTTP boundary | `ReturnsController` applies `TenantDatabaseContextInterceptor` at controller scope across buyer, merchant and admin routes. | The interceptor establishes request actor context; each service method still needs its own authorization and lineage review. |

No confirmed defect or implementation gap was established by these samples. Keep the global FK count delta unresolved and continue the remaining object-level mapping and callsite review rather than broadening these bounded observations into an exhaustive security claim.


## Financial migration sequence crosswalk — migrations 0058–0063 — 29 November 2026

A focused follow-on mapped the financial/returns schema declarations across migrations 0058–0063 to the current Drizzle module schemas.

| Migration edge / change | Current schema mapping | Finding |
|---|---|---|
| 0058 `payment_records.order_id → orders.id`; `verified_by → users.id` | `payments.schema.ts` `paymentRecords.orderId`, `verifiedBy` | Matched |
| 0058 `payment_events.payment_record_id → payment_records.id`; `actor_id → users.id` | `payments.schema.ts` `paymentEvents.paymentRecordId`, `actorId` | Matched |
| 0058 `refunds.payment_record_id → payment_records.id`; `order_id → orders.id`; requester/approver user links | `payments.schema.ts` `refunds` columns and references | Matched |
| 0058 `settlement_records.sub_order_id → orders.id`; `payment_record_id → payment_records.id`; `merchant_store_id → stores.id` | `payments.schema.ts` `settlementRecords` | Matched |
| 0059 `commission/return/dispute` cyclic edges | `returns.schema.ts`, `reviews/support.schema.ts`, and migration-owned refund back-links in `payments.schema.ts` | Mapped in the prior section; two refund FKs intentionally remain migration-owned |
| 0060 `return_requests.resolved_by → users.id`; business-calendar holiday/audit `calendar_id` cascade; creator/changer user links | `returns.schema.ts` and `business-calendar.schema.ts` | Source declarations correspond; business-calendar schema was included in the barrel |
| 0061 `commission_reversals` return/refund/settlement/user links | `returns/financial.schema.ts` `commissionReversals` | Matched |
| 0061 `settlement_adjustments` settlement/order/return/user links | `returns/financial.schema.ts` `settlementAdjustments` | Matched |
| 0061 `settlement_adjustment_approvals.adjustment_id/approver_id` | `returns/financial.schema.ts` `settlementAdjustmentApprovals` | Matched |
| 0061 `reconciliation_runs.executed_by`; `reconciliation_discrepancies.run_id/resolved_by` | `returns/financial.schema.ts` `reconciliationRuns` and `reconciliationDiscrepancies` | Matched |
| 0062 `reconciliation_runs.superseded_by → reconciliation_runs.id` | `returns/financial.schema.ts` self-reference via `AnyPgColumn` | Matched |
| 0062 adds nullable `org_id` to financial ledgers/discrepancies | Corresponding Drizzle `orgId` columns | Deliberately no FK declaration in either migration or schema; org attribution is a separate invariant |
| 0063 operational tables and `feature_flags.updated_by` column | No new FK declaration for `updated_by` in this migration; operational schema is outside this focused FK mapping | Not counted as an FK |

### Important duplicate migration declaration

Migration 0059 already creates `refunds.return_request_id` and adds the named `fk_refunds_return_request` constraint. Migration 0061 later repeats:

`ALTER TABLE refunds ADD COLUMN IF NOT EXISTS return_request_id UUID REFERENCES return_requests(id);`

Because the column already exists after 0059 in the numbered migration order, this later `ADD COLUMN IF NOT EXISTS` is a no-op on a correctly sequentially migrated database; it does not add a second FK. Its source text nevertheless contains another `REFERENCES` clause and can inflate a simple static SQL declaration count. The adjacent migration comment incorrectly says migration 0058 created refunds without these FK columns and that the Drizzle schema declares them; that statement is stale relative to migration 0059 and the intentional migration-owned mapping documented above.

This is a documentation/source-history inconsistency, not a reason to edit a deployed migration. Do not rewrite historical SQL or infer live catalog state from the source alone. If the comment is corrected, do so only in a separate forward-looking documentation note or migration-history explanation; no DDL change is justified.

### Count reconciliation status

The newly identified 0061 duplicate is one static `REFERENCES` occurrence that does not create an additional FK after 0059 has run. The two 0059 refund back-links remain genuine migration-owned FK edges omitted from Drizzle inline references. These findings refine the count methodology but **do not yet reconcile the global 179 SQL DDL occurrences against 178 Drizzle `.references()` declarations**: all remaining migration/schema edges, including earlier alters/drops and any Drizzle-only declarations, still require object-level classification. No constraint change is proposed.

Sources checked at `fc5e077e8043926db65732f3f6f1bcf204a5997e`:
- `infra/drizzle/migrations/0058_payment_financial_architecture.sql`
- `infra/drizzle/migrations/0059_return_requests.sql`
- `infra/drizzle/migrations/0060_escalated_and_business_calendar.sql`
- `infra/drizzle/migrations/0061_phase3_financial_correctness.sql`
- `infra/drizzle/migrations/0062_phase3_1_hardening.sql`
- `infra/drizzle/migrations/0063_phase4_operational_readiness.sql`
- `apps/api/src/modules/payments/payments.schema.ts`
- `apps/api/src/modules/returns/returns.schema.ts`
- `apps/api/src/modules/returns/financial.schema.ts`


## Identity, device trust, carrier webhook and upload-intent FK crosswalk — migrations 0064–0077 — 29 November 2026

| Migration | SQL relationship | Drizzle mapping | Result |
|---|---|---|---|
| 0064 | `account_link_log.user_id → users.id` with CASCADE | `identity.schema.ts` `accountLinkLog.userId` | Matched |
| 0066 | `device_credentials.user_id → users.id` with CASCADE | `identity.schema.ts` `deviceCredentials.userId` | Matched |
| 0066 | `device_credentials.created_by_session → sessions.id` with SET NULL | `identity.schema.ts` `deviceCredentials.createdBySession` | Matched |
| 0072 | `carrier_webhook_events.credential_id → carrier_credentials.id` | `shipping.schema.ts` `carrierWebhookEvents.credentialId` | Matched; the migration adds the named FK after its data-cleanup/preflight sequence |
| 0075 | `payment_proof_upload_intents.payment_record_id → payment_records.id` | `payments.schema.ts` `paymentProofUploadIntents.paymentRecordId` | Matched |

The other migrations in this range do not add FK declarations in the reviewed SQL:
- 0065 changes the HMAC identifier hash representation on `account_link_log`.
- 0067–0069 extend bootstrap authorization/owner verification and organization onboarding permission data; the inspected SQL adds no FK.
- 0070 pins the search function's search path.
- 0071 adds order claim-lease fields; no FK.
- 0073 adds operations-alert delivery claim fields; no FK.
- 0074 adds reconciliation uniqueness/preflight integrity logic; it does not add another FK.
- 0076 changes public API table/sequence privileges/default ACLs, not FKs.
- 0077 quarantines legacy carrier webhook events for manual review; it does not add another FK.

This closes the FK-bearing additions in the 0064–0077 range at source level. The Drizzle schema barrel includes the identity, shipping, payments and bootstrap modules; bootstrap authorization rows themselves have no FK in the reviewed migration/schema. These findings do not prove the live catalog still matches the migration history and do not resolve earlier migration objects or the global count delta.


## Core identity, merchant, catalog, cart, order and communications FK crosswalk — migrations 0001–0012 — 29 November 2026

The following initial migration relationships were checked against the current Drizzle modules. Later additions to the same tables are not attributed to these initial migrations.

| Migration | SQL relationships | Current Drizzle mapping | Result |
|---|---|---|---|
| 0001 | role_permissions → roles/permissions; organization_members → organizations/users/roles; sessions → users and self-referential replaced_by | `identity.schema.ts` | Matched |
| 0002 | audit_logs, outbox_events, feature_flags and analytics_events have no FK declarations in this migration | `audit.schema.ts` | Matched: no inline FK declarations |
| 0003 | stores → organizations; warehouses → stores; business_documents → organizations/stores/users; verification_requests → stores/organizations/users | `merchant.schema.ts` | Matched |
| 0004 | categories → stores/self-parent; products → stores/categories/brands; product_variants → products; product_media → products/variants; import_jobs → stores/users | `catalog.schema.ts` | Matched for these migration-created edges; later catalog tables/edges are separately introduced |
| 0005 | inventory_items → product_variants/warehouses; stock_movements → inventory_items/users | `inventory.schema.ts` | Matched |
| 0006 | price_lists → stores; price_tiers → price_lists/product_variants | `pricing.schema.ts` | Matched; `segment_id` is comment-only in this migration, not an FK |
| 0007 | search_queries → stores/users | `catalog/search.schema.ts` | Matched; the migration's `normalize_arabic` function is not an FK object |
| 0008 | promotions → stores; promotion_redemptions → promotions/users | `promotions.schema.ts` | Matched |
| 0009 | carts → users/promotions; cart_items → carts/stores/product_variants | `orders/cart.schema.ts` | Matched; `offer_id` is a later migration addition and is mapped separately |
| 0010 | master_orders → users; orders → master_orders/stores/users/promotions; order_items → orders/product_variants; order_financial_breakdown and order_status_history → orders; history.changed_by → users | `orders/orders.schema.ts` | Matched |
| 0011 | reviews → orders/users; disputes → orders/users; dispute_events → disputes/users; conversations → orders/users; messages → conversations/users | `reviews/reviews.schema.ts` and `reviews/support.schema.ts` | Matched; trust_snapshots has no FK in the migration or schema |
| 0012 | notifications, notification_preferences and device_tokens → users | `notifications/notifications.schema.ts` | Matched |

### Tenant-lineage implication

Several early relationships are independent single-column FKs, not composite tenant constraints. In particular, `verification_requests.store_id` and `org_id` independently reference stores and organizations; `inventory_items.variant_id` and `warehouse_id` independently reference variant and warehouse; `cart_items.store_id` and `variant_id` independently reference store and variant; and `orders.store_id`, `buyer_id`, `master_order_id` independently reference their parents. These constraints prevent dangling references but do not themselves prove that the linked rows share the same organization/store/buyer lineage. Keep the previously documented service-level predicate checks and tests as the tenant-integrity control; do not infer composite integrity from these FKs.

This closes the targeted FK mapping for migrations 0001–0012 at source level. It does not close migrations 0013–0057 or the full global count reconciliation. No DDL/schema change is proposed.


## Follow-on identity, analytics and supplier migration crosswalk — migrations 0013–0022 — 29 November 2026

| Migration | FK / schema effect | Current schema mapping | Result |
|---|---|---|---|
| 0013 | Replaces initial analytics table with partitioned parent; no FK declaration | `audit.schema.ts` analyticsEvents | No FK to map; partitioning is an independent operational concern |
| 0014 | `credential_audit_log.user_id → users.id` with CASCADE; adds auth/session columns | `identity.schema.ts` credentialAuditLog and sessions | Matched |
| 0015 | Adds import-job stats JSON; no FK | `catalog.schema.ts` importJobs | No FK to map |
| 0016 | Adds organization invite code; no FK | `identity.schema.ts` organizations | No FK to map |
| 0017 | `saved_suppliers.user_id → users.id`; `store_id → stores.id`, both CASCADE | `catalog.schema.ts` savedSuppliers | Matched |
| 0018 | Analytics retention policy; no FK | `audit.schema.ts` analyticsEvents | No FK to map |
| 0019 | Adds order currency; no FK | `orders.schema.ts` orders | No FK to map |
| 0020 | Adds stock-movement type CHECK constraint; no FK | Inventory schema's stockMovements table | Not part of FK count |
| 0021 | Adds organization active-state column; no FK | `identity.schema.ts` organizations | No FK to map |
| 0022 | `organization_update_requests.org_id → organizations.id`; `requested_by/decided_by → users.id` | `identity.schema.ts` organizationUpdateRequests | Matched |

This maps the FK-bearing additions in 0013–0022 and identifies the non-FK schema changes so they are not mistakenly counted as missing relationships. No DDL/schema change is proposed.


## Catalog taxonomy and merchant-offer migration crosswalk — migrations 0023–0030 — 29 November 2026

| Migration | FK / schema effect | Current Drizzle mapping | Result |
|---|---|---|---|
| 0023 | `attribute_options.attribute_id → attribute_definitions.id` CASCADE; attribute groups are standalone | `catalog.taxonomy.schema.ts` | Matched |
| 0024 | `product_types.category_id → categories.id` SET NULL; `product_type_attributes` → product_types, attribute_definitions and optional attribute_groups | `catalog.taxonomy.schema.ts` | Matched |
| 0025 | `products.product_type_id → product_types.id` SET NULL; product/variant attribute values → products/variants and attribute definitions | `catalog.taxonomy.schema.ts` maps attribute value tables; `catalog.schema.ts` declares `products.productTypeId` as a plain UUID | **Migration-owned FK:** the base catalog schema comment explicitly says the FK is in migration 0025 and is kept out of the base Drizzle schema to avoid a catalog ↔ taxonomy import cycle |
| 0026 | `merchant_offers` → stores, products, optional variants, price lists, warehouses, proposing/reviewing users | `catalog.offer.schema.ts` | Matched |
| 0027 | Performance indexes only; no FK | Relevant catalog/order schemas | No FK to map |
| 0028 | Adds `cart_items.offer_id` and `order_items.offer_id` → merchant_offers, SET NULL | `orders/cart.schema.ts` and `orders/orders.schema.ts` | Matched |
| 0029 | Adds offer snapshot data to order items; no FK | `orders/orders.schema.ts` | No FK to map |
| 0030 | Adds store popularity disclosure setting; no FK | `merchant.schema.ts` | No FK to map |

### Additional intentional migration-owned edge

`products.product_type_id → product_types.id` is a third confirmed migration-owned FK omitted from inline Drizzle `.references()` declarations. The current `catalog.schema.ts` comment explicitly documents that migration 0025 owns the FK and that the plain UUID column avoids a circular module import; `catalog.taxonomy.schema.ts` depends on catalog, so reversing that dependency would be undesirable. This is structurally analogous to the two migration-owned refund back-links documented above, but it is a separate edge.

The count difference is therefore not safely interpreted as a missing FK: at least three real SQL-owned edges are intentionally absent from inline Drizzle references, and migration 0061 also contains a redundant `ADD COLUMN IF NOT EXISTS ... REFERENCES` declaration that is a no-op after migration 0059. This still does **not** reconcile the global totals; it implies that a complete object-level map must also locate Drizzle declarations whose database FK is introduced elsewhere, is represented differently, or is not present in the numbered migrations. Do not conclude that the three known SQL-only edges account for the global delta, and do not alter schema or historical migrations based on arithmetic.


## Catalog import, favorites and shipment FK crosswalk — migrations 0031–0040 — 29 November 2026

| Migration | FK / schema effect | Current Drizzle mapping | Result |
|---|---|---|---|
| 0031 | `catalog_requests.store_id → stores.id`; requester/reviewer → users | `catalog/catalog.requests.schema.ts` | Matched |
| 0032 | Merchant catalog permission data; no FK declaration | Existing catalog/identity schema | No FK to map |
| 0033 | Adds master-order idempotency fingerprint; no FK | `orders/orders.schema.ts` | No FK to map |
| 0034 | `catalog_imports.uploaded_by → users.id`; `catalog_import_errors.import_id → catalog_imports.id` CASCADE | `catalog-import/catalog-import.schema.ts` | Matched |
| 0035–0036 | Widen attribute type and catalog-import status columns; no FK | Taxonomy/catalog-import schemas | No FK to map |
| 0037 | `favorites.user_id → users.id` and `product_id → products.id`, CASCADE | `catalog/catalog.schema.ts` | Matched |
| 0038 | `product_sources.product_id → products.id`, CASCADE | `catalog/catalog.schema.ts` | Matched |
| 0039 | Drops the prior cart item uniqueness constraint and replaces it with partial unique indexes; no FK | `orders/cart.schema.ts` documents the migration-owned partial unique indexes | No FK to map; index metadata is intentionally migration-owned |
| 0040 | `shipments.order_id → orders.id`; `store_id → stores.id`; optional assigned driver → users; `shipment_events.shipment_id → shipments.id`; optional actor → users | `orders/shipment.schema.ts` | Matched |

The shipment FKs remain independent: `shipments.order_id` and `shipments.store_id` do not themselves enforce that the referenced order belongs to the referenced store. The previously documented `OrdersService`/carrier-worker checks are the separate lineage controls. No DDL/schema change is proposed.


## Shipping, carrier and product-governance FK crosswalk — migrations 0041–0057 — 29 November 2026

| Migration | FK / schema effect | Current Drizzle mapping | Result |
|---|---|---|---|
| 0041 | shipping_methods/delivery_zones → stores; delivery_zone_methods → zones/methods; shipment_labels/delivery_proofs → shipments; driver_profiles → users/orgs; driver_store_assignments → driver_profiles/stores; carrier_webhook_events → shipments | `orders/shipment.schema.ts` and `shipping/shipping.schema.ts` | Matched |
| 0042 | Adds `shipments.shipping_method_id → shipping_methods.id` | `shipping.schema.ts` | Matched |
| 0043 | carrier_credentials → organizations/users; carrier_configurations → organizations/carrier_credentials/stores | `shipping.schema.ts` | Matched |
| 0044–0046 | Adds webhook-token / carrier hardening / operational fields; no FK declarations | `shipping.schema.ts` | No new FK to map |
| 0047–0050 | Adds order completion/cancellation and shipment exception metadata; no FK declarations | `orders.schema.ts`, `shipment.schema.ts` | No new FK to map |
| 0051 | Adds variant weight precision and CHECK constraint; no FK | `catalog.schema.ts` | Not part of FK count |
| 0052 | Adds catalog-import execution/error tracking fields; no FK | `catalog-import.schema.ts` | No new FK to map |
| 0053 | Creates attribute backfill error records without FK | No FK declaration in the migration; taxonomy schema does not declare one | No FK to map |
| 0054 | store_members → stores/users, both CASCADE | `merchant.schema.ts` | Matched |
| 0055 | import_job_chunks.import_job_id → import_jobs.id CASCADE; inventory quantity CHECK constraints | `catalog.schema.ts` importJobChunks and `inventory.schema.ts` | Matched FK; checks are separate |
| 0056 | products.reviewed_by → users; product_moderation → products/users | `catalog.schema.ts` | Matched |
| 0057 | product_offer_review_state → products/merchant_offers | `catalog.offer.schema.ts` | Matched |

Migration 0041 contains a comment mentioning shipment-label storage references, but its label/proof tables use explicit shipment FKs as shown above; the prose comment is not itself an additional constraint. Migration 0042 adds a named shipment-to-shipping-method FK after the column was first introduced without a reference in 0041; the current shipping schema represents the final FK. Migration 0043 carrier configuration relationships are independent FKs and do not prove that the credential and store share the same organization/provider; `CarrierConfigurationsService` performs those separate org/provider checks as already documented.

The 0053 backfill error table intentionally has no FK to attribute definitions or source rows, allowing error records to survive failed/deleted source entities. No DDL/schema change is proposed.


## Returns and shipment route-to-service predicate review — 29 November 2026

Additional bounded callsite review was performed after the migration mapping:

- `ReturnsController` applies `TenantDatabaseContextInterceptor` at class scope. Buyer routes pass the authenticated subject into `createReturnRequest`, `getReturnRequest`, and transition methods. Merchant list requires a store ID and delegates to `listReturnsForStore`, which verifies store organization and active store membership. Buyer return creation resolves the order and requires `order.buyerId === caller.sub`. Merchant state transitions resolve the associated order's store and require both `assertStoreInOrg` and `assertStoreMember`; system-only transitions (expire/escalate/refund pending/refunded/refund failed) reject non-privileged callers. Admin list/transition routes have explicit permission metadata.
- `ShipmentOperationsController` uses transaction-bound user actor context for shipment reads and mutations. `createCarrierShipment` and label/list paths use the tenant interceptor; cancellation/tracking/detail paths use `withCallerDatabaseContext`. External carrier HTTP calls are outside the DB actor transaction, while local status/event writes return to the caller-scoped context.
- `assertShipmentAccessible` independently loads the store and order and rejects missing lineage or `order.storeId !== shipment.storeId` before role-specific access. The shipment list query also includes `orders.storeId = shipments.storeId` and limits non-privileged users to stores in their active organization after active-membership verification.
- The sampled routes therefore address the cross-row shipment FK gap at the application layer. This is a bounded route/service review, not a proof of every internal caller or every shipment worker path. No new confirmed implementation gap was found; no code change is proposed.


## 0059 object-level crosswalk correction and completion — 29 November 2026

A line-by-line re-read of `0059_return_requests.sql` exposed an incomplete four-row summary in the earlier object-level section. The migration creates six deferred FK constraints in addition to the inline FKs on the return-request tables. The complete deferred set is:

| Constraint | SQL location | Drizzle representation | Classification |
|---|---:|---|---|
| `fk_refunds_return_request`: `refunds.return_request_id → return_requests.id`, SET NULL | 77–78 | `payments.schema.ts` nullable `returnRequestId` plain UUID; migration-owned by design | Migration-owned, intentionally omitted inline |
| `fk_disputes_return_request`: `disputes.return_request_id → return_requests.id`, SET NULL | 90–91 | `reviews/support.schema.ts` `returnRequestId` with SET NULL | Matched |
| `fk_refunds_dispute`: `refunds.dispute_id → disputes.id`, SET NULL | 98–99 | `payments.schema.ts` nullable `disputeId` plain UUID; migration-owned by design | Migration-owned, intentionally omitted inline |
| `fk_return_items_inventory`: `return_request_items.inventory_item_id → inventory_items.id`, SET NULL | 106–107 | `returns.schema.ts` `inventoryItemId` with SET NULL | Matched; omitted from the earlier four-row summary |
| `fk_return_requests_refund`: `return_requests.refund_id → refunds.id`, SET NULL | 114–115 | `returns.schema.ts` `refundId` with SET NULL | Matched; omitted from the earlier four-row summary |

The two initially declared table relationships in this migration are also represented in `returns.schema.ts`: `return_requests.sub_order_id → orders.id` and `payment_record_id → payment_records.id`, plus `buyer_id → users.id`; `return_request_items.return_request_id → return_requests.id` and `order_item_id → order_items.id`; `return_request_events.return_request_id → return_requests.id` and `actor_id → users.id`. The optional `inspected_by` and `resolved_by` user links are also represented. The full migration 0059 edge set is therefore mapped at source level, with exactly two known migration-owned refund back-links intentionally absent from inline Drizzle references.

**Correction to earlier line citations:** lines 71–72 add the two nullable refund columns; they are not themselves the FK declarations. The actual FK clauses are at lines 77–78 and 98–99. Do not rely on the earlier shorthand ranges that described lines 71–79 / 71–84 as the complete constraint locations.

This correction does not resolve the repository-wide 179 SQL DDL / 178 Drizzle declaration count. The known duplicate/no-op in 0061 and the two migration-owned edges remain separately classified; the remaining global object-by-object accounting is still open. No historical SQL or schema code was changed.


## Fresh full-tree static count recheck — 29 November 2026

A fresh raw-source pass was performed at baseline `fc5e077e8043926db65732f3f6f1bcf204a5997e`, using the complete non-truncated Git tree and all 77 numbered migration files plus all 25 schema modules in the schema barrel. This recheck supersedes the earlier inventory counts above; the previous 182-token / 179-DDL count was understated.

| Source range | SQL REFERENCES tokens | Notes |
|---|---:|---|
| 0001–0010 | 55 | Includes one inline-comment mention in 0006 |
| 0011–0020 | 19 | |
| 0021–0030 | 22 | |
| 0031–0040 | 13 | |
| 0041–0050 | 18 | Includes one comment-only mention in 0041 |
| 0051–0060 | 38 | |
| 0061–0070 | 18 | Includes the 0061 redundant IF NOT EXISTS reference |
| 0071–0077 | 3 | Includes one comment-only mention in 0075 |
| **Total** | **186** | **183 SQL DDL REFERENCES clauses after excluding the three comment mentions** |

The 25 Drizzle schema modules contain **178** literal `.references()` calls on the same baseline. No `foreignKey()` declaration was found in those modules. Therefore the current raw-source comparison is **183 SQL DDL clauses vs 178 Drizzle inline declarations**, not the earlier 179 vs 178. The 0061 redundant `ADD COLUMN IF NOT EXISTS refunds.return_request_id ... REFERENCES` is one of the 183 textual DDL clauses but is a no-op after migration 0059 has created that column. Removing that no-op for effective-history comparison leaves 182 distinct migration-introduced FK declarations. Three are confirmed intentionally migration-owned and absent from inline Drizzle references: `products.product_type_id`, `refunds.return_request_id`, and `refunds.dispute_id`. That leaves **one additional SQL-only edge to identify** before the count can reconcile to 178. Do not guess which edge it is or change schema/DDL from arithmetic.

The inventory was produced by fetching every numbered migration and every schema module from the exact baseline ref and counting the literal SQL keyword / Drizzle call patterns. It is a static source count, not a live catalog assertion. The 182 historical catalog snapshot remains a separate evidence layer and has not been refreshed. The remaining next step is to compare the complete per-object SQL FK edge set to the 178 Drizzle declarations and locate the one additional SQL-only mapping (or disprove the assumptions behind the three migration-owned classifications) with table/column evidence.


## Final missing edge identified — shipments.shipping_method_id — 29 November 2026

The remaining one-edge difference is now explained by an additional migration-owned relationship that the earlier migration crosswalk incorrectly marked as matched:

| SQL relationship | SQL source | Current Drizzle representation | Classification |
|---|---|---|---|
| `shipments.shipping_method_id → shipping_methods.id ON DELETE SET NULL` | `0042_shipping_methods_enhancement.sql`, named constraint `fk_shipments_shipping_method` (the `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` block) | `orders/shipment.schema.ts` declares `shippingMethodId: uuid('shipping_method_id')` as a plain UUID with no `.references()` call | Fourth migration-owned FK; intentionally absent from the inline Drizzle reference count in order to avoid a circular module dependency |

The dependency cycle is directly visible in the current source: `orders/shipment.schema.ts` imports `orders`, `stores`, and `users`; `shipping/shipping.schema.ts` imports `shipments` from `orders/shipment.schema.ts`, and exports `shippingMethods`. Adding a direct runtime import of `shippingMethods` back into `orders/shipment.schema.ts` would create the reverse module edge. The schema comment already identifies `shippingMethodId` as an FK, but the field declaration does not document that migration 0042 owns the database constraint. This is a Drizzle representation omission by architecture, not evidence that the database FK is absent. Do not add a reverse import or change DDL as part of this audit.

### Count reconciliation — now explained

- 186 SQL `REFERENCES` tokens across all 77 migrations.
- Three comment mentions excluded → 183 textual SQL DDL clauses.
- One redundant 0061 `ADD COLUMN IF NOT EXISTS refunds.return_request_id ... REFERENCES` clause is a no-op after migration 0059 → 182 effective migration-introduced FK edges.
- Four effective edges are intentionally absent from inline Drizzle `.references()` declarations due module-cycle boundaries: `products.product_type_id → product_types.id` (0025); `refunds.return_request_id → return_requests.id` (0059); `refunds.dispute_id → disputes.id` (0059); and `shipments.shipping_method_id → shipping_methods.id` (0042).
- 182 effective edges minus these four migration-owned edges = **178**, exactly matching the 178 inline Drizzle `.references()` declarations across the 25 schema modules.

This closes the static source-count reconciliation. It does not prove the current live catalog equals migration history; the historical 182-FK catalog snapshot remains a separate, stale evidence layer pending a separately authorized read-only export. The earlier statement in this document that migration 0042's FK was represented in the final Drizzle schema is corrected by this section: the column exists in Drizzle, but its FK declaration is migration-owned and intentionally omitted from inline references.


## Unique constraints, partial indexes and CHECK constraints — first source pass — 29 November 2026

This is a bounded first pass, not a declaration that every unique/index/CHECK object across all 77 migrations and 25 schema modules has been reconciled. It deliberately keeps three categories separate: table-level UNIQUE constraints, unique indexes (including partial unique indexes), and ordinary partial indexes. No live catalog query was performed.

### Exact SQL evidence inspected

| Migration | SQL object | Current Drizzle representation / classification |
|---|---|---|
| 0001_identity.sql:13–14 | `users.phone` and `users.email` unique | Current `identity.schema.ts` uses `.unique()` on both. Migration 0064 later makes phone nullable; uniqueness remains a separate invariant. |
| 0001_identity.sql:18, 27, 33, 66 | CHECK constraints for user status, organization type, organization verification status, and organization-membership status | The reviewed identity schema fields do not encode these SQL CHECK expressions. Keep the allowed-value checks in the migration-owned integrity layer; do not assume TypeScript unions/defaults replace DB enforcement. |
| 0001_identity.sql:42, 49, 68, 75 | Unique role key, permission key, `(org_id,user_id)` membership pair, and session token hash | Identity schema has inline `.unique()` for role/permission keys and token hash. The composite membership uniqueness is migration-owned in the inspected schema representation. |
| 0001_identity.sql:83 | Partial index on active sessions: `user_id WHERE revoked_at IS NULL` | Not represented by a matching partial-index declaration in the inspected `identity.schema.ts`; migration-owned query index. |
| 0004_catalog.sql:30, 44, 81, 108 | Unique `(categories.store_id, slug)`, `brands.slug`, `(products.store_id, slug)`, and `(product_variants.product_id, sku)` | Current catalog schema has inline `.unique()` for `brands.slug`; the three composite constraints are not represented by inline unique declarations in the inspected schema module. |
| 0004_catalog.sql:35–36, 52, 85–88, 113, 135, 162 | Partial indexes for category/store/active filters, brand activity, product category/brand/status/availability, non-null variant barcode/media variant, and unfinished import jobs | These are query indexes, not uniqueness rules. No corresponding partial-index declarations were found in the inspected catalog schema module. |
| 0005_inventory.sql:24 | Unique `(variant_id, warehouse_id)` on inventory items | `inventory.schema.ts` documents one row per variant/warehouse but does not declare the composite unique constraint inline; classify as migration-owned and retain as a critical inventory invariant. |
| 0005_inventory.sql:29 | Partial low-stock index on generated `qty_available`, filtered by reorder point and alert flag | Migration-owned partial query index; no matching Drizzle index declaration in the inspected inventory schema. |
| 0005_inventory.sql:58 | Partial stock-movement reference index where `reference_id IS NOT NULL` | Migration-owned partial query index; distinct from FK or uniqueness semantics. |
| 0009_cart.sql:21 | Partial active-cart index on `(user_id,status)` where status is ACTIVE | Migration-owned query index. |
| 0009_cart.sql:40 | Initial unique `(cart_id,variant_id)` constraint on cart items | Superseded by migration 0039's offer-aware partial unique indexes; do not count this initial constraint as an additional final-state uniqueness rule. |
| 0017_saved_suppliers.sql:14 | Unique `(user_id,store_id)` | `catalog.schema.ts` explicitly documents that uniqueness is enforced by migration 0017; no inline composite unique declaration. |
| 0038_product_sources.sql:21 | Named unique `(product_id,source_type,source_url)` | `catalog.schema.ts` documents this idempotency constraint as database-enforced; no inline composite unique declaration. |
| 0074_reconciliation_tenant_version_integrity.sql | Unique index `(period_start,period_end,currency,version,org_id) NULLS NOT DISTINCT` | `returns/financial.schema.ts` contains no index/unique builder in the inspected source. Treat this as a migration-owned unique index; NULLS NOT DISTINCT is material because the legacy/global NULL org scope must also be unique. |

### Additional partial-unique-index candidates already recorded in source

- `product_variants(product_id,combination_key)` is documented in `catalog.schema.ts` as a partial unique index; NULL combination keys are intentionally allowed until typed variant attributes exist. The exact creating migration and predicate still need to be re-opened and recorded with line-level evidence in the next pass.
- Cart uniqueness after migration 0039 is documented in `orders/cart.schema.ts`: `(cart_id,variant_id,offer_id) WHERE offer_id IS NOT NULL` and `(cart_id,variant_id) WHERE offer_id IS NULL`. This preserves separate seller/offer lines while avoiding duplicate legacy no-offer lines. The exact 0039 SQL and drop/replace history remain to be re-verified directly before finalizing the migration ledger.

### CHECK-constraint work still open

- Migration 0001 CHECK expressions are directly confirmed above.
- Earlier migration crosswalk notes identify additional CHECK work in migration 0020 (stock-movement type), 0051 (variant weight precision/range), and 0055 (inventory quantity relationships). Their exact SQL names, predicates, later alteration/drop history, and corresponding service/schema evidence remain to be fetched and mapped line-by-line.
- Do not translate a CHECK into an application-only validator or change historical DDL during this audit. The database predicate and any service-level validation have different roles.

### Interpretation and next bounded work

- The first pass already shows why counting only Drizzle `.unique()` calls is insufficient: composite uniqueness, partial unique indexes, partial query indexes and CHECK constraints are separate SQL objects, and some are intentionally migration-owned.
- No missing runtime implementation or database defect is asserted from these representation differences. In particular, do not add Drizzle imports/index builders or alter SQL until the full 77-migration inventory, final migration history, and intended ORM migration ownership are reconciled.
- Next: reopen the exact migrations for 0016, 0020, 0025, 0039, 0051 and 0055; enumerate all remaining `UNIQUE`, `CREATE [UNIQUE] INDEX`, `CHECK`, and later `DROP/ALTER` statements; then inspect all 25 schema modules for matching `.unique()`, `uniqueIndex()`, `index()`, and `check()` declarations. Keep live catalog parity separate and unverified.
- No database connection/query, migration, seed/reset/bootstrap, staging mutation, grant/default ACL/RLS change, CI dispatch, deployment, worker activation, provider call, Render mutation, restart or release was performed.


## Exact migration-history expansion — identity, catalog, cart, inventory and finance constraints — 29 November 2026

The exact filenames were resolved from the develop migration directory (77 SQL files). Direct source reinspection covered 0016, 0020, 0025, 0037, 0039, 0051, 0055, 0057, 0061, 0062, 0063, 0064, 0066 and 0074, alongside 0001, 0004, 0005, 0009, 0017 and 0038.

### Verified unique objects and final history

| Migration | Final SQL rule | Current Drizzle mapping / status |
|---|---|---|
| 0016 | Unique index on organizations.invite_code | identity.schema.ts declares .unique(); matched |
| 0025 | Partial unique indexes on non-null products.gtin and products.ean | No matching unique declarations in catalog.schema.ts; migration-owned. MPN is intentionally not globally unique |
| 0025 | Partial unique product_variants(product_id, combination_key) WHERE combination_key IS NOT NULL | catalog.schema.ts documents the rule but has no inline index builder; migration-owned |
| 0037 | Unique favorites(user_id, product_id) | catalog schema has no composite unique builder; migration-owned |
| 0039 | Two partial unique cart indexes: (cart_id,variant_id,offer_id) WHERE offer_id IS NOT NULL; (cart_id,variant_id) WHERE offer_id IS NULL | orders/cart.schema.ts documents both exact predicates; no Drizzle index builder. Migration 0039 explicitly drops 0009's cart_items_cart_id_variant_id_key; replacement, not a third final-state rule |
| 0055 | UNIQUE(import_job_id, chunk_index) | catalog-import schema has no composite unique builder in the inspected source; migration-owned |
| 0057 | UNIQUE(offer_id, review_cycle_id) on product_offer_review_state | catalog.offer.schema.ts still requires exact field/index comparison; migration is authoritative in this pass |
| 0061 | Unique index on commission_reversals(idempotency_key) | returns/financial.schema.ts has no inline unique builder; migration-owned idempotency rule |
| 0061 | Unique index on settlement_adjustment_approvals(adjustment_id, approver_id) | financial schema declares fields but no composite unique builder; migration-owned |
| 0062 → 0074 | 0062 creates idx_reconciliation_runs_unique_version(period_start,period_end,currency,version); 0074 explicitly drops it and replaces it with a unique index over (period_start,period_end,currency,version,org_id) NULLS NOT DISTINCT | financial schema has no unique/index builder. The final 0074 rule, not the superseded 0062 rule, defines current migration uniqueness |
| 0063 | Unique ops_alerts(dedup_key); two mutually exclusive partial unique allowlist indexes: (org_id,store_id) WHERE store_id IS NOT NULL and (org_id) WHERE store_id IS NULL | Operational tables not represented by the business module schema files inspected in this pass; migration-owned pending full schema-barrel inventory |

Earlier findings remain: saved-supplier (user_id,store_id), product-source (product_id,source_type,source_url), and inventory-item (variant_id,warehouse_id) are SQL-enforced composite uniques documented by their Drizzle modules but not represented by inline unique builders. The initial 0009 cart unique was replaced by 0039.

### CHECK constraint history and ORM representation

| Migration | Database CHECK predicate(s) | Current Drizzle representation |
|---|---|---|
| 0001 | User status; organization type; organization verification status; organization-member status | No matching check() declarations in inspected identity.schema.ts |
| 0020 | stock_movements.movement_type limited to ADJUST, RESERVE, RELEASE, SALE, CANCEL, IMPORT, RETURN | No matching CHECK builder in inventory.schema.ts; migration-owned |
| 0051 | product_variants.weight_grams IS NULL OR weight_grams > 0 | No matching CHECK builder in catalog.schema.ts; migration-owned |
| 0055 | Import chunk status vocabulary; non-negative chunk index; end row >= start row; non-negative attempt count; inventory on-hand >= 0; inventory reserved >= 0 | No matching CHECK builders in inspected catalog-import/inventory schemas; migration-owned |
| 0061 | Settlement-record status; commission-reversal status, amount bounds and responsibility category; settlement-adjustment status, type, FX status and positive amount; reconciliation-run status | No matching CHECK builders in returns/financial.schema.ts; migration-owned |
| 0062 | Replaces chk_settlement_adjustments_type to include DELIVERY_FEE_EXCEPTION | Financial schema does not encode this database predicate |
| 0064 | users_at_least_one_identifier: phone must exist or email must be non-null and non-blank after BTRIM | No matching CHECK builder in identity.schema.ts; migration-owned |
| 0066 | Device credential expiry <= hard expiry; revocation reason requires revocation timestamp; credential hash must be lowercase 64-character SHA-256 hex | No matching CHECK builders in identity.schema.ts; migration-owned |

Important 0055 omission is deliberate: it explicitly does not add qty_reserved <= qty_on_hand, because the then-current transferStock path could observe an unlocked pair while a concurrent reservation changes it. The migration comment says this invariant requires locking hardening first. Do not describe that absent CHECK as accidental or add it without a fresh concurrency/locking proof.

Migration 0064 has a two-part identity rule. It makes users.phone nullable, then adds the CHECK requiring at least one usable phone/email identifier. It also creates a partial unique email index on LOWER(BTRIM(email)) WHERE email IS NOT NULL AND BTRIM(email) <> ''. The current Drizzle users.email.unique() is a case-sensitive column-level unique declaration; it does not express the normalized, case-insensitive, trimmed partial index. The SQL index is the authoritative normalized-email collision rule. The migration detects and rebuilds an earlier weaker lower(email)-only index rather than trusting IF NOT EXISTS.

### Partial query indexes versus partial unique indexes

- Partial unique rules: 0025 GTIN/EAN/variant-combination; 0039 offer/no-offer cart lines; 0063 tenant/store allowlist split; 0064 normalized email.
- Ordinary partial query indexes: 0001 active sessions; 0004 category/product/variant/media/import filters; 0005 low-stock and non-null movement references; 0009 active carts; 0027 product/offer/variant lookup indexes; 0057 active offer-review snapshots; 0066 active device credentials and non-null session provenance; 0061 unresolved reconciliation discrepancies; 0063 open operational alerts.
- Ordinary non-partial indexes are separate from both lists; they are performance structures, not integrity constraints.

### Representation boundary and audit conclusion

The inspected Drizzle modules use .unique() for selected single-column keys (users phone/email, organization invite code, role/permission keys, session token hash, brand slug and device credential hash). Composite uniqueness, partial unique indexes, and CHECK expressions are predominantly migration-owned in the inspected modules. Comments documenting a database rule are useful provenance but are not executable ORM declarations.

This is an ORM representation boundary, not by itself a defect: migration-owned constraints can be intentional, and no migration/DDL or application code should be altered solely to make Drizzle declarations look symmetrical. Each migration-owned rule must remain in the documented source-of-truth ledger and be tested where application behavior depends on it.

This pass is still bounded: it re-opened the exact high-value migration families listed above and selected matching schema modules, but it is not yet a machine-generated exhaustive inventory of all unique/index/CHECK DDL and all 25 schema modules. Remaining work is to enumerate every migration line and all schema builders, verify later drop/replace history, and identify any schema-only declaration. No live catalog parity is asserted.


## Full Drizzle schema-builder scan — all 25 schema-barrel modules — 29 November 2026

All 25 source files re-exported by apps/api/src/drizzle/schema.ts were fetched from develop and scanned for column .unique(), uniqueIndex(), index(), and check() declarations. The source-level scan found:

- 15 column .unique() declarations across identity, merchant, catalog, taxonomy, orders, payments and bootstrap schemas.
- Two uniqueIndex() declarations: store_members(store_id,user_id) in merchant.schema.ts and credential-scoped carrier webhook deduplication in shipping.schema.ts.
- Two ordinary index() declarations, both on store_members(store_id) and store_members(user_id) in merchant.schema.ts.
- Zero Drizzle check() declarations in the 25 schema modules.

### Crosswalk corrections and newly confirmed matches

- Migration 0054 store_members UNIQUE(store_id,user_id) is represented by merchant.schema.ts uniqueIndex('uq_store_members_store_user'); the same schema's two ordinary indexes match 0054's store/user lookup indexes. The role/status CHECKs in 0054 remain migration-owned.
- Migration 0072 drops the prior global carrier-webhook dedup constraint/index and creates the partial unique index on (credential_id,external_delivery_id) WHERE credential_id IS NOT NULL. shipping.schema.ts declares the same named uniqueIndex with the same predicate; this is a matched Drizzle representation, not an omitted migration-only index.
- Migration 0075 payment_proof_upload_intents.storage_key UNIQUE is represented by payments.schema.ts storageKey.unique(). Its size/status/attempt/lease-consistency CHECKs are migration-owned; no check() builder exists.
- Migration 0067 bootstrap_authorizations.token_digest UNIQUE is represented by system/bootstrap.schema.ts tokenDigest.unique().
- Migration 0010 master_orders.idempotency_key UNIQUE and order_financial_breakdown.order_id UNIQUE are represented by orders.schema.ts idempotencyKey.unique() and orderId.unique().
- Migration 0023 attribute_definitions.code UNIQUE and attribute_groups.name UNIQUE are represented by catalog.taxonomy.schema.ts code.unique() and name.unique(). The attribute_options(attribute_id,value) composite unique remains migration-owned.
- Migration 0024 product_types(code,version) and product_type_attributes(product_type_id,attribute_definition_id) composite unique rules are not declared with Drizzle unique builders in the inspected taxonomy schema; migration-owned.
- Migration 0057 product_offer_review_state(offer_id,review_cycle_id) unique is not declared with a Drizzle unique builder in catalog.offer.schema.ts; migration-owned.
- Migration 0054 is therefore removed from the earlier generic list of unrepresented composite uniques. The store-member pair is represented by a Drizzle uniqueIndex builder.

### Consolidated ORM boundary

The scan confirms Drizzle currently models selected column uniqueness and the two explicit composite/partial unique indexes above, plus the two store-member lookup indexes. It does not model SQL CHECK constraints in any of the 25 modules. Many other SQL composite uniques and partial unique indexes are intentionally or historically migration-owned and are documented by comments or not mentioned in schema code. Those comments do not create ORM constraints.

This scan is exact for builder-call presence in the 25 schema-barrel files at the current develop baseline. It does not prove that every SQL object has been mapped to a final object after all migrations; the full 77-file DDL ledger and later replacement/drop crosswalk remain in progress. No DB catalog parity is asserted.


## Full 77-migration candidate scan and constraint lifecycle ledger — 29 November 2026

All 77 numbered migration files (0001–0077) on develop were fetched and scanned line-by-line for candidate CREATE INDEX / CREATE UNIQUE INDEX, UNIQUE, CHECK, ADD CONSTRAINT, DROP INDEX and DROP CONSTRAINT statements. This is a source-token/candidate scan, not a SQL parser or live catalog proof; comments and guarded DO blocks were manually distinguished in the high-value lifecycle cases. Combined with the separate scan of all 25 Drizzle schema-barrel modules, this closes the repository-source inventory pass for these builder/DDL families. Object-by-object final mapping and any remaining ambiguity are still tracked below.

### Consolidated unique and partial-unique ledger

| Migration(s) | Unique rule / lifecycle | ORM status |
|---|---|---|
| 0001 | users phone/email, roles key, permissions key, organization_members(org_id,user_id), sessions token_hash | Selected single-column keys use Drizzle .unique(); organization member pair is migration-owned |
| 0004 | categories(store_id,slug), brands.slug, products(store_id,slug), product_variants(product_id,sku) | brands.slug is .unique(); three composite rules are migration-owned |
| 0005 | inventory_items(variant_id,warehouse_id) | Migration-owned |
| 0006 | price_tiers(price_list_id,variant_id,min_qty) | Migration-owned |
| 0008 | promotions(store_id,code) | Migration-owned |
| 0009 → 0039 | Initial cart_items(cart_id,variant_id) is dropped; replaced by two offer-aware partial unique indexes | Migration-owned; cart.schema.ts documents both final predicates |
| 0010 | master_orders.idempotency_key; order_financial_breakdown.order_id | Both represented by Drizzle .unique() |
| 0011 | reviews(order_id,reviewer_id,subject_id,subject_type); conversations(order_id,participant_1,participant_2) | Migration-owned |
| 0012 | notification_preferences(user_id,type,channel); device_tokens(user_id,token) | Migration-owned |
| 0016 | organizations.invite_code | Drizzle .unique() |
| 0017 | saved_suppliers(user_id,store_id) | Migration-owned |
| 0023–0024 | attribute_definitions.code; attribute_groups.name; attribute_options(attribute_id,value); product_types(code,version); product_type_attributes(product_type_id,attribute_definition_id) | First two represented by Drizzle .unique(); three composite rules migration-owned |
| 0025 | product_attribute_values(product_id,attribute_definition_id); variant_attribute_values(variant_id,attribute_definition_id); partial unique products.gtin/products.ean; partial unique product_variants(product_id,combination_key) where key is non-null | Migration-owned in inspected Drizzle schema; catalog comments document the combination rule |
| 0026 | Partial unique merchant offers: (store_id,variant_id) where variant_id IS NOT NULL; (store_id,product_id) where variant_id IS NULL | Migration-owned |
| 0037 | favorites(user_id,product_id) | Migration-owned |
| 0038 | product_sources(product_id,source_type,source_url) | Migration-owned |
| 0040 | shipments(order_id) | Migration-owned |
| 0041 → 0043 | shipment_labels(shipment_id) uniqueness is removed by 0043 to support multi-label shipments; delivery_proofs(shipment_id) and driver_profiles(user_id) remain unique | Migration-owned; do not restore label one-to-one uniqueness |
| 0041 → 0072 | carrier_webhook_events(provider_key,external_delivery_id) global unique is dropped by 0072 and replaced with credential-scoped partial unique (credential_id,external_delivery_id) where credential_id IS NOT NULL | Final 0072 rule is represented by shipping.schema.ts uniqueIndex() with the same predicate |
| 0042 | Partial unique shipping_methods(store_id,key) where key IS NOT NULL | Migration-owned |
| 0043 | carrier_credentials(org_id,provider_key,environment) unique; shipment-label uniqueness dropped and replaced with ordinary/partial lookup indexes | Migration-owned |
| 0044 | carrier_credentials.webhook_token unique | Migration-owned |
| 0046 | Partial unique shipment_events.external_event_id where external_event_id IS NOT NULL; replaces redundant non-unique event indexes from 0043/0045 | Migration-owned |
| 0054 | store_members(store_id,user_id) | Represented by merchant.schema.ts uniqueIndex(); its store/user lookup indexes are also represented |
| 0055 | import_job_chunks(import_job_id,chunk_index) | Migration-owned |
| 0057 | product_offer_review_state(offer_id,review_cycle_id) | Migration-owned |
| 0058 | Partial unique payment_records.idempotency_key; payment_events.provider_event_id; refunds.idempotency_key; settlement_records(sub_order_id,payment_record_id) for active statuses | Migration-owned |
| 0059 | Partial unique return_requests.idempotency_key and one active return per sub_order_id | Migration-owned |
| 0060 | business_calendar_holidays(calendar_id,holiday_date) | Migration-owned |
| 0061 | commission_reversals.idempotency_key; settlement_adjustment_approvals(adjustment_id,approver_id) | Migration-owned |
| 0062 → 0074 | Reconciliation unique index on (period_start,period_end,currency,version) is dropped/replaced by (period_start,period_end,currency,version,org_id) NULLS NOT DISTINCT | Final 0074 rule is migration-owned; NULL org scope is deliberately unique |
| 0063 | ops_alerts.dedup_key; two partial unique pilot allowlist indexes split between store-specific and org-wide rows | Migration-owned |
| 0064 | Partial unique users email on LOWER(BTRIM(email)) excluding NULL/blank values | Migration-owned; Drizzle users.email.unique() is not equivalent to this normalized expression/predicate |
| 0066 | device_credentials.credential_hash unique | Represented by Drizzle .unique() |
| 0067 | bootstrap_authorizations.token_digest unique | Represented by Drizzle .unique() |
| 0075 | payment_proof_upload_intents.storage_key unique | Represented by Drizzle .unique() |

### Consolidated CHECK ledger and replacement history

| Migration(s) | Database CHECK rules / lifecycle |
|---|---|
| 0001 | User status; organization type; organization verification status; organization-member status |
| 0002 → 0045 | Audit actor_type and outbox status vocabulary. Migration 0045 drops/recreates the outbox status CHECK to include PROCESSING and DEAD_LETTER |
| 0011 | Review rating constrained to 1–5 |
| 0020 | Stock movement type constrained to the documented movement vocabulary |
| 0051 | Variant weight is NULL or positive |
| 0054 | Store member role and status vocabularies |
| 0055 | Import chunk status, non-negative chunk index, end_row >= start_row, non-negative attempt count; inventory on-hand and reserved quantities non-negative. It deliberately omits qty_reserved <= qty_on_hand because the migration documents a concurrency/locking hazard |
| 0058 → 0059 → 0061 | Payment status/method, positive refund amount/status, settlement status. Settlement status is extended by 0059 to include ADJUSTMENT and by 0061 to include REJECTED |
| 0059 → 0060 | Return request status, inspection/item condition, positive item quantity, positive requested refund; 0060 replaces return status to include ESCALATED and adds responsibility-category vocabulary |
| 0060 | Business calendar working_days non-empty and within 1–7; start_time < end_time |
| 0061 → 0062 | Commission reversal status, amount bounds and responsibility; settlement adjustment status/type/FX/amount; reconciliation run status. 0062 replaces settlement-adjustment type CHECK to include DELIVERY_FEE_EXCEPTION |
| 0064 | At least one usable user identifier: phone non-null or email non-null/non-blank after BTRIM |
| 0066 | Device credential expiry <= hard expiry; revocation reason requires revoked_at; credential hash must be lowercase 64-hex SHA-256 |
| 0075 | Payment proof upload size bounds, status vocabulary, non-negative attempts, and lease owner/expiry NULL-pair consistency |

The full 25-module Drizzle scan found no check() declarations. TypeScript unions, comments, application validation and SQL CHECK constraints are distinct enforcement layers; the SQL rules remain authoritative at the database boundary.

### Important index lifecycle corrections

- Cart: 0009's one-line-per-variant unique constraint is not part of final state after 0039. 0039 drops it and creates separate offer-present and offer-absent partial unique indexes.
- Shipment labels: 0041's unique shipment_id is explicitly dropped by 0043; multiple labels per shipment are intended.
- Shipment events: 0043/0045 create redundant non-unique external-event indexes; 0046 drops them and adds the partial unique external_event_id dedup index.
- Carrier webhooks: 0041's provider/external-delivery global unique is explicitly dropped by 0072; credential_id-scoped partial uniqueness is the final rule. 0077 later handles legacy rows lacking credential binding without reintroducing global uniqueness.
- Reconciliation runs: 0062's pre-org unique index is explicitly dropped by 0074; the final org-scoped NULLS NOT DISTINCT index is authoritative.
- Operations alerts: 0063's open-alert query index is dropped/recreated by 0073 to include SENDING alongside PENDING/SENT/FAILED.

### Final scope statement

The 77-file migration candidate scan and 25-module ORM builder scan are complete at repository-source level. The object lifecycle crosswalk now includes the high-risk unique/check transitions above. This does not mean every ordinary query index has been individually compared to a Drizzle index declaration; it means the candidate DDL and ORM builder inventories are enumerated and all integrity-relevant unique/CHECK families and known drop/replace sequences have been classified. No live catalog parity is asserted; the historical staging snapshot remains stale pending separately authorized read-only inspection. No database connection/query, migration execution, schema/DDL change, staging mutation, CI dispatch, deployment, worker activation or release was performed.


## Service/test consistency finding — automatic offer cart-line merge — 29 November 2026

A bounded source review of the migration 0039 cart partial-unique rules found one concrete application mismatch in CartService:

- Both addItem and addItems looked up an existing cart row using the explicitly supplied offerId, or offer_id IS NULL when the buyer did not explicitly select an offer.
- The subsequent resolveOfferPrices call can automatically select an active variant-level or product-level merchant offer with a price_list_id and return that offer's ID. The inserted row is therefore offer-backed even though the earlier lookup searched only for a NULL offer.
- A repeated add for that same variant/automatically selected offer could miss the existing row and attempt a second insert under the same (cart_id,variant_id,offer_id) partial unique key created by migration 0039. The database constraint protects integrity, but the user-facing operation would fail instead of incrementing the existing line.

### Implemented correction

- Added a shared CartService helper to resolve the automatic offer identity using the same active-offer scope and precedence as price-resolution: exact variant-level offer first, then product-level offer. It returns an offer ID only when the selected offer has a price list, matching resolveOfferPrices' persisted offerId semantics.
- Both single-item and batch-add paths now query the existing cart line using that resolved identity before calculating final quantity and repricing.
- If the offer identity changes between the identity lookup and the pricing resolution, single add fails with a retryable conflict and batch add skips the line with a retry message rather than merging into the wrong seller's line.
- Added regression tests proving repeated automatic-offer additions update the existing row (quantity/line total) rather than attempting a duplicate insert in both addItem and addItems.
- Explicitly selected offer behavior remains unchanged. No migration, DDL, schema builder or database object was changed.

This is the first confirmed service-level implementation gap in the unique/index/CHECK review. It is limited to cart offer identity resolution; it does not imply that other migration-owned constraints need ORM builders. The exact source/test head passed CI #1810 (run 46243674066): all 10 mandatory jobs succeeded; k6 and staging release were skipped.


## High-risk service and test consistency crosswalk — 29 November 2026

A bounded source/test review was completed for the highest-risk constraint families. This supplements the migration/Drizzle inventory; it does not claim every caller or integration path has been exhaustively audited.

| Constraint family | Application enforcement reviewed | Existing test evidence / result |
|---|---|---|
| Cart offer-aware partial uniqueness (0039) | CartService now resolves automatic variant-level/product-level offer identity before finding the existing line in both addItem and addItems. A changed offer identity between lookup and pricing fails safely rather than merging into a different seller line | New cart.service.spec.ts regression tests cover repeated automatic-offer single and batch adds; they assert update of existing line and no duplicate insert |
| Merchant offer uniqueness (0026) | CatalogOfferService prechecks duplicate store/variant or store/product offers; DB partial unique indexes remain the race-safe integrity backstop | catalog-offer.spec.ts includes duplicate store offer rejection for a variant |
| Canonical variant combination (0025) | CatalogTaxonomyService locks the variant row while replacing typed attribute values and computes an order-independent combination key; SQL partial unique index remains the final duplicate guard | catalog-taxonomy.spec.ts tests deterministic/order-independent combination keys and changed combinations |
| Inventory quantity integrity (0005/0055) | reserveStock uses SELECT FOR UPDATE and checks available = on_hand - reserved; transferStock locks the source row and checks available quantity; adjustment paths reject reducing on-hand below reserved | stock-lifecycle.spec.ts covers reservation/release lifecycle. The migration deliberately does not add reserved <= on_hand until all concurrent write paths can prove the required locking |
| Normalized email identity (0064) | Identity service uses normalizeEmail, which trims and lowercases before service-level comparisons and persistence | migration-0064-email-identity.postgres.spec.ts verifies the dual-identifier CHECK, case/whitespace normalized unique index, phone-only and email-only accounts, and blank/null rejection |
| Refund idempotency (0058/0061) | PaymentsService locks the payment row, checks the idempotency key before refundable-state validation, validates the full request identity, and uses ON CONFLICT DO NOTHING as a cross-payment race backstop | Source-level service review; no new gap identified in the reviewed path |
| Active return / return idempotency (0059/0060) | ReturnsService checks idempotency before active-return rejection, locks the payment, then rechecks idempotency, active-return state, cumulative quantities and refundable balance in the transaction | p13-returns.postgres.spec.ts covers one active return per sub-order and ESCALATED remaining active; service's transactional recheck aligns with the partial unique index |
| Carrier webhook dedup (0072) | Webhook processing atomically inserts under credential actor context; on 23505 it reloads the exact credential/external-delivery row and requeues if the first event is still pending | m723c-carrier-operations.postgres.spec.ts C-07 tests credential-scoped duplicate webhook rejection and C-08 tests tracking-event dedup; webhook tenant-routing tests cover credential routing |
| Reconciliation version scope (0074) | ReconciliationService takes an advisory transaction lock keyed by org/global scope, period and currency; reads/increments the version in that same scope and links the predecessor forward with a guarded update | migration-0074-reconciliation-integrity.postgres.spec.ts covers valid chain rewrite, dangling/cross-org/non-monotonic/branching pointers and duplicate versions in NULL org scope |

No further confirmed application gap was found in these bounded paths beyond the automatic-offer cart-line lookup mismatch, which is fixed with regression coverage. Ordinary query-index usage and every possible service caller are outside this bounded check. No DB connection or live catalog query was performed.

## Outbox producer transaction-context review — 29 November 2026

A further source review traced the producer-bearing domain services to their controller or worker entrypoints and checked whether each event insert shares the state-change transaction. This is a bounded producer-path review, not a claim that every callsite in the repository has been exhaustively enumerated.

| Producer service | Reviewed event writes | Transaction boundary observed |
|---|---:|---|
| ProductGovernanceService | 6 | Explicit transaction client passed to each outbox write; moderation ledger and product state share the transaction |
| OrdersService | 14 | Explicit transaction client for transaction-scoped transitions; remaining user actions use the service user-actor context |
| PaymentsService | 14 | Explicit transaction client for checkout, proof, confirmation, refund, settlement and expiration transitions |
| ReturnsService | 13 | Explicit transaction client for return lifecycle, refund and escalation transitions |
| SettlementAdjustmentService | 6 | Explicit transaction client for approval, rejection and posting transitions |
| DisputesService | 4 | Explicit transaction client for dispute opening, evidence, response and resolution |
| StoreMembershipService | 6 | Explicit transaction client for member lifecycle changes |
| MerchantService | 2 | Store creation passes tx explicitly; verification submission is inside the reviewed MerchantController tenant interceptor |
| InventoryService | 3 | Reviewed routes are inside InventoryController tenant interceptor; nested stock transactions remain within the interceptor's outer transaction |
| CatalogService | 3 | Reviewed update routes are inside CatalogController tenant interceptor and service user-actor scopes |
| PricingService | 2 | PricingController applies TenantDatabaseContextInterceptor around the complete request handler |
| ReviewsService | 1 | ReviewsController applies TenantDatabaseContextInterceptor around review creation |
| CommissionReversalService | 1 | Explicit transaction client passed to the outbox write |

### Result

- OutboxDispatcher.publish uses an explicit txClient when supplied; otherwise it resolves DatabaseService.db. The latter resolves to the active AsyncLocalStorage transaction handle while TenantDatabaseContextInterceptor or an explicit service actor scope is active.
- TenantDatabaseContextInterceptor awaits the complete handler inside DatabaseService.withActorContext, so a handler's state writes and outbox write share one transaction and roll back together. It is opt-in and source-reviewed; it is not a global interceptor.
- The reviewed producer paths therefore have a transaction boundary: explicit txClient or a verified ambient request/service actor transaction. No confirmed state/outbox atomicity gap was identified in this bounded sample.
- No generic outbox polling or non-carrier delivery adapter was enabled. Non-carrier events remain PENDING; carrier events remain owned by ShippingCarrierWorker.
- No source change was made from this review. Do not convert all ambient writes to explicit txClient mechanically; first verify call graph, transaction nesting and worker context to avoid breaking existing semantics.

CI #1810 / run 46243674066 passed all 10 mandatory jobs on source/test head 3617b1354bdd48de7a0c09d73daaf4cc5e1317d2. k6 and staging release were skipped. No database, migration, staging or deployment action was performed.

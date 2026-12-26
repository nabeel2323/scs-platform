# Outbox event ownership inventory

**Reviewed:** 25 November 2026  
**Repository baseline:** `develop` at `fde20420bbb759d2e562f9ff747c9e824ac58e25`

## Purpose and evidence boundary

This inventory records event families found in the API source producers and the consumer ownership that is actually wired in the current code. A producer calling `OutboxDispatcher.publish()` or inserting into `outbox_events` does not establish that a consumer exists. Likewise, direct WebSocket emits, audit rows, analytics events and notification sends are separate paths, not evidence of outbox consumption.

The scan covers the API module producers inspected for the outbox remediation. Dynamic status/action event names are shown as patterns. Before a publisher is enabled, this inventory must be reconciled against a complete repository-wide producer scan and database event history.

## Current consumer ownership

| Event family / examples | Producer area | Authoritative consumer found | Current disposition |
|---|---|---|---|
| `shipping.carrier.create`, `.cancel`, `.label`, `.track`, `.webhook.retry` | Orders/shipping | `ShippingCarrierWorker` | Dedicated consumer. Unknown events under the carrier prefix must be dead-lettered, never acknowledged as dispatched. |
| `order.*`, `order.fulfillment.*`, `order.master.status_changed` | `OrdersService` | No generic outbox consumer found | Pending. Observed examples include `order.submitted`, `order.pending_confirmation`, `order.accepted`, `order.partially_accepted`, `order.rejected`, `order.cancelled`, `order.fulfillment.assigned`, `order.fulfillment.delivered` and master-status transitions. Some transitions also emit WebSocket updates directly; those socket emits are not durable outbox delivery. |
| `shipment.*` | `OrdersService` | No generic outbox consumer found | Pending. Observed examples include `shipment.cancelled`, `shipment.delivery_exception`, `shipment.delivery_exception_resolved`, `shipment.delivery_retry_requested`, `shipment.rts_requested`, `shipment.rts_approved`, `shipment.rts_completed` and `shipment.return_processed`. Shipment lifecycle records are also persisted separately. |
| `return.*` | `ReturnsService` | No generic outbox consumer found | Pending. `P13MonitorService` observes selected failed return/refund events; it does not deliver them. |
| `commission.reversed` | `returns/CommissionReversalService` | No generic outbox consumer found | Pending. The service publishes `commission.reversed`; financial reconciliation/monitoring is not event delivery. |
| `settlement_adjustment.*` | `returns/SettlementAdjustmentService` | No generic outbox consumer found | Pending. Observed examples include submitted, approved, approval_added, rejected and posted. No publisher/consumer adapter is wired. |
| `payment.*` | `PaymentsService` | No generic outbox consumer found | Pending. Observed examples include `payment.proof_submitted`, `payment.confirmed`, `payment.rejected`, `payment.refund_requested`, `payment.refund_succeeded`, `payment.settlement_calculated`, `payment.cancelled` and `payment.expired`. Payment state/provider workflows are separate from outbox notification delivery. |
| `review.created`, `dispute.*` | `ReviewsService` / `DisputesService` | No generic outbox consumer found | Pending. Observed dispute events include opened, resolved and status-history transitions for evidence/response submission; only opened/resolved currently publish through OutboxDispatcher in the inspected service. |
| `inventory.low_stock`, `inventory.transferred` | `InventoryService` | No generic outbox consumer found | Pending. |
| `merchant.store.created` | `MerchantService` | No generic outbox consumer found | Pending. |
| `merchant.verification.approved.v1`, `.rejected.v1`, `.revision.v1` | `MerchantService` | `MerchantVerificationNotificationWorker` (exact allowlist; disabled by default) | First durable in-app notification slice. Resolves the original submitter only when the user and organization membership are still ACTIVE; validates event version, request/store/org ownership and decision status. No external provider delivery. |
| Other `merchant.verification.*` event types | `MerchantService` | No generic outbox consumer found | Pending; unsupported event names are not claimed by the notification worker. |
| `store_member.*` | `StoreMembershipService` | No generic outbox consumer found | Pending. Observed examples include `store_member.added`, `.removed`, `.role_changed`, `.activated` and `.deactivated`. |
| `catalog.product.published` | `CatalogService` | No generic outbox consumer found | Pending. |

## Producer scan notes

The follow-up source pass explicitly inspected `OrdersService`, `ReturnsService`, `PaymentsService`, `ReviewsService`, `InventoryService`, `MerchantService`, `StoreMembershipService` and `CatalogService` for `OutboxDispatcher.publish()` calls and direct `outbox_events` inserts. It confirmed direct transactional outbox inserts in order submission, shipment delivery/exception/RTS/return-processing paths, and merchant verification decisions. It also confirmed that return and payment event names include dynamic status/action variants, so consumers must validate an allow-list rather than assume every prefix member is supported.

This remains a bounded source pass, not a complete repository-wide proof: commission/settlement/dispute producer paths and any dynamically generated SQL or helper-based inserts still require exact path discovery and review; persisted outbox rows/event history have not been queried. The event family rows above must therefore be treated as a working ownership inventory, not an exhaustive registry.

## Important distinction: notification delivery

`NotificationsService` currently creates notification rows and dispatches channels through its own service path. The inspected module does not register an outbox-event consumer that maps the domain events above into notification templates. It must not be described as the consumer for these outbox families until that explicit routing and idempotent delivery integration exists.

## Required delivery contract before enabling a generic consumer

1. Assign exactly one authoritative consumer/adapter to each supported event type or explicitly declare the event informational/unconsumed.
2. Define a versioned payload contract, tenant/recipient resolution rules and data-minimization policy per event.
3. Claim rows atomically with durable ownership/lease fields; a transaction-scoped `SKIP LOCKED` claim alone is not a lease after commit.
4. Acknowledge `DISPATCHED` only after the downstream adapter confirms success. Use an idempotency key stable across retries.
5. Persist bounded, redacted failure details; apply retry/backoff and a visible dead-letter path. Unknown event types must never be silently acknowledged.
6. Test duplicate workers, concurrent claims, crash after claim, crash after downstream success but before acknowledgement, retry exhaustion, and tenant isolation against PostgreSQL.
7. Keep `shipping.carrier.*` exclusively owned by `ShippingCarrierWorker`; do not let a generic notification adapter claim those events.
8. Do not activate the generic poller in staging/production until the adapter, migration requirements, operational alerts and rollout/rollback plan are reviewed and separately authorized.

## Findings

- The generic `OutboxDispatcher` was only a log-only placeholder, not a delivery adapter. PR #153 disables that false-success poller while retaining transactional event writes.
- The dedicated carrier worker is the only concrete outbox event consumer found in this scan.
- The carrier worker previously logged unknown `shipping.carrier.*` event types and then marked them `DISPATCHED`. The remediation in this slice changes unknown types to terminal/unsupported errors so they enter the existing dead-letter path.
- No generic event delivery is implemented by this inventory. Non-carrier event rows remain `PENDING` until a separately implemented consumer owns them.

## 2026-11-30 follow-up — transaction-bound publisher review

Source-level review was extended across Orders, Returns, Payments, Disputes, Commission Reversal, Settlement Adjustment, Store Membership, Merchant, Catalog, Inventory, Pricing, Reviews, and Shipping.

- State-changing publisher paths reviewed in Orders, Returns, Disputes, Store Membership, Inventory, Pricing, and Reviews execute under TenantDatabaseContextInterceptor or an explicit service-owned transaction. In those request paths, DatabaseService.db resolves to the actor-context transaction handle.
- Payment creation, proof submission, confirmation, refund, and settlement transitions pass the transaction client explicitly; proof upload keeps object-store work outside the DB transaction and commits the payment/event/outbox rows together.
- Merchant store creation and verification submission persist the domain state and outbox row in the same transaction.
- Carrier webhook retry persistence runs inside the credential actor context; carrier worker processing remains owned by ShippingCarrierWorker.
- PR #192 closes the identified catalog publication, inventory adjustment/transfer, merchant verification submission, pricing update/tier, review creation, and webhook retry atomicity gaps. The inventory stock lifecycle unit tests now assert that the transaction client reaches the outbox writer.
- No additional unscoped publisher was identified in this bounded review. This is a source/call-path review, not a claim that every repository file was exhaustively scanned.

**Validation:** PR #192 code head db5719fe3beb0e75c7219cd595e2a03e5876b6cf passed all 10 mandatory CI jobs in run #1915. k6 and staging release were skipped by workflow policy. No staging or production database was queried or modified.

**Operating invariant:** OutboxDispatcher remains write-only and events remain PENDING until a real, explicitly owned delivery adapter is approved and registered. Do not re-enable generic polling as part of this remediation.

## 26 December 2026 — first tenant-scoped notification consumer

The verified-merchant-notification-outbox branch adds a deliberately narrow first vertical slice:

- MerchantVerificationNotificationWorker claims only the exact event types merchant.verification.approved.v1, merchant.verification.rejected.v1, and merchant.verification.revision.v1. It never claims shipping.carrier.* or any other outbox family.
- The worker requires both MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ENABLED=true and MERCHANT_VERIFICATION_NOTIFICATION_WORKER_ROLLOUT=IN_APP_V1; no environment value is changed and no worker is activated by this source change.
- Merchant verification decision events now carry schemaVersion: 1 plus explicit organization_id and store_id columns. The worker cross-checks those values against the authoritative verification request and its terminal decision before resolving a recipient.
- Recipient resolution is restricted to the original submitter, and only while that user and their organization membership remain ACTIVE. Unknown versions, mismatched tenant/request data and decision mismatches are dead-lettered through the non-retryable path.
- Only durable IN_APP rows are created. A nullable source_event_id plus unique (user_id, source_event_id, channel) index provides retry idempotency. Realtime is emitted only after the database transaction commits; REST history remains authoritative.
- No SMS, PUSH, WhatsApp, email, carrier, payment, refund, or other external provider call is made. No RLS policy, production configuration, or staging setting is changed.

This is not completion of generic business-event delivery. Order, payment, return, dispute, inventory, catalog, store-membership and all other event families remain outside this worker until their recipient, tenant, payload and ownership contracts are separately implemented and tested. PostgreSQL integration coverage now exercises 100-way SKIP LOCKED claiming, exact event-family isolation, stale-lease recovery/dead-lettering and the notification idempotency index. These tests must pass in exact-head CI; controlled staging acceptance and a separately authorized rollout remain required before enabling the worker.

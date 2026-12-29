# G-002 current source review — direct PostgreSQL entrypoints and tenant-operation crosswalk

**Review date:** 2026-12-19  
**Repository:** `nabeel2323/scs-platform`  
**Reviewed baseline (current post-merge continuation):** `develop` at `06473def00272b96c22f044889f1f08a48295d0c`  
**Scope:** source and migration review only. This document does not authorize database access, migrations, seeds, role/ACL changes, RLS, worker activation, or deployment.

## 1. Direct PostgreSQL entrypoint refresh

The prior full API source-pattern scan inspected 305 non-scratch, non-test JavaScript/TypeScript files at commit `d2c447ea23c5a9d515190b7a5b23b4ad8d7a4f5d`. It searched for direct `pg` imports/requires, `new Pool` / `new Client`, psql subprocesses, and child-process execution. This was a bounded API scan, not an AST proof and not a scan of every workspace.

The current API tree contains 13 non-test source files added after that baseline. All 13 were inspected for direct connection and subprocess patterns:

- `cli-target-guard.ts` and `runtime-database-target.ts` contain type-only `PoolClient` imports; neither constructs a connection.
- `scripts/bootstrap-staging.ts` uses `spawnSync` only to orchestrate already-guarded target verification, RBAC seed, and bootstrap CLIs. Its comment and implementation confirm that it does not open a database connection.
- The remaining added DTO, upload-security, and cleanup-worker files contain no direct PostgreSQL constructor or psql subprocess.

No new direct PostgreSQL constructor family was found in this delta. The previously recorded direct-entrypoint inventory remains the starting inventory; changed connection-bearing files were re-read against the current branch. The inventory is not a claim that dynamic factories, package internals, generated code, or every non-API workspace have been proven absent.

### Current CLI guard state

The older G-002 notes describing the migration, RBAC seed, catalog seed, read-only audit, and ledger verifier as having no target guard are stale relative to the current `develop` source. Current source now has purpose-specific checks:

| Entrypoint | Current source guard | Important remaining boundary |
|---|---|---|
| `migrate-pg.ts` | Explicit environment, exact database path, expected connected database and session/effective role; staging CA-verified TLS; elevated-role approval when the staging migration principal has elevated flags or prerequisites need provisioning. | Actual staging credential identity, grants, prerequisites, and migration-owner contract have not been verified against a live database. |
| `seed-pg.ts` | Purpose-specific target/role/approval; staging TLS; connected identity; RBAC table privilege allowlist. | The release workflow has an explicit shared-credential compatibility mode. Its real credential and effective grants remain unverified here. |
| `seed-catalog.ts` | Explicit `production` or `demo` profile; demo denied on staging; purpose-specific target/role/approval; staging TLS; catalog table privilege allowlist. | Actual staging role and grants remain unverified. |
| `audit-db-access.ts` | Exact staging read-only target/role/approval, verified CA TLS, connected identity, read-only transaction, audit actor. | No protected live audit was run as part of this source review. |
| `verify-migration-ledger.mjs` | Exact staging read-only target/role/approval and verified TLS; connected database and session/effective role checks. | The release workflow's shared-credential compatibility branch must be treated separately from a least-privilege read-only role. |
| `bootstrap-staging.ts` | Orchestrates separate bootstrap and RBAC-seed credentials and calls guarded CLIs. | No bootstrap sequence was executed. |

The release workflow currently sets `SCS_STAGING_SHARED_DATABASE_MODE=true` and pins the compatibility target to database/role `postgres`, with explicit approval strings for shared staging access and elevated migration/RBAC seeding. The credential itself is supplied as a GitHub secret and was not displayed. This source configuration is not evidence that the connected identity or live grants match the declared contract.

Two seed-file headers were stale: they described staging CA verification as optional, and the catalog seed header claimed an implicit production profile. The source now requires a CA for staging and requires an explicit catalog profile. Their comments have been corrected in this branch to reflect the enforced contract.

## 2. Operation-to-table ownership crosswalk refresh

The existing migration crosswalk records the core ownership graph and known cross-column relationships. The source review confirms these invariants remain important:

| Operation family | Authoritative ownership path / predicate | Non-negotiable boundary |
|---|---|---|
| Identity and membership | `organization_members.org_id/user_id`; active membership connects user to organization. Stores resolve through `stores.org_id`. | User and role IDs are attribution or membership edges, not substitutes for an active organization membership check. |
| Merchant and catalog | Store → organization; product → store; category must be platform-owned or same-store and active; offer → store/product/variant, with price list and warehouse in the same store. | A client-supplied store/org ID is a requested scope, not proof of ownership. |
| Inventory | Inventory item → variant and warehouse; variant and warehouse must resolve to the same permitted store. Stock movements inherit the inventory item's warehouse/store. | Independently valid foreign keys do not prove same-store consistency. |
| Cart and orders | Cart → buyer; cart item store/variant consistency; master order → buyer; suborder → master order/store/buyer; order item variant must match order/store snapshot. | Buyer and fulfilling-store participant scopes both matter. |
| Shipping and carrier | Shipment → order/store with same-store equality; driver profile organization must match assigned store organization; zone/method and carrier credential/configuration relationships must agree on store/org. | Validate persisted parent lineage before privileged bypasses or provider effects; webhook payload fields are not ownership evidence. |
| Payments and returns | Payment → order; refund payment.order must equal refund.order; return payment/suborder/buyer must agree; settlement store must match suborder and payment lineage. | Independent FKs do not establish cross-record financial consistency. Preserve locks, transaction scope, and immutable actor/audit lineage. |
| Platform operations | Worker leases, ops controls, alerts, feature flags and pilot allowlists are platform/system-owned or mixed-scope objects. | Null tenant metadata is not a global user scope. Use explicit worker/system/audit actor context. |

### Newly introduced migrations 0078–0082

The current migration tree has advanced beyond the earlier FK crosswalk's 0077 endpoint. The following additions need to be represented in the continuing operation matrix:

| Migration / table | Ownership shape | Source-level predicate or control observed |
|---|---|---|
| 0078 `categories` partial unique index | Platform categories where `store_id IS NULL`. | Global slug uniqueness is a database uniqueness invariant; it does not grant tenant access. |
| 0079 `business_document_upload_intents` | `org_id` required; optional `store_id`; `uploaded_by` actor; optional `document_id`. | `MerchantService.assertDocumentUploadScope` verifies active organization membership and, when present, store.org_id equality plus active store membership. Upload/finalization compares intent org/store/uploader/file metadata. |
| 0080 `merchant_onboarding_checkpoints` | Actor-owned checkpoint with optional organization, flow type, expiry, and JSON resource/operation hints. | Read/update/delete predicates are actor_id + flow_type. A supplied org_id is checked against active actor membership. JSON resource IDs are metadata only and must be revalidated by the eventual business operation; they are not authorization evidence. |
| 0081–0082 `catalog_product_idempotency` | Actor + store scope + key; store_id becomes nullable for platform-global Admin product creation; generated `store_scope_id` normalizes NULL for uniqueness. | Merchant route requires storeId and verifies store-in-active-org plus active store membership before calling CatalogService. Admin route is separately permission-gated and delegates with the authenticated actor ID. Replays filter by actor, store scope, and key and verify request fingerprint. |

The merchant-document cleanup worker is registered but remains disabled unless `MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED=true` and a valid retention period is configured. Its global claim is a deliberate worker/system operation using a worker actor, bounded `FOR UPDATE SKIP LOCKED` claims, lease ownership, and object-key prefix checks. It must not be treated as an ordinary tenant request or enabled as part of this audit.

### Cross-column relationships still requiring explicit proof

The schema contains independent FKs that do not enforce all business equalities. Continue to verify these at every write/read/recovery boundary, not merely at the first controller:

- verification and business documents: store belongs to supplied organization;
- cart items: variant belongs to selected store;
- inventory: variant and warehouse resolve to the same store;
- merchant offers: product, variant, price list, warehouse and store all agree;
- shipments: shipment store equals persisted order store; driver organization equals store organization;
- carrier configurations: credential and optional store belong to configuration organization;
- returns/refunds: return, suborder, buyer, payment and refund order lineage agree;
- settlements/adjustments/reversals: store, suborder, payment, return and settlement lineage agree;
- reconciliation `org_id` metadata: derive from canonical parent records; these nullable columns are not FK-enforced tenant ownership.

Existing source reviews cover important examples, including catalog category/offer predicates, shipment/order/store checks, driver eligibility, payment/refund consistency, and carrier reconciliation ownership. The 53-service actor-context inventory is structural and targeted; it is not a proof of every method branch, query predicate, nested service caller, detached callback, or raw SQL statement.

## 3. Required continuation before any RLS or role change

1. Finish a method-level operation → table → authoritative tenant key → predicate → actor context → caller inventory for every sensitive service/controller/worker/raw-SQL path. Include read, list, count, update, delete, retry, recovery, export, and idempotent replay paths.
2. Reconcile migration 0078–0082 objects and their Drizzle declarations into the FK/ownership crosswalk. Confirm all newer constraints and generated columns are represented accurately.
3. Trace non-HTTP callers, scheduled work, listeners, cleanup/recovery jobs, and any exported service invoked outside its reviewed controller interceptor. Preserve explicit user, worker, system, bootstrap, and audit contexts.
4. Treat public/global reads separately from tenant writes. Do not infer that a nullable org/store column means global visibility.
5. Only after source coverage is complete, design tests for confirmed gaps. A future RLS/role design requires independently verified deployed API and migration identities, actual ownership/grants/default ACLs, and two-tenant positive/negative tests under pooled concurrency.

## 4. Explicit non-actions and status

- No database connection or query was made.
- No migration, seed, reset, role/grant/default-ACL change, RLS policy, or schema change was executed.
- No staging or production deployment, provider operation, or worker activation occurred.
- No business data was read or changed.
- The RLS review remains deferred.

**Status:** direct PostgreSQL source inventory refreshed for the historical API scan plus all 13 newly added API source files; no new direct constructor family found in that delta. Purpose-specific CLI guards are present in current source, while live role/credential/grant verification remains outstanding. The operation-to-table matrix is materially advanced but still incomplete at method/query/caller level. Do not label G-002 closed or authorize RLS/role transition on this evidence alone.


## 5. Post-merge method and caller trace — financial returns and carrier recovery

**Continuation baseline:** `06473def00272b96c22f044889f1f08a48295d0c` (2026-12-19). This pass inspected current service methods and their HTTP/worker entrypoints in the financial returns and carrier recovery paths. It is a targeted source trace, not a complete G-002 closure review.

### Returns and refund lineage

- `ReturnsService.createReturnRequest` loads the sub-order by ID and requires `order.buyerId === caller.sub` before return eligibility checks. Payment, shipment, order items, and financial breakdown are then loaded using the same persisted sub-order ID. Requested order-item IDs are resolved only from that order's item set. The transaction rechecks payment and active-return state under locks, and the idempotency path compares the original request terms and line set.
- Buyer return listing is keyed by buyer ID. Merchant store listing first checks store-in-active-org and active store membership, then derives sub-order IDs from the selected store and filters return requests by those IDs. Detail authorization checks buyer ownership or resolves the return's sub-order store and verifies organization/store membership.
- State changes use compare-and-set predicates on return ID plus expected status; event history and outbox intent are written in the same transaction for the inspected transitions. System-only refund/expiry/escalation transitions are gated to privileged caller roles at the service authorization layer.
- Refund recovery locks the payment row and idempotency-key refund row. A reused key is accepted only when payment, order, amount, reason, buyer, currency, and return linkage match the return's persisted terms. Refund linkage, return-state transition, event history, and outbox publication share the transaction.
- Commission reversal independently re-derives the organization from return → sub-order → store, verifies payment.order_id equals the return sub-order, verifies each returned order item belongs to that same sub-order, and selects settlement only when sub-order, payment, and merchant store all match. Its cumulative reversal query is derived through the return-request join.
- Settlement adjustment creation derives organization from sub-order → store and treats supplied orgId only as an assertion. If a return ID is supplied, it verifies return.subOrderId equals the adjustment sub-order. Posting locks the primary settlement and checks settlement store against the order store and settlement payment against the same sub-order before writing the adjustment ledger row.

### Financial HTTP boundary and intentionally global access

- The returns controller applies permission guards to merchant/admin routes and forwards authenticated caller context to buyer/merchant return operations. Finance administration endpoints call `financialOrgScope(user)` before invoking settlement-adjustment, commission-reversal, and reconciliation list/detail/write methods.
- `financialOrgScope` is fail-closed for non-platform roles: a missing activeOrg is denied and counted. Platform bypass roles may receive null scope for cross-organization administration. Therefore, optional orgId filters in `listAdjustments`, `listReconciliationRuns`, `listReversals`, and corresponding detail/resolve methods are intentionally usable unscoped only behind the privileged platform path at the inspected HTTP boundary.
- The service methods themselves retain optional-org semantics for trusted internal callers. That is a deliberate trust boundary, not proof that every future caller is safe. Any new controller, exported service caller, scheduled task, or test harness must be reviewed for explicit actor and organization context; do not rely on the optional parameter to enforce tenancy.
- Reconciliation discrepancy reads validate each discrepancy's denormalized orgId against its parent run. Resolution rechecks parent-run ownership and applies the org predicate to the update when an org scope is supplied. The nullable orgId on reconciliation records remains metadata/scope and must not be treated as independent ownership proof.

### Carrier reconciliation and outbox workers

- The scheduled carrier reconciler claims a bounded batch globally with `FOR UPDATE SKIP LOCKED`. Its candidate subquery requires shipment.order_id and shipment.store_id to agree. Before any provider interaction, `resolveShipmentTenantContext` resolves the shipment's canonical store organization and rejects missing org or mismatched order/store lineage.
- Subsequent shipment state updates and retry/defer operations run under an explicit worker actor context with the resolved active organization; shipment updates include shipment ID and store ID. Retry outbox rows carry the resolved organization and store.
- The shipping carrier outbox worker uses a worker identity. Before processing create/cancel/label/tracking/retry events it validates the persisted shipment/store relationship and compares event organization/store metadata with the canonical store organization. It then runs tenant-bound worker context for the side effect and state changes.
- The carrier admin recovery endpoint requires the dedicated recovery permission, validates shipment → order → store equality and store organization against the caller's activeOrg (plus current active membership for non-platform callers), and then invokes reconciliation. The global worker claim is therefore a system operation; it is not an HTTP tenant query and does not authorize arbitrary user-triggered cross-tenant provider calls.

### Residual review items from this pass

1. The financial services intentionally expose optional-org methods for trusted internal use. Complete the call-site inventory across the entire repository (including dynamically imported modules, tests, scripts, and future non-HTTP consumers) before treating the HTTP wrapper as a universal guarantee.
2. Several internal read helpers (for example return detail/list-all and commission reversal aggregate helpers) are intentionally unscoped and depend on callers to authorize first. Record every caller and its actor context; avoid treating a service method's visibility or private/public modifier alone as authorization.
3. This pass did not inspect every branch of the financial reconciliation SQL checks, every carrier worker event branch, every webhook callback, or all scheduled/outbox registrations. Continue the method/query/caller matrix for those paths and all remaining sensitive services.
4. No live database identity, grants, role ownership, RLS behavior, or deployed worker configuration was inspected. The scheduled/worker behavior described here is source-level only.



## 6. Payment proof, refund and shipping configuration follow-up

**Continuation baseline:** `a822b9f36a9b5651214b22b37cbb3e47e2dd8840` (2026-12-19). This is a focused trace of payment proof/refund and shipping configuration/worker methods, not an exhaustive review of all payment transitions or provider callbacks.

### Payment proof and refund paths

- Payment proof submission loads the payment and its order under the caller actor context, then checks the order buyer against the authenticated subject (with the explicit tenant-privileged exception). The payment row transition uses payment ID plus expected prior status, and writes the proof event and outbox intent in the same transaction.
- Managed payment-proof replacement creates/commits durable upload intents in the payment transaction. Old managed objects are scheduled for cleanup transactionally. The cleanup worker claims bounded stale intents using `FOR UPDATE SKIP LOCKED`, lease ownership and retry state; before deleting an object it checks whether **any** payment record still references its storage key. This is a global system-worker lookup by design, not a tenant-facing read. Worker actor context is explicit for claim, reference check, and state changes.
- Refund creation derives the order from the payment and allows the buyer only for their own order, with a constrained merchant-rejection path that calls the order tenant-access assertion; platform-privileged callers are separately allowed. It locks the payment, checks idempotency under the lock, compares payment/order/currency/amount/reason/requester on replay, and computes prior refunds for that payment ID before inserting a refund tied to the same payment and order.
- These checks establish the inspected entry and write boundaries, but do not by themselves prove all refund approval, gateway callback, dispute, reconciliation, and recovery callers. Continue tracing each exported method and every caller; confirm that a payment/refund ID is never treated as tenant authorization on its own.

### Shipping methods, zones and carrier configuration

- Shipping method and delivery-zone list/detail/create/update operations run under caller context and validate the selected store's organization and membership before returning or mutating store-scoped records. Mutations that update by resource ID first load and authorize the existing resource; zone-method association changes authorize both the zone and method before inserting/deleting the join row.
- Carrier configuration list/create/update paths assert organization access. Creation validates that the credential is in the same organization, has the same provider key and is active; a supplied store must belong to the same organization. Updates predicate on both configuration ID and the previously authorized organization ID.
- Effective carrier configuration resolution is an internal operation: it validates store ID + organization ID, then chooses an active store override or org-wide default and verifies the linked credential's organization/provider/active state. This intentionally runs with internal org context, not a user session; inventory all callers before treating it as safe for any new use.
- Carrier worker outbox claims are global bounded system operations. Event handlers validate event store/org metadata against shipment store and canonical store organization, and independently verify shipment.order_id resolves to an order with the same store before provider side effects. Webhook retry requires an authenticated credential binding; it checks credential active state/provider match and constrains shipment resolution to the credential organization. Legacy unbound webhook rows are quarantined for manual review.
- Worker state updates are performed with worker context and lease/ownership predicates in the outbox lifecycle. Some handler updates use shipment/event IDs after the tenant context has been resolved; the proof of scope therefore depends on preserving the preceding canonical lineage validation and worker-context wrapper in every handler branch.

### Remaining checks exposed by this pass

1. Finish the full payment service method inventory: payment detail/list and status transitions, refund approval/rejection, gateway callbacks, disputes, webhook consumers, financial breakdown, and every non-HTTP invocation. Inspect query predicates and caller context at each operation, not only the initial payment/order check.
2. Enumerate all callers of `resolveForStore`, internal carrier config methods, payment cleanup entrypoints, and worker retry/recovery functions. Confirm registrations, enablement flags, and actor-context construction from source; do not activate workers.
3. Review every carrier worker event branch and webhook ingress/authentication path, including retry/dead-letter handling and label storage cleanup, for canonical org/store/credential linkage and update predicates.
4. Review shipping estimates and public/global reads separately from tenant-owned writes; ensure the store context is validated before configuration or provider selection.
5. Reconcile all remaining source-level findings against Drizzle schema and migrations, and complete the all-workspace caller inventory. No deployed identity/grant or live RLS behavior was tested.



## 7. Payment lifecycle, carrier webhook retry, and tracking follow-up

**Continuation baseline:** `17a4c6d1d2ae5a5aaf988b6d570418fad036c47f` (2026-12-19). Files inspected include `payments.service.ts`, `payments.controller.ts`, `payment-proof-cleanup.worker.ts`, `carrier-webhook.controller.ts`, `shipping-carrier.worker.ts`, `carrier-tracking-poller.ts`, and `shipping.module.ts`. This is a targeted source trace, not a complete all-workspace caller inventory.

### Payment lifecycle method/query trace

- Buyer payment detail is authorized by loading payment → order, then calling `assertOrderAccessible` before returning payment events and refunds. Buyer proof submission enters `runWithUserActor`, loads payment/order, and checks order.buyerId against caller.sub (with the explicit tenant-privileged exception). Proof upload intent writes use the same user actor context and lease-owner/status predicates.
- Merchant COD confirmation and manual proof verification load payment → order and require `assertStoreInOrg` for non-platform callers. The status update is compare-and-set on payment ID + expected status; payment event, financial breakdown/order transition, and outbox publication are transactional. Admin controller routes carry explicit permission guards and tenant DB context interceptor.
- Refund request checks payment → order. Buyers must own the order; the constrained merchant-rejection exception additionally calls `assertOrderAccessible`. It locks the payment, checks idempotency key against payment/order/currency/amount/reason/requester, sums reserved/succeeded refund states for that payment, and inserts the refund against the locked payment's order. The payment event and outbox record share the transaction.
- Refund approval is platform-privileged only. It loads refund → payment, locks payment then refund, verifies refund.orderId and currency against payment, compare-and-sets REQUESTED → SUCCEEDED, recomputes cumulative refunds for the same payment, and updates payment/order plus event/outbox in the transaction. The failure/retry transaction helpers similarly require platform privilege and verify refund.paymentRecordId/orderId/currency against the supplied payment before status changes.
- Payment cancellation and expiry use payment ID + expected status predicates; expiry excludes COD and only cancels an order still in PAYMENT_PENDING. These methods are internal service methods and their full caller/actor-context inventory remains outstanding; the method signatures do not themselves accept a CallerContext.
- Merchant payment/settlement list methods fail closed without activeOrg and join through orders → stores, filtering stores.orgId to the active organization; a supplied storeId is checked against active org. Platform-privileged callers intentionally delegate to unscoped admin list methods.
- Admin list/queue helpers (`listPayments`, `listSettlements`, `getRequestedRefunds`, `getVerificationQueue`, `getStalePayments`) are intentionally unscoped service queries. The inspected controller exposes them behind dedicated admin permissions and tenant DB context interceptor. They remain trusted internal APIs: inventory every caller and preserve the privileged boundary; do not infer tenant safety from the interceptor alone.
- ID-only helper reads (`getPaymentOrThrow`, `getPaymentEvents`, `getRefund`, `getSettlement`, `listRefunds`) do not apply tenant predicates themselves. The inspected payment-detail controller authorizes the parent order before returning related rows, but every other caller must be inventoried and checked for equivalent authorization.

### Payment recovery and unresolved paths

- `PaymentProofCleanupWorker` is registered but returns without starting unless `PAYMENT_PROOF_CLEANUP_WORKER_ENABLED=true`; it invokes the bounded stale-upload cleanup method only when explicitly enabled. No worker was enabled or run in this review.
- The service includes `expirePayment`, `cancelPayment`, refund fail/retry transaction helpers, and other internal lifecycle operations. This pass did not establish every direct, indirect, scheduled, webhook, outbox, or return/dispute caller. In particular, gateway callbacks, dispute lifecycle, provider capture/void/refund integration, and any webhook consumers still need a complete repository-wide call-site trace.
- Refund failure/retry helpers accept a caller-owned transaction and require platform privilege, but the upstream transaction lock acquisition and all call sites must be checked together. Their guards are not a substitute for validating the parent payment/order lineage at each caller.
- No direct payment gateway webhook/controller was established from this focused file set. Do not conclude that no callback exists until the full repository and dynamic registration/caller inventory is complete.

### Carrier webhook ingress and async retry

- Both carrier webhook routes are unauthenticated JWT-wise and rate-limited; they require a signature header, validate body size, verify HMAC/timestamp using an active credential, and bind processing to that credential's organization. The token route selects a credential by provider + webhook token. The legacy provider-only route rejects ambiguity when more than one active credential exists.
- Webhook payload tenant identifiers are not used as authorization evidence. The external delivery reference is resolved within the credential organization, with shipment/order/store canonical checks delegated to the routing service and worker validation. Event deduplication is unique on credential + external delivery ID; duplicate pending events are re-enqueued rather than silently discarded.
- Webhook event inserts, lookup, updates, and retry-outbox creation use an explicit credential-bound worker actor context. Pending retry outbox rows carry credential organization metadata. The retry worker requires a credential binding, checks credential active state and provider match, resolves or reloads the shipment, and revalidates event org/store metadata plus shipment.order.store equality before marking the event processed.
- The carrier outbox worker globally claims only the `shipping.carrier.%` namespace with bounded `FOR UPDATE SKIP LOCKED`, recovers stale leases within that namespace, and fences completion/failure updates by event ID + PROCESSING status + worker lease owner. Event handlers validate canonical shipment/store/order organization before provider side effects. Retry failures use bounded retry policy and eventually DEAD_LETTER.
- Tracking poller claims only eligible shipment rows whose order.store equals shipment.store; before provider calls it resolves the canonical store organization and rechecks order/store lineage. Shipment updates predicate shipment ID + store ID and run in worker context with the resolved organization. Delivery bridge calls also run in that worker context. This pass did not enumerate every tracking event persistence branch or every exported caller.
- Carrier reconciliation and tracking pollers are registered as module providers with lifecycle timers in source. The source review does not establish deployed runtime enablement or current worker process configuration.

### Residual items from this pass

1. Complete repository-wide caller inventory for payment ID-only reads, unscoped admin queue/list helpers, `expirePayment`, `cancelPayment`, refund failure/retry helpers, settlement operations, and all payment provider/callback/dispute paths. Include tests, scripts, listeners, outbox consumers, dynamic imports, and detached tasks.
2. Trace payment event and refund access at each controller/service caller; confirm no caller returns related financial rows before authorizing the canonical parent order/payment.
3. Inspect all remaining carrier event branches (create, cancel, label, track), retry/dead-letter transitions, label object-storage writes/deletes, and scheduled registrations against canonical credential/org/store/order ownership.
4. Verify webhook route behavior end-to-end in tests for valid signature, token/credential mismatch, ambiguous legacy credential, duplicate pending event, missing/inactive credential, mismatched org/store/order, and retry/dead-letter exhaustion. No live provider or webhook call was made.
5. Confirm payment callback/provider integration by full-repository search and DI/module registration; absence from the inspected controller/service files is not proof of absence.

**Status update:** this pass materially extends payment and carrier source coverage. It identifies trusted unscoped payment query helpers and ID-only helper reads whose safety depends on caller authorization; these are explicit caller-inventory obligations, not by themselves proof of an exploitable route. G-002 remains open. No runtime code, schema, database, RLS, role/grant, deployment, provider, or worker activation change was made.


## 8. Cross-module payment service callers and provider registration

**Continuation baseline:** `48f5baef9f204a83a28140d09667bedc23c5da2e` (post-PR #300 develop). This pass followed the exported `PaymentsService` into the Orders, Returns and Reviews/Disputes modules, and inspected module/provider registration. It is a source-level caller trace; it does not establish live provider configuration or exhaust all workspaces and dynamic callers.

### OrdersService callers

- Merchant order rejection authorizes the order with `assertOrderAccessible` inside an explicit user actor context, commits the rejection transaction, then performs refund-request creation in a separate user actor context. The payment is resolved from the order, refundable status and positive confirmed amount are checked, and the stable `reject-refund:<orderId>` key is passed to `requestRefund`. The refund is best-effort and non-fatal after the authoritative order rejection. This is not an atomic order-rejection/refund transaction; the separate phase and recovery semantics must remain explicit.
- Order cancellation first loads and authorizes the order using `assertOrderAccessible` under the caller actor context. Inside the same order transaction, it resolves the payment by order and calls `cancelPayment(payment.id, userId, tx)` only for non-terminal payment statuses. The payment service's cancellation method itself accepts no CallerContext and performs an ID-only initial read; its safety therefore depends on the authenticated order authorization and actor context established by the enclosing OrdersService path. Preserve that caller contract for every future use.
- The cancellation and rejection call sites are the observed direct OrdersService payment callers. No provider API is invoked by these methods; payment outbox events are written transactionally.

### ReturnsService callers

- Return creation checks that the caller owns the persisted sub-order before loading payment, shipment, order items and financial breakdown. Return refund creation then locks payment → idempotency-key refund, checks payment/order/currency/amount/reason/requester/return linkage, and calls `requestRefund` in the same transaction as return linkage, return state/history and outbox writes.
- Failed-return recovery locks payment → refund → return, verifies the complete payment/order/buyer/currency/amount/return lineage and current return state, then calls `retryFailedRefundInTransaction`. The helper requires platform-privileged caller context and compare-and-sets FAILED → REQUESTED against refund ID + payment ID.
- Refund-failure transition follows the same lock order and lineage checks, then calls `failRefundInTransaction`; that helper requires platform privilege and compare-and-sets only retryable refund states to FAILED. The caller-owned transaction also updates return status/history/outbox atomically.
- Successful return finalization re-locks payment → refund → return, verifies their full lineage, refund success and payment status, then updates the return and settlement/commission ledgers. This is a return-driven internal financial path, not a direct provider refund callback.
- The `ReturnExpirationWorker` is registered in ReturnsModule and uses an explicit worker lease/actor context for its work. The inspected worker escalates return requests; no call from it to `PaymentsService.expirePayment` was found in the reviewed worker path.

### DisputesService caller

- ReviewsModule provides `DisputesService`; PaymentsModule is global and exports `PaymentsService`. Dispute resolution first requires platform-privileged caller context and locks the dispute row. When a refund is requested by the service caller, it resolves payment by the dispute's persisted order, checks an existing dispute-refund idempotency row against payment/order/amount/reason/requester/currency/dispute lineage, then calls `requestRefund` within the same transaction and links the refund to the dispute. The dispute transition, event and outbox writes share that transaction.
- The inspected HTTP resolve endpoint currently accepts only a resolution string and does not expose the service's optional refund input. Thus this refund-capable service path is not reachable through that controller signature as inspected; any other direct caller must be identified before relying on this as a route-level boundary.
- Dispute participant checks protect ordinary reads/evidence/responses; resolution is platform-privileged. The service call passes an explicit admin subject/role to the payment method, while the transaction is owned by the dispute service.

### Payment provider and expiration findings

- `PaymentProvider` is an interface with create/status/cancel/refund and webhook parse/verification methods. The inspected PaymentsModule registers only `ManualVerificationProvider` through `PaymentProviderRegistry`; no concrete digital gateway provider or payment webhook controller was found in the inspected API module tree. This narrows the earlier callback question for this baseline, but does not prove that no provider adapter or callback exists elsewhere in the repository or deployment.
- `PaymentsService.expirePayment(paymentId)` is an ID-only internal method. It excludes COD, accepts only AWAITING_PAYMENT/AWAITING_VERIFICATION, compare-and-sets the payment status, and cancels the order only if it remains PAYMENT_PENDING. No caller was found in the inspected payment controller/module and worker paths. Complete repository-wide call-site and deployment-scheduler inventory remains required before treating it as dead code or safe to invoke.
- `cancelPayment` and `expirePayment` do not accept CallerContext. Their methods must not be exposed as general-purpose tenant APIs; preserve their existing authorized caller/worker boundaries and add explicit actor-context/caller checks if a new entrypoint is introduced.

### Residual caller obligations

1. Complete the full-repository, all-workspace search for every `PaymentsService` injection and every call to `expirePayment`, `cancelPayment`, refund helpers and ID-only query helpers, including scripts, tests, generated/dynamic modules and scheduled runtime configuration.
2. Verify the actual Nest module graph and deployment package entrypoints; source registration alone does not establish which worker instances are deployed or which feature flags are set.
3. Confirm that all service callers establish the intended DatabaseService actor context for the full transaction and do not pass a transaction across incompatible actor contexts.
4. Keep gateway integration marked unresolved outside the inspected API module tree; do not infer a missing provider from the absence of a controller in one focused file set.

**Status update:** this pass identified three internal `PaymentsService` consumer services (OrdersService, ReturnsService and DisputesService) plus the PaymentsController. It traced the principal refund/cancellation call boundaries and found only the manual provider registered in PaymentsModule. G-002 remains open; no runtime code, schema, database, RLS, role/grant, deployment, provider or worker activation change was made.


## 9. Shipment operation, carrier administration, and provider boundaries

**Continuation baseline:** `87e6b41eaf4226bda3507ad22c44144b7ccc78de` (post-PR #301 develop). This pass inspected `ShipmentOperationsController`, `CarrierAdminController`, `ShippingModule`, `ShippingService`, and the Aramex provider entrypoints. It is a focused API source trace, not a runtime/deployment verification.

### Shipment operations

- Carrier shipment creation is JWT-guarded, permission-gated (`fulfillment:shipments:write`), and runs under `TenantDatabaseContextInterceptor`. It loads the shipment, calls `assertShipmentAccessible`, and writes the shipment PENDING state plus `shipping.carrier.create` outbox row in one transaction. The outbox row carries the resolved organization and store; the provider call is deferred to the worker.
- Label requests are JWT/permission guarded and tenant-authorize the shipment before checking provider capability. The transaction locks the shipment by ID + store ID, verifies the carrier shipment and provider have not changed, then reuses an existing non-void label or pending/processing label event, otherwise writes a credential/provider-keyed carrier-label outbox event with organization/store metadata.
- Tracking reads first load and authorize the shipment in caller DB context; local shipment events are also read in caller context. The provider tracking request occurs outside that database context and is based on the authorized shipment's provider/tracking/store fields.
- Cancellation loads and authorizes the shipment in caller DB context, performs any supported carrier cancellation outside the database actor scope, then persists local cancellation and a shipment event in a user-scoped context. The final update predicate is shipment ID + store ID but the inspected method does not use a status compare-and-set or row lock around the external call. Concurrent cancellation and provider/local outcome reconciliation therefore remain a specific race/partial-failure test obligation; do not assume the remote and local cancellation are atomic.
- Label reads load the shipment and labels only after tenant authorization in caller context. The full object-storage lifecycle still needs separate verification against the label row's canonical shipment/store and deletion/void transitions.

### Carrier administration and reconciliation

- Credential and configuration routes are JWT + permission guarded and delegate org-scoped authorization to `CarrierCredentialsService` and `CarrierConfigurationsService`; the controller passes caller subject, role and active organization. The controller comments describe masked credential responses, but this pass did not independently re-audit encryption, masking, credential rotation, or every service query.
- Admin shipment recovery requires `admin:shipping:recovery`. It enters explicit user actor context, verifies the shipment's store organization and independently referenced order's store agree before any privileged-role bypass, checks active organization membership for non-privileged callers, and only permits enumerated recoverable create/cancel states. It marks ADMIN_TRIGGERED with shipment ID + store ID, re-reads, then invokes reconciliation outside the user transaction. A separate audit actor context records the result and prior statuses.
- `ShippingModule` registers the shipping controller, shipment operations controller, carrier admin and webhook controllers, Aramex/manual providers, carrier outbox worker, reconciliation service and tracking poller. Registration proves source wiring only; deployed process topology and runtime environment flags remain unverified.
- `CarrierTrackingPoller` starts a timer after module initialization and claims eligible shipment rows with SQL requiring the persisted order's store to equal the shipment store. Before provider work it resolves canonical tenant context; the timer is source-registered, not evidence that any particular production or staging instance currently runs it.
- `CarrierReconciliationService` uses bounded atomic shipment claims and a lease marker, then resolves canonical shipment/order/store tenant context before provider work. Admin-triggered reconciliation uses the same resolver. Full cancel/create state branches and every storage cleanup path remain outside this pass.

### Provider boundary

- `ShippingService.onModuleInit` registers manual delivery and, when injected, Aramex. `ShippingModule` provides both. Aramex advertises create, label, tracking and pickup operations, but explicitly does not support shipment cancellation.
- Aramex create receives a shipment ID and store ID from its caller, performs an ID-based shipment idempotency read, then resolves credentials for the supplied store and performs the carrier request. This makes the caller/worker's prior canonical shipment/order/store validation a critical security boundary; the provider method itself must not be treated as a general tenant-authorized entrypoint.
- No live carrier request, credential read, or worker activation was performed.

### Residual obligations

1. Inspect the complete remaining carrier worker event handlers (create/cancel/label/track), including provider result persistence, label object upload/delete/void, retries, dead-letter transitions, and all update predicates.
2. Trace every direct caller of reconciliation, tracking poller, provider methods and credential/configuration services across all workspaces, scripts, tests and runtime entrypoints; verify actor context is not lost across detached work.
3. Add or confirm two-tenant negative tests for create/cancel/label/tracking/admin recovery, including mismatched shipment.order.store, cross-org credential/configuration IDs, duplicate outbox delivery, and concurrent cancel/recovery races.
4. Verify deployed worker process topology and enablement from approved deployment metadata only; do not infer active timers from Nest provider registration.

**Status update:** this pass documents the authenticated shipment operation boundaries and identifies a concrete cancellation race/partial-failure test obligation. G-002 remains open. No runtime code, schema, database, RLS, role/grant, deployment, provider call, or worker activation change was made.


## 10. Carrier outbox worker lifecycle and label persistence

**Continuation baseline:** `2d50231a5c4cb3bc5f5d1174d3030e978300379c` (post-PR #302 develop). This pass traced the carrier outbox worker's create/cancel/label/track/webhook-retry handlers and retry/lease completion paths. It did not execute a worker or contact a provider/storage service.

### Claim, lease, and completion

- The worker claims only `shipping.carrier.%` events in bounded batches using `FOR UPDATE SKIP LOCKED`, and records `locked_at` / `locked_by`. Event success and failure updates are fenced by event ID, PROCESSING status, and this worker's lease owner.
- Stale-lease recovery resets every stale PROCESSING event in the carrier namespace to PENDING and clears its lease. It does not require a lease-owner match or use a heartbeat/lease extension. A handler that legitimately runs longer than the five-minute lease can therefore be made eligible for duplicate processing by another worker while its original external operation may still be in flight. This is a concrete concurrency/idempotency test and hardening obligation; the five-minute timeout is not proof that all provider/storage work completes before lease expiry.
- Retry handling uses the centralized policy, persists a safe error and next-attempt time, and moves exhausted events to DEAD_LETTER. The final update is fenced by event ID + PROCESSING + worker lease owner. Unknown event types in the carrier namespace are routed to failure/dead-letter rather than acknowledged as dispatched.

### Create and cancel handlers

- Create loads shipment by event aggregate ID, then validates event store/org metadata against the canonical store and verifies the persisted order belongs to that store before provider work. It checks existing SUCCESS, resolves provider, marks IN_PROGRESS, invokes the provider, then records SUCCESS or classifies terminal/retryable/uncertain outcomes. Timeouts are recorded as RECOVERY_REQUIRED and are not blindly retried.
- The worker's shipment status writes in create paths use shipment ID predicates after canonical lineage validation; they do not consistently include store ID or expected prior status in the final UPDATE. This should be covered by concurrent status-transition and tenant-lineage tests, especially if shipment ownership or state can change between the initial read and write.
- Cancel similarly validates canonical event/store/org/order lineage before provider work, handles manual/unsupported providers as NOT_REQUIRED, and distinguishes deterministic outcomes from indeterminate transport outcomes (UNKNOWN + reconciliation) and retryable failures. Its status transitions also use ID-only shipment UPDATE predicates rather than compare-and-set status predicates; duplicate delivery is partly guarded by terminal states, but concurrent workers and stale lease recovery require explicit race testing.

### Label generation and object storage

- Label handling validates shipment/order/store/org lineage before provider calls, requires a UUID outbox event ID, and uses that event ID as both storage-object identity and shipment-label row identity for retry idempotency.
- Provider label URLs are parsed, credential-bearing URLs rejected, checked against provider HTTPS/host/DNS allowlists, fetched with redirects rejected, response content type and PDF signature checked, and a 10 MiB streaming limit enforced. The download timeout remains active through body streaming.
- The object is uploaded to `shipping-labels/<shipmentId>/<eventId>.pdf`; then the label metadata row is inserted under worker actor context. If object upload succeeds but DB insertion fails, retry overwrites the same object key and retries the insert. However, no compensating delete is performed on insertion failure or terminal dead-letter. Orphaned label objects and cleanup/reconciliation are therefore unresolved. Existing-row detection checks label ID; the full object deletion/void lifecycle and storage-key authorization remain to be traced.

### Tracking and webhook retry

- Track validates canonical tenant lineage before provider calls and updates the shipment's raw carrier status under worker context. The inspected update is by shipment ID only and does not include expected status/version or store ID; test concurrent tracking updates against cancellation and reconciliation.
- Webhook retry requires a persisted credential binding, active credential and matching provider key; it resolves shipment references within the credential organization, then revalidates canonical shipment/order/store lineage before linking/processing. Legacy webhook rows without credential binding are quarantined as non-retryable/manual review. Retry failure persists a classified safe error and rethrows for outbox retry.
- The webhook retry event and webhook-event row are separate persistence objects. Verify that failure/retry/dead-letter operational tooling can safely reconcile a quarantined event without bypassing credential/org binding.

### Required follow-up

1. Add a lease-expiry test with a deliberately slow provider/storage operation and two worker instances; verify no concurrent duplicate side effects or implement lease renewal/ownership fencing appropriate to operation duration.
2. Add compare-and-set/version/store predicates to shipment state transitions where needed, after mapping all legitimate transitions; do not apply a blanket predicate that breaks reconciliation.
3. Define orphan-label object cleanup/reconciliation and verify object-key ownership against the canonical shipment and label row before deletion/void.
4. Exercise duplicate outbox delivery, stale lease recovery, retry exhaustion/dead-letter, timeout-to-recovery, and concurrent create/cancel/track/reconciliation paths with two tenants.
5. Finish repository-wide worker entrypoint, caller, and deployment topology inventory before concluding which processes run these timers.

**Status update:** the worker's canonical tenant lineage checks and outbox completion fencing are documented. New residual risks include stale-lease duplicate processing for operations exceeding the lease and possible orphan label objects after storage/DB partial failure. G-002 remains open. No runtime code, schema, database, RLS, role/grant, deployment, provider call, storage operation, or worker activation was performed.


## 4. Payment and worker caller continuation — 2026-12-19

This continuation inspected the payment, order, dispute, return, carrier, and worker entrypoints on the reviewed develop baseline. It is a bounded API source trace, not a repository-wide proof that no other workspace or dynamic caller exists.

### Payment lifecycle callers and actor context

| Operation | Observed caller(s) | Source-level context / boundary |
|---|---|---|
| `requestRefund` | Buyer/admin payment controller; merchant rejection in `OrdersService`; return refund creation in `ReturnsService`; platform dispute resolution in `DisputesService`. | Controller builds caller context and tenant interceptor; merchant rejection runs under authenticated user actor after order access; return path uses a system-shaped caller and a transaction shared with return/refund linkage; dispute path requires platform privilege and passes the caller transaction. The method checks buyer ownership or merchant-rejection order scope before payment lock and persists idempotently. Verify all future callsites preserve this distinction. |
| `retryFailedRefundInTransaction` / `failRefundInTransaction` | `ReturnsService` refund retry/failure transitions. | Both require a tenant-privileged caller and verify refund/payment/order/currency linkage. They operate inside the caller's payment transaction and append event/outbox records. Add two-tenant and concurrent retry/failure tests for each return state transition. |
| `cancelPayment` | `OrdersService.cancelOrder` only among the inspected API callers. | Called within the order-cancellation transaction after order access checks; the payment update is ID + expected prior status fenced. It accepts no caller context itself, so correctness depends on the enclosing actor/transaction boundary. |
| `expirePayment` | No direct API caller was found in the inspected payment, order, return, dispute, and worker paths. | The method has an idempotent payment-state flip and conditionally cancels a PAYMENT_PENDING order, but the inspected PaymentsModule registers no expiration worker or scheduler. The admin stale-payment endpoint only lists candidates. Confirm intended ownership and runtime scheduling before treating expiry as automated. |
| Settlement calculate/pay and list operations | Payment controller; merchant list methods also exposed through the same service. | Admin routes are permission guarded; merchant list methods derive org scope from active organization and optional store. The unscoped service list/queue methods are admin-facing and must remain behind their controller permissions. |
| Payment detail / events / refunds | Buyer/admin payment detail route. | Controller reads payment and order, asserts order access, then reads event/refund children. Preserve this order if refactored; the service child-read helpers are ID-only and are not standalone authorization boundaries. |

### Refund delivery and outbox semantics

- `OutboxDispatcher` is a transactional writer only. Its source comment and `onModuleInit` explicitly state there is no generic delivery adapter; it does not poll or mark non-carrier events DISPATCHED, and rows remain `PENDING`.
- Payment refund request/retry/failure paths publish `payment.refund_requested` and `payment.refund_failed` events, but the inspected generic dispatcher does not execute a provider refund. The merchant-rejection path also documents that its event is logged rather than provider-executed. A persisted refund row/event is therefore not proof of external payment movement.
- The inspected payment provider interface does not establish an active refund-delivery workflow. A separate, idempotent provider execution/acknowledgement/reconciliation design and explicit operator-visible state are required before claiming refunds are automatically sent or settled.
- `approveRefund` is an admin state transition in the payment database. Do not equate its local status update with an external provider confirmation unless a verified provider callback/settlement path establishes that evidence.

### Non-HTTP and timer-driven worker topology

| Worker / service | Registration and activation observed | Actor / effect boundary |
|---|---|---|
| `PaymentProofCleanupWorker` | Registered in PaymentsModule; disabled unless `PAYMENT_PROOF_CLEANUP_WORKER_ENABLED=true`. | Calls `cleanupStaleProofUploads`, which uses a worker actor and bounded leased cleanup. Do not enable as part of this review. |
| `AutoCompleteWorker` | Registered in OrdersModule; starts polling after a boot delay without an explicit feature-flag check in the inspected source. | Claims due DELIVERED orders and invokes canonical `OrdersService.completeOrder` under a worker actor. Its lease/fencing and downstream inventory/order effects need inclusion in the runtime actor map. |
| `ReturnExpirationWorker` | Registered in ReturnsModule; disabled unless `P13_WORKER_ENABLED` is set. | Uses a durable worker lease, renew/fence checks and worker actor. SLA expiry escalates returns to admin review; it does not itself approve, reject, expire, or refund a return. |
| `CarrierReconciliationService` | Registered in ShippingModule; starts create/cancel timer cycles during module initialization in the inspected source. | Global worker actor; claims shipments and resolves canonical shipment/order/store tenant context before provider work. Confirm deployed process topology and duplicate-instance fencing separately. |
| `CarrierTrackingPoller` | Registered in ShippingModule; starts polling after a boot delay during module initialization in the inspected source. | Worker actor; validates shipment/order/store context before provider tracking and calls the OrdersService delivery bridge for delivered status. |
| `ShippingCarrierWorker` | Registered in ShippingModule. | Its event claim, lease, retry, dead-letter, and tenant-lineage details are documented in the merged PR #303 continuation. Registration alone does not prove the worker is enabled in a particular deployment. |

### Follow-up obligations

1. Complete a repository-wide caller search beyond the inspected API modules, including other workspaces, scripts, callbacks, and dynamic imports; this pass must not be treated as proof that the listed caller sets are exhaustive.
2. Confirm the intended payment-expiration scheduler/worker owner, or explicitly document that expiration is currently operator-driven.
3. Design a provider refund execution path with durable idempotency, authenticated provider outcome handling, retries, reconciliation, and a distinct external-confirmation state. Do not implement provider calls during this source-only audit.
4. Add focused tests for order cancellation vs payment transition races; merchant-rejection refund retries; dispute/refund idempotency and caller context; return retry/failure concurrency; and cross-tenant negative cases.
5. Verify deployed worker process topology and environment flags from configuration evidence only; do not activate workers or invoke providers as part of this review.

This continuation is documentation-only. No runtime code, schema, migration, database, RLS, roles/grants, deployment, provider call, storage operation, worker activation, or business-data change was made. G-002 remains open.


## 5. Frontend and mobile caller surfaces — 2026-12-20

This pass extends the caller inventory into the checked-in web, admin, and mobile clients. It records which UI surfaces initiate lifecycle operations; it does not treat frontend permission checks or client-supplied identifiers as backend authorization.

### Buyer and merchant web clients

- Buyer order detail uses `POST /v1/orders/:id/cancel`; the client sends a reason and optional notes. It also reads shipment tracking using the master order identifier. Mobile order detail exposes the same cancel operation through `ApiService.cancelOrder`.
- Merchant order detail exposes reject and cancel actions. Rejection calls `POST /v1/orders/:id/reject`; cancellation calls the order cancel endpoint. These are distinct user flows and must preserve the backend's actor/tenant checks and expected-status concurrency fences.
- Merchant shipping configuration screens call shipping-method and delivery-zone CRUD endpoints. The client passes `storeId` in list/create requests and uses resource IDs for updates and zone-method associations. A client-supplied store ID is a selector, not proof of store membership or ownership; each server operation must independently resolve canonical store/org lineage.
- Merchant settlements screen passes a selected `storeId` and optional status/pagination filters to `GET /v1/merchant/settlements`. Server-side active organization, store membership, and settlement-parent lineage remain the security boundary.
- Buyer dispute UI reads dispute events and submits evidence; it does not itself establish that a dispute is resolved or that any refund provider action occurred.

### Admin web clients

- Admin payments screen uses permission hooks for payment read/verification and refund approval. Its refund approval action calls `POST /admin/refunds/:id/approve`; this is a local admin workflow transition, not evidence of external provider refund execution.
- Admin settlement screen lists settlements and calls calculate/pay endpoints. The admin API helper routes these to `POST /admin/settlements/:subOrderId/calculate` and `POST /admin/settlements/:settlementId/pay`. Record the payment reference/notes as operator-supplied metadata; do not equate the UI action or local PAID state with independent bank/provider settlement confirmation.
- Admin settlement-adjustment UI gates approve/reject/post actions with permission hooks and calls the corresponding admin endpoints. Backend permission checks, immutable audit evidence, and cross-record store/payment/settlement linkage remain required.
- Admin dispute detail gates resolution in the UI and calls `PATCH /disputes/:id/resolve`. Backend privilege checks and resolution-to-refund linkage remain authoritative.
- Admin carrier console separates carrier credential/configuration visibility (`admin:carrier:read`) from the recovery queue/action (`admin:shipping:recovery`). It reads carrier recovery candidates and invokes recovery through the admin API helper. UI permission hooks are defense in depth only; server-side guards and shipment/order/store lineage validation remain mandatory.

### Mobile and workspace coverage

- The mobile API service additionally exposes buyer return list/detail/create/cancel/ship operations, dispute create/list, and merchant/driver fulfillment transitions (prepare, ready, assign driver, pickup, out-for-delivery, deliver). These are mobile API capabilities; the targeted screen inspection does not establish that every method is currently reachable from a visible screen. No mobile payment refund execution, settlement payout, or carrier-provider credential/recovery operation was identified in this service pass.
- The repository's checked-in non-API sensitive-path inventory includes web and admin entrypoints listed above and the mobile order-detail caller. No separate non-API payment/refund provider worker was identified from the inspected workspace tree.
- This is not a complete AST-based repository-wide call graph. Generated clients, shared packages, scripts, runtime-loaded modules, dynamic imports, and code outside the selected files still require systematic search and review.

### Frontend-derived verification obligations

1. Exercise buyer cancellation from both web and mobile against cross-tenant order IDs and concurrent status changes; verify identical server-side denial/fencing.
2. Exercise merchant rejection and shipping CRUD with a store ID belonging to another org, a non-member user, and stale/deactivated membership.
3. Exercise merchant settlement queries with a foreign store ID and pagination/status manipulation; verify no cross-store rows or totals leak.
4. Exercise admin refund approval, settlement pay/adjustment posting, dispute resolution, and carrier recovery with users missing each required permission; verify API-level denial regardless of UI state.
5. Verify admin local state transitions are not presented as externally confirmed refund/settlement outcomes without a corresponding provider/bank acknowledgement or reconciled evidence.

This section is documentation-only and based on client source inspection. No runtime code, schema, migration, database, RLS, roles/grants, deployment, provider call, storage operation, worker activation, or business-data change was made. G-002 remains open.


## 6. Existing test coverage and remaining concurrency gaps — 2026-12-20

The existing suite already contains substantial financial, tenant, and carrier coverage. The obligations below are intentionally narrower than a blanket claim that the domains are untested.

### Existing coverage confirmed by source inspection

- `p13-financial-dispute.postgres.spec.ts` documents PostgreSQL-backed coverage for concurrent refund approval and settlement calculation, return/dispute refund races, dispute resolution idempotency, refund/settlement serialization, payment expiry/order transition races, outbox atomicity, multiple outbox dispatcher instances, and settlement-adjustment posting/payout. Its listed scenarios extend through FIN-DSH-69.
- `p13-returns.postgres.spec.ts` includes buyer ownership, merchant store scope, cross-tenant denial, return lifecycle, refund calculation/caps, and outbox assertions against PostgreSQL.
- Payment unit tests cover the payment state machine and merchant-rejection refund actor attribution. Order cancellation/rejection actor-context tests verify authenticated actor attribution and transaction boundaries.
- Carrier worker ownership tests cover carrier-prefix filtering, `FOR UPDATE SKIP LOCKED` claiming, worker actor context, and `locked_by` fencing on event completion and retry.
- Carrier tracking/reconciliation race-closure tests cover separate create/cancel mutexes, delivered-after-cancel exception handling, and deterministic exception idempotency.
- Carrier label tests cover validated PDF persistence, SSRF rejection, duplicate-event handling, invalid payloads, provider HTTP failures/timeouts, and object-storage failure before metadata insertion.
- The generic `WorkerLeaseService` tests cover expiry fencing for the P13 lease implementation. Those tests do not establish the correctness of the separate carrier outbox lease implementation.

### Remaining test gaps evidenced by the inspected implementation/tests

1. **Carrier stale-lease reclaim while a handler is still running.** `recoverStaleLeases` resets every stale PROCESSING event in the carrier namespace; it filters by status, cutoff, and event prefix but not by `locked_by`. Its unit test currently checks prefix/status and worker actor context, but does not assert the cutoff or owner semantics. A provider operation lasting beyond the five-minute lease can therefore overlap a second worker's re-claim. Add a deterministic two-worker PostgreSQL test with a deliberately blocked provider call, lease expiry, reclaim, and idempotency assertion. Decide whether to implement lease heartbeat/extension or an explicit fencing token before claiming the race is closed.
2. **Carrier label object orphan on metadata insert failure.** The label test covers storage failure before metadata insertion; the source path uploads the object before inserting the DB row. Add a test where object upload succeeds and the subsequent label-row insert fails, then define and verify compensation or durable orphan cleanup/reconciliation. A retry overwriting the deterministic object key is not by itself proof of cleanup.
3. **Cross-tenant and concurrent carrier cancellation.** Existing tests cover cancellation state transitions and tenant context separately, and the race-closure suite covers tracking/cancel mutex behavior. Add a DB-backed two-tenant test that races user cancellation, worker reconciliation, and a second worker while asserting canonical shipment/order/store lineage and no duplicate external effect.
4. **External refund execution remains a functional gap, not merely a test gap.** The current PostgreSQL suite thoroughly tests internal refund state, event, idempotency, and settlement accounting. The inspected generic outbox dispatcher still has no generic delivery adapter, and the inspected payment provider registry exposes manual verification rather than a confirmed automatic refund executor. Do not add a fake provider test and call this solved; first define the external execution contract, then test provider idempotency, signed/authenticated outcomes, timeout ambiguity, retry/reconciliation, and separation of local approval from external confirmation.
5. **Automated payment expiry ownership.** The financial integration suite covers expiry/order transition races, but the inspected PaymentsModule does not register an expiry worker/scheduler. Keep the runtime scheduling/ownership question open until a real registered entrypoint and deployment topology are identified.

### Test execution boundary

This is a source inspection of existing test definitions and implementation paths; no tests were executed in this documentation pass. Passing CI for the documentation PRs does not execute the proposed multi-worker/provider/storage scenarios. No database, provider, storage, or worker runtime was exercised. G-002 remains open.


## 7. Carrier lease and label persistence remediation design — 2026-12-20

**Design baseline:** `develop` at merge commit `0f138d4f42aab7a0869cbbecdf7d83f25d66787d`. This section defines the implementation sequence for two concrete carrier-worker gaps. It is not evidence that either gap has been fixed.

### 7.1 Carrier outbox lease: required behavior

The current carrier worker claims an event with `locked_at` and `locked_by`, and fences acknowledgement/retry updates by event ID, PROCESSING status, and worker ID. Stale recovery, however, resets every old PROCESSING carrier event without a worker-owner predicate. A long-running provider operation can therefore continue after another worker has reclaimed the event.

Implement only after the following invariants are encoded in tests:

1. A worker may renew a lease only when the event is still PROCESSING and `locked_by` equals that worker's ID. Renewal must not resurrect a lease already transferred to another owner.
2. Recovery must be an atomic compare-and-set against the stale cutoff and current PROCESSING state. The new claim must replace ownership in the same transaction/update that makes the event eligible for processing.
3. A worker that loses ownership must not acknowledge, retry, dead-letter, or otherwise mutate the outbox event. Existing owner-fenced completion and retry predicates must remain.
4. Provider side effects must use a stable event-scoped idempotency key wherever the provider supports it. Lease renewal reduces accidental overlap; it does not by itself make an external side effect exactly once.
5. If a provider call remains ambiguous after timeout or lease loss, retain an explicit recovery/reconciliation state rather than blindly issuing a non-idempotent duplicate request.
6. Shutdown must stop new claims and allow bounded in-flight work to finish or relinquish ownership safely; do not add unbounded process shutdown waits.

**Implementation preference:** use an owner-conditional lease heartbeat with a bounded renewal interval and a database-side owner/status predicate; retain a stale-lease compare-and-set recovery path. Before coding, inspect provider idempotency support for create, cancel, and label operations separately. Do not assume all carriers provide equivalent guarantees.

### 7.2 Required carrier lease tests

- PostgreSQL-backed two-worker claim race: exactly one worker owns a pending event.
- Active-handler renewal: a deliberately blocked handler renews its lease and cannot be reclaimed while renewals succeed.
- Ownership transfer: after a forced expiry/reclaim, the former owner cannot renew, acknowledge, retry, or dead-letter the event.
- Renewal failure: a worker that loses ownership does not continue to issue a second provider request; any in-flight request is reconciled using the event's stable idempotency/recovery contract.
- Crash recovery: a genuinely abandoned lease becomes reclaimable after the cutoff.
- Boundary timing: test just-before, at, and just-after the lease cutoff using deterministic database time where feasible.
- Multi-replica behavior: use separate worker instances and separate DB connections; do not substitute a mocked single-process timer test for the concurrency proof.

### 7.3 Label object and metadata atomicity

The current label flow validates and downloads a PDF, uploads it under a deterministic event-scoped object key, then inserts the `shipment_labels` metadata row. A failure in the final insert can leave an object without a metadata row.

The implementation must preserve the ordering that prevents a DB row from pointing to an object that was never uploaded. For the inverse failure (upload succeeded, metadata insert failed):

1. Attempt an idempotent compensating object delete for the exact deterministic key.
2. If compensation fails, record a durable cleanup obligation that can be retried by a bounded, owner-fenced cleanup process; do not rely only on logs.
3. Ensure cleanup cannot delete an object referenced by a committed label row. Recheck canonical shipment/event/key linkage before deletion, and make cleanup idempotent.
4. Keep storage bucket and key prefix fixed by server code; never accept a cleanup key directly from an untrusted event payload.
5. Preserve the existing event idempotency behavior so retrying the same event can safely recreate or reconcile the same object and metadata.

Before implementation, inspect the StorageService delete contract and the existing cleanup/outbox primitives. Do not invent a storage API or add a new worker until confirming whether an existing durable cleanup mechanism can be reused.

### 7.4 Required label persistence tests

- Upload succeeds and metadata insert fails; assert the exact object key is compensated.
- Compensation delete fails; assert a durable cleanup obligation is recorded and can be retried.
- A committed label row prevents cleanup from deleting its referenced object.
- Replaying the same event after insert failure is idempotent and produces one metadata row and one canonical object.
- Cross-tenant shipment/store mismatch is rejected before provider or storage side effects.
- Existing SSRF, PDF signature, content-type, size, timeout, and storage-failure tests remain intact.

### 7.5 Safe implementation order and release boundary

1. Inspect the storage delete API and existing durable cleanup mechanisms; inspect provider idempotency contracts per operation.
2. Add deterministic failing tests for the current lease-reclaim race and label insert-after-upload failure.
3. Implement lease renewal/recovery fencing and label compensation/cleanup together with their tests in a focused code PR.
4. Run targeted unit tests, PostgreSQL concurrency tests, full CI, and post-merge CI. Do not claim multi-worker safety from unit tests alone.
5. Keep payment refund provider execution and payment-expiry scheduling as separate follow-up designs; do not couple their lifecycle changes to carrier-worker fixes.

No database query, migration, schema/role/grant/RLS change, provider call, storage operation, worker activation, deployment, or business-data write is authorized by this design note. RLS remains deferred and G-002 remains open.

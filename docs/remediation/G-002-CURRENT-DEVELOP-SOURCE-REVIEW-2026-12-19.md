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


# Scheduled API worker opt-in gates — 28 December 2026

## Decision

The API currently registers several scheduled workers in its single web-service process. The following workers can mutate orders or shipment state, or contact an external carrier:

- `AutoCompleteWorker`
- `ShippingCarrierWorker`
- `CarrierTrackingPoller`
- `CarrierReconciliationService` (create and cancel reconciliation timers)

Each worker now requires its own explicit environment opt-in. Only the literal value `true` (case-insensitive and whitespace-trimmed) enables scheduling. Missing, blank, false, numeric, and ambiguous values all leave the worker disabled. The default is therefore off in development, staging, and production unless an operator deliberately enables it.

## Environment variables

| Worker | Required opt-in |
| --- | --- |
| Auto-complete delivered orders | `AUTO_COMPLETE_WORKER_ENABLED=true` |
| Carrier outbox event processing | `SHIPPING_CARRIER_WORKER_ENABLED=true` |
| Carrier tracking polling | `CARRIER_TRACKING_POLLER_ENABLED=true` |
| Carrier create/cancel reconciliation | `CARRIER_RECONCILIATION_WORKER_ENABLED=true` |

All four are set to `false` in the committed development and production-like environment templates. A missing variable is also disabled by code. These flags are evaluated during module initialization; changing one requires a process restart before its scheduling state changes. No Render environment value was changed by this source change.

## Operational behavior while disabled

- Auto-completion does not claim or complete delivered orders.
- Carrier outbox events are not claimed or dispatched by `ShippingCarrierWorker`; existing events remain pending for a later approved rollout.
- Tracking polling does not claim shipments or contact tracking providers.
- Automatic create/cancel reconciliation cycles do not claim shipments or contact providers.
- Existing manual/admin recovery code paths are not changed by these lifecycle scheduling guards; they remain subject to their existing authorization and audit controls.
- The other workers already observed disabled (document cleanup, label cleanup, payment expiry/proof cleanup, return expiration, merchant verification notification) remain unchanged.
- The generic `OutboxDispatcher` and P13 pilot worker posture remain unchanged.

## Rollout requirements

Do not enable any of these flags merely to make staging look active. Before enabling one, verify its required data state, credentials, idempotency and retry behavior, tenant boundaries, audit coverage, provider contract, and operational owner. Enable only the individual worker needed for a controlled rollout. Carrier workers must remain off while carrier credentials and `CARRIER_CREDENTIALS_MASTER_KEY` are not provisioned and approved.

For staging specifically, keep all four variables absent or false until the authenticated browser acceptance and staging worker rollout are separately authorized. Do not use a release workflow to test these flags: the release workflow runs migrations and RBAC seed operations.

## Verification

The unit test `apps/api/src/__tests__/unit/common/worker-runtime.spec.ts` checks strict opt-in parsing and verifies that all four worker lifecycle hooks schedule zero timers unless their exact flag is true. When enabled, each worker retains its existing startup delay and polling cadence. CI should run the focused test, API unit suite, API typecheck/lint, and the repository's required PR checks.

This change does not alter database schema, migrations, seeds, RLS, grants, provider credentials, Render service configuration, or runtime deployments.

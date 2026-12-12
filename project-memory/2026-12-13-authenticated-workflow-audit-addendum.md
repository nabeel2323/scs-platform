# 13 December 2026 — Authenticated workflow audit addendum

Further read-only checks after the initial audit checkpoint:

## Additional confirmed findings
- Merchant Members page for selected pending Taif-Tech Store renders “Failed to fetch members: 403” and “No members yet”.
- Merchant Warehouses page for selected pending Taif-Tech Store renders “Failed to fetch warehouses: 403”, reports 0 warehouses, and still exposes “Add Warehouse”.
- Merchant Promotions page for selected pending Taif-Tech Store renders “You are not authorized for this store” and reports 0 promotions, while “New Promotion” and “Create Promotion” actions remain visible.
- Merchant Shipping Settings page loads but shows no shipping methods and no delivery zones; its store selector displays an opaque short identifier (1f482c13) instead of a human-readable store name. The page says all addresses are served by default.
- Merchant Deliveries page loads and shows no deliveries yet; its copy correctly explains that shipments appear after orders are accepted.
- The organization-level Admin view lists 2 warehouses for Taif-Tech (Main_WH and Lattakia WH) and 1 active Merchant Owner member, while the pending store-specific Members/Warehouses screens fail with 403. This may reflect distinct organization-vs-store scopes and pending-store permission rules; investigate before treating the counts as contradictory.
- The pending-store workflow is therefore more than a blank profile: Members, Warehouses and Promotions surfaces expose authorization failures, with create actions still visible. Define a consistent pending-state access matrix and hide/disable actions that cannot succeed.
- The Admin Audit Log page is reachable at /audit (not /audit-log); it shows 355 entries and right-side columns clipped at the tested viewport.
- Admin Returns, Commission, Settlement Adjustments and Reconciliation pages use a dark surface with low-contrast muted text. Reconciliation has a Run action, but it was not invoked.
- Merchant dashboard and several empty-state icon areas render square missing-glyph placeholders. No data-changing controls were activated.

## Remediation plan additions
- Add an explicit pending-store authorization matrix for Store Profile, Catalog, Members, Warehouses, Promotions, Shipping, Pricing, Inventory and Orders. Ensure each endpoint and UI action agrees on whether a pending store may view, edit, create or onboard. Return actionable, consistent UI states rather than raw 403 banners; do not expose create actions when API authorization will reject them.
- Verify that store selectors render store names and that store IDs are used only as option values, not user-facing labels.
- Configure at least one approved shipping method and delivery zone in a disposable staging fixture before attempting shipping/delivery E2E; preserve the current “all addresses served by default” behavior unless the product owner approves a change.
- Recheck organization-level versus store-level membership/warehouse relationships and document the intended data model before changing permissions or counts.

All checks remain read-only. No pending-store member, warehouse, promotion, shipping method, delivery zone, reconciliation, order, or catalog records were created. No production writes, production environment creation, historical import retry, or RLS review occurred.

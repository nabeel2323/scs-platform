# SCS Platform Admin UI Audit — 11 December 2026

## Scope and safety

- Reviewed the Admin application at `https://scs-platform-admin.vercel.app`.
- The domain resolved to the Vercel **production** deployment on `main`, commit `a619c70d079a47759467eb87ddb5a7ca786dcda3`, not the protected staging preview.
- All browser inspection was read-only. No production records were created, edited, approved, suspended, imported, reconciled, deleted or otherwise changed.
- Covered the dashboard, user and role management, merchants, organizations, verification, orders and ship operations, carrier/recovery, returns, catalog taxonomy and products, offers, requests, data quality, catalog imports, payments, settlements, commission, settlement adjustments, reconciliation, offer KPIs/trends, platform KPIs, analytics, audit log, disputes, account security and business calendar.
- Authenticated write workflows and mobile breakpoints were not exercised.

## Confirmed findings

| ID | Severity | Area | Finding | Remediation |
|---|---|---|---|---|
| ADM-001 | High | Data Quality | The page requests `GET /v1/admin/data-quality`, but no matching route exists in the Admin API controller. The production UI reports HTTP 500. | Add a permission-protected endpoint and compute all seven metrics from canonical catalog tables. |
| ADM-002 | High | Catalog Import | A real import's execution error list contains invalid UUID errors for temporary `pending:cat:<slug>` parent references, followed by dependent records skipped. The category executor follows workbook row order and can attempt a child before its parent. | Topologically order pending category inserts parent-first and fail unresolved/cyclic parents with a clear domain error rather than passing temporary IDs to PostgreSQL. Add regression coverage. |
| ADM-003 | Medium | Returns Oversight | Text and controls use white/transparent-on-dark colors, but the page root has no dark background; the content is rendered on the light Admin canvas and is difficult to read. | Apply the dark page surface consistently to the page and loading state. |
| ADM-004 | Medium | Audit Log | The fixed CSS grid allows long action names to overflow into adjacent columns; the table wrapper clips overflow instead of allowing horizontal scrolling. | Give the grid a stable minimum width and make the wrapper horizontally scrollable. |
| ADM-005 | Medium | Management tables | At desktop width, dense product/merchant/brand tables compress columns; long values and action links/buttons wrap awkwardly. | Establish a minimum table width within the existing horizontal-scroll wrapper and keep action groups together. |
| ADM-006 | Medium | User detail | Header status actions and the Edit Profile control render as unstyled browser-default buttons, unlike the rest of the detail UI. | Add shared detail/action button styles with hover, disabled and keyboard-focus states. |
| ADM-007 | Medium | Catalog Import detail | The tab badge used the persisted validation `errorCount` (4), while the detail table contained 1,989 persisted execution issue records (root errors plus dependent skips). The Summary tab separately reports rejected rows. | Rename the tab/section to distinguish execution issue records from validation/rejected-row counts and explain dependent skips. |

## Other observations (not defects established by this pass)

- The Business Calendar page reports that no business calendar is configured. This is a configuration dependency, not a visual defect.
- Several operational queues (orders, ship operations, returns, payments, settlements and disputes) currently show empty states. Empty data alone is not evidence of a broken screen.
- The Super Admin role is protected from permission editing. The UI explains that restriction; it was not treated as a defect.
- The verification detail modal displays an empty rejection-reasons array as raw `[]`; consider normalizing empty arrays to “None” in a later presentation pass.
- A user-detail 404 observed during navigation was caused by opening a role UUID as though it were a user UUID; it is not counted as an application defect.

## Fix batch

This batch addresses ADM-001 through ADM-007. The catalog import fix includes a regression test for child-before-parent workbook ordering. No production data is to be repaired or re-imported as part of this code change. The historical import remains unchanged and must be reviewed separately in staging after the fix is deployed.

## Verification still required

- CI: Admin web checks, API typecheck/unit tests and import executor regression tests.
- Staging: verify Data Quality metrics, Returns contrast, Audit Log overflow, dense table layout, user detail buttons, import error labels, and nested category import preview/execution using a disposable staging workbook.
- Authenticated merchant/Admin acceptance remains a separate staging-only activity. Do not treat this read-only production UI review as acceptance of write workflows.

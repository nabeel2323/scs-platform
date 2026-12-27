# Browser Acceptance Report Review — 27 December 2026

## Decision

The staging applications are **not accepted for release**. The browser report documents a blocked merchant product lifecycle and a product/offer state defect. The API and browser evidence also identify a store-scope weakness in store-owned shipping configuration. Green CI does not cover these runtime business contracts.

## Confirmed P0 remediation scope

| Finding | Source review | Remediation in branch |
|---|---|---|
| `WEB-GOV-001` | Four Web governance actions send empty POST requests, but the API required a client `storeId`. The request failed closed with a misleading authorization error. | Resolve the product by ID server-side, derive its owning store, require active organization and store membership, and keep optional `updatedAt` for concurrency. Add one contract case per action, no-body compatibility, forged store ID rejection and canonical/non-owned product rejection. |
| `OFFER-STATE-001` | Creating/proposing/approving/reactivating offers did not enforce an eligible product state; buyer offer reads did not filter product publication status. | Allow existing `ACTIVE` products and governed `APPROVED`/`PUBLISHED` products for offer preparation/activation; restrict buyer projections and buyer search to published `ACTIVE`/`PUBLISHED` products; snapshot/restore offer availability through explicit product unpublish/republish. |
| `TENANT-001` (narrowed) | Store-owned shipping methods and delivery zones used organization scope without store membership. Orders and settlements are explicitly organization-wide in current source policy. | Add active store-membership validation to the shared shipping configuration scope helper. Do not narrow Orders or Settlements without an approved product-policy change. |

## Corrections to the submitted report

### ADMIN-IMPORT-001 evidence wording

The screenshot `ADMIN-IMPORT-001-execution-issues-zero-despite-4-errors.png` visibly displays **Execution Issue Records (1,989)**. The report's statement that the execution issue list contains zero records is contradicted by its attached screenshot and must be corrected. The separate arithmetic concern remains: the summary totals 7,780 reported outcomes against 9,761 total rows, leaving 1,981 rows unexplained by those summary buckets. The 1,989 issue records include root execution errors and dependent records skipped due to those errors; those counts are not proven to be mutually exclusive row outcomes. Preserve the reconciliation finding as investigation-required, not as a confirmed zero-error-list defect.

### TENANT-001 scope

The report's endpoint comparison was useful, but its conclusion should distinguish access policy from a security defect. Current Orders source explicitly permits merchant reads for stores in the caller's active organization; Payments source explicitly documents organization-wide merchant settlement-read permission. These are not changed by this remediation. Shipping methods and delivery zones are store-specific configuration and the missing store-membership predicate is being corrected. Cross-organization isolation was not tested in the browser engagement, and RLS remains deferred by project direction.

## Release prerequisites still open

1. The 19 platform product types are all `DRAFT`. Publishing the appropriate type(s), or defining another taxonomy policy, is a product-owner action; this branch deliberately does not change shared taxonomy.
2. Staging contains QA artifacts from the browser run, including an `ACTIVE` QA offer on a `DRAFT` product. The agent's withdraw/delete attempts were blocked by the host and it did not bypass the block. Cleanup must use an approved staging action and must be verified; no destructive SQL is authorized by this review.
3. The Web/Admin frontends served `main` at `b10fb035626507f2e0a2e06221a71dbf30649e43`, while the Render staging API served `develop` at `a271cbb6ded1b1fbefe477079d0766612b40c0c4`. Findings must be rechecked against an aligned release SHA after the remediation is merged and promoted.
4. Develop post-merge staging health-check job #52004207983 remained waiting on the protected `staging` environment at review time. Do not bypass environment protection or merge the outstanding develop-to-main PR while the release gate is unresolved.
5. No published product types, buyer credentials, stock, or safe end-to-end purchase data were available; the order-to-fulfilment/payment/settlement journey remains blocked or unverified, not accepted.
6. Other report findings—SYP pricing, money minor-unit formatting, analytics/KPI arithmetic, catalog import row reconciliation/retry semantics, anonymous buyer guard states, search facets, Arabic/RTL, accessibility and verification policy controls—remain follow-up work and are not silently treated as fixed by the P0 branch.

## Verification state

Branch `fix/browser-acceptance-p0-governance-offers-shipping-20261227` is based on `a271cbb6ded1b1fbefe477079d0766612b40c0c4`. Changes have been prepared as one commit and require exact-head CI before a PR can be merged. No staging deployment, main merge, RLS change, worker activation, live provider operation, payment, refund, or production action was performed as part of this remediation.

## Follow-up remediation — Issue #351 (merchant pricing / buyer PDP currency)

- Merchant price-list creation initializes its ISO currency selector from the selected store's persisted currency and uses shared `CURRENCY_OPTIONS`. Merchant offer creation follows the selected store currency while retaining manual selection.
- API-created price lists and offers inherit persisted store currency when currency is omitted; explicit currency remains authoritative and missing stores fail closed.
- Buyer PDP prices prefer active, available offers. If an offer has no base amount, its referenced price-list tier is used only when the PDP tier belongs to the same list. The price-list fallback/reference is visible in the PDP. JSON-LD uses the same resolved amount and currency; cart pricing remains authoritative.
- Added focused web and API regression coverage. Exact-head CI and staging verification remain pending; this does not change the NOT ACCEPTED browser release verdict. No live staging data, migrations, seeds, payments, provider calls, workers, taxonomy publication, QA cleanup or RLS settings were changed.

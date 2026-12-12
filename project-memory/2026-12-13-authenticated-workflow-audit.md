# 13 December 2026 — Authenticated staging workflow audit and remediation plan

## Scope and environment
- User confirmed successful sign-in to the existing shared desktop. Authenticated browser pass used the canonical staging-backed apps: Admin `https://scs-platform-admin.vercel.app` and Web/Merchant `https://scs-platform-web.vercel.app`; API `https://scs-api-staging.onrender.com`.
- User explicitly confirmed the existing main-branch Vercel apps are connected to staging. Do not infer production from the branch name or Vercel target. Do not create a production environment, deployment, or database.
- Browser checks were read-only. No profile, store, organization, catalog, order, finance, verification, import, or reconciliation changes were submitted. No historical workbook was retried. RLS review remains deferred.
- This is a broad visual/functional reconnaissance pass, not exhaustive acceptance of every role, state transition, API failure mode, or mobile breakpoint.

## Confirmed positive results
- Admin Data Quality route now loads; prior HTTP 500 is not reproduced. UI reports health score 70 and 713 active products, all 713 missing images; missing descriptions, categories, brands, orphaned variants, and incomplete offers each show zero.
- Merchant NPN catalog Categories view loads 17 platform categories. Product Studio Category selector lists platform categories (including Computer Components, Graphics Cards, Memory, Processors, Storage, etc.).
- Merchant NPN catalog lists one draft product, “SCS TEST USB-C Hub 7-in-1”.
- Admin organization list shows two organizations; Taif-Tech organization detail loads its Overview, Stores, Warehouses, Members and Documents tabs.
- Admin audit log loads 355 entries. Recent entries include auth.login, auth.otp_challenge, otp.created and auth.token_refreshed. This demonstrates refresh events are being recorded, but does not prove long-duration session continuity.
- User session remained authenticated while this browser pass was performed.

## Findings — confirmed or requiring investigation
### P1 — Product media/data completeness
- Data Quality reports 713/713 active products missing images (100%). This is a real data-quality backlog; do not bulk-edit or fabricate media. Plan a controlled source-image mapping and per-product validation before any staging data repair.
- Admin Product Moderation lists 714 matching records; the merchant NPN store catalog lists one draft product. These are different views/scopes and should not be assumed inconsistent without checking ownership and status filters.

### P1 — Store and organization lifecycle
- Taif-Tech organization has two stores:
  - NPN: VERIFIED, currency SYP, locale ar.
  - Taif-Tech Store: PENDING, currency USD, locale ar.
- Selecting Taif-Tech Store on Merchant Dashboard changes the selected store correctly, but opening its Store Profile displays “No store yet” and an “Onboard a Store” action, despite the organization detail listing that store. Investigate pending-store onboarding state, selected-store lookup, and visibility rules; do not onboard a duplicate.
- Taif-Tech organization has 2 warehouses (Main_WH and Lattakia WH), 1 member (Merchant Owner), and 0 documents. Organization overview shows Tax ID blank. These are completeness gaps to review with the owner, not necessarily application defects.
- NPN Store Profile has currency SYP, locale Arabic, timezone Asia/Riyadh, country Syrian Arab Republic, city Lattakia, description “For Testing only”. State/province, district/area, building/unit, address line 2, street, postal code, contact phone, contact email, logo URL and cover URL are blank; website is only a placeholder. Do not invent business data.
- Store profile page has a Save Changes action; no changes were submitted.
- Currency dropdown is populated with multiple ISO currency options, including SAR and SYP. A complete currency/country inventory audit is still needed before claiming any options are missing.

### P2 — Admin UI styling and layout
- Admin User detail Edit Profile form renders plain native, unstyled inputs/selects while the surrounding detail page is styled. The edit form was opened and canceled without saving.
- Admin Audit Log has 355 entries and horizontal overflow; columns to the right (including actor-related columns) are clipped at the tested desktop width.
- Admin Product Moderation table also has horizontal overflow at the tested desktop width.
- Admin Merchant Management and Users tables have wide columns/actions extending beyond the viewport and require horizontal scrolling.
- Admin Returns, Commission Oversight, Settlement Adjustments and Reconciliation pages render dark/near-black surfaces with muted text, unlike the light treatment of adjacent Admin pages. Contrast/theme consistency requires review.
- Merchant dashboard cards and several empty-state illustrations show missing-glyph square placeholders instead of recognizable icons. The issue is visual, not a workflow blocker.
- Merchant workspace navigation exceeds viewport width and shows a horizontal scrollbar. Verify behavior at common desktop/mobile breakpoints and improve discoverability of off-screen tabs.

### P2 — Empty workflow datasets / acceptance blockers
- Merchant NPN: 0 inventory items, no price lists, no offers, no sales, no customers and no orders.
- Admin Offer Governance: 0 records; Admin Catalog Requests: 0 pending; Admin Payments, Settlements, Commission Reversals, Settlement Adjustments, Reconciliation History, and Returns Oversight show no records.
- These empty states are internally plausible for a staging tenant without transaction fixtures. They prevent meaningful end-to-end testing of order-to-cash, stock, payout, refunds, settlement, dispute and returns state transitions. Do not classify empty data alone as a defect.
- Admin Verification Queue has one NPN request, already APPROVED, not auto-verified. Taif-Tech Store is PENDING and has no verification request shown in the organization stores list.
- Admin Dashboard shows 3 users, 1 verified merchant, 1 pending merchant, 0 orders and 0% completion. Treat as observed staging figures; reconcile against database/query definitions before changing KPI logic.
- Recent Catalog Imports widget shows a historical import with status “COMPLETED WITH ERRORS” and 9,761 rows. Do not retry or mutate that historical import.

## Recommended remediation plan (ordered)
1. **Lifecycle correctness first:** trace pending Taif-Tech Store record from organization/store membership through Merchant Dashboard selected-store resolution and Store Profile route. Define the intended pending state (editable profile vs onboarding continuation vs read-only) and make all screens consistent; prevent duplicate onboarding.
2. **Form completeness and reference data:** audit merchant organization and store create/edit DTOs, API validation, persistence, and UI controls as one field matrix. Add missing supported fields, labels, validation, country/state/city dependencies, phone/email/URL validation, and ISO country/currency selectors. Verify the full country/currency lists against authoritative ISO datasets; do not infer missing options from a single dropdown viewport. Ensure store currency propagates to Product Studio offer currency.
3. **Admin UI consistency:** apply shared design-system styles to User Edit Profile; normalize dark/light surface tokens and text contrast across Returns/Finance pages; fix icon glyphs by using supported icon assets; add responsive table containers/sticky key columns or deliberate column hiding for Audit Log, Product Moderation, Users and Merchants.
4. **Product media remediation:** create a verified media inventory/mapping for the 713 affected active products; identify missing source assets, duplicate mappings and invalid URLs; stage a small representative batch first; validate image rendering, storage permissions and fallback behavior. No synthetic image assignment or bulk mutation without an approved mapping.
5. **Disposable staging workflow fixtures:** provision clearly labeled, disposable staging-only records (never production) for one merchant store, product/variant, price list/tier, offer, inventory movement, buyer, order, payment/refund, shipment/delivery, settlement and return/dispute. Exercise complete workflows and reversals; clean up only through approved staging cleanup rules. Keep scanner/provider acceptance and cleanup-worker restrictions unchanged.
6. **Auth/session regression:** run a sustained authenticated session test covering idle/active refresh, tab navigation, token rotation, API 401 recovery and logout. Audit log currently records token refresh events but does not establish a long-running session guarantee.
7. **Final acceptance and release:** rerun the full Admin + Merchant regression matrix on canonical staging-backed URLs; attach screenshots/API traces and exact results; then create scoped remediation PRs, run mandatory CI once per consolidated source head, merge to develop, verify staging release, and promote develop to main through the established workflow.

## Areas sampled
- Admin: Dashboard, Users and user Edit Profile, Merchants, Organizations (Overview/Stores/Warehouses/Members), Verification, Product Moderation, Offer Governance, Catalog Requests, Data Quality, Catalog Import Center, Payments, Settlements, Commission, Settlement Adjustments, Reconciliation, Returns, Audit Log.
- Merchant: Dashboard and store switching, Catalog Products/Categories, Product Studio initial step and category options, Store Profile and address/contact/warehouse sections, Orders, Inventory, Pricing, Offers/Sales Trend, Customers.
- Not yet exhaustively exercised: full Product Studio wizard submission (intentionally not submitted), organization edit/create flow, member invitation/role changes, warehouse create/edit, Promotions, Deliveries, Shipping, Members, buyer checkout/payment, disputes/reviews, notification actions, carrier/provider operations, account/security and all mobile/responsive states.

## Safety and deferred items
- No production environment/database is established or to be created.
- No production writes or historical import retry.
- RLS review remains explicitly deferred.
- Preserve policy holds, scanner/provider acceptance items, cleanup-worker restrictions, and staging-only disposable-workbook rule.

# UI/API parity and RBAC audit checkpoint — 2026-12-01

## Active priority and execution order

The user explicitly changed the immediate priority: before the next develop-to-main integration step, audit the completeness of the UI against the implemented API, close the gaps, and verify user/role permission completeness.

Required order:
1. Finish this UI/API and RBAC audit and obtain a green CI run for the final code head.
2. Reconcile the one main-only promotion merge commit into `develop`, then promote the audited `develop` head to `main`.
3. Return to the preserved PR #138 branch and extract only its remaining unique work. Do not merge PR #138 wholesale or reimplement work already present in `develop`.

## GitHub state at checkpoint

- Repository: `nabeel2323/scs-platform`
- Working branch: `develop`
- Audited code head: `cfd867246efc52b8e384f00ebc4400fa2f98b630`
- `main` head: `21757de1c6f3abda19683cb5c8b4755d12a3c253`
- Compare: `develop` is 20 commits ahead and 1 commit behind `main` (diverged). The main-only commit is the previous promotion merge; reconcile history after final CI, do not force-push.
- PR #138: closed, not merged.
- Preserved branch exists: `preservation/pr138-remediation-2026-11-25`.
- Open pull requests: none at the time checked.
- Other `automation/*pr138*` and `integration/pr138*` branches are historical working branches; do not delete as part of this audit.

## UI/API parity work implemented on develop

### Admin users and roles
- Role editor now consumes the full permission catalogue with permission IDs, keys, descriptions, and PLATFORM/TENANT scope.
- Role updates use permission IDs consistently with the API contract.
- Empty permission lists are accepted so administrators can clear a role completely.
- SUPER_ADMIN remains protected from permission editing.
- UI disables grants the actor does not hold and prevents platform-only permissions from being selected for tenant roles.
- Platform role classification includes FINANCE.
- API validates platform-role assignments for both user creation and membership assignment: actor must have role-write authority and every permission granted by the target role; merchants cannot assign platform roles; SUPER_ADMIN assignment remains restricted to a SUPER_ADMIN actor.
- UI role selectors disable platform roles that the actor cannot assign.
- Added canonical seed consistency tests for unique permissions, valid role grants, platform-role keys, and platform-only permission keys.
- Added DTO coverage for clearing a role's permissions.

### User visibility and organization boundaries
- User list scoping is applied in SQL before pagination and count calculation.
- Membership details in user-list responses are restricted to the actor's visible organizations.
- User detail responses filter memberships to visible organizations and return not-found when there is no shared organization for a non-platform actor.
- Platform actors retain the intended global user-management view.

### Merchant navigation and actions
- Added missing Shipping and Members navigation/route permission entries.
- Shipping write controls now follow the API's shipping-write permission.
- Store member-management controls now mirror the API's OWNER/ADMIN membership authorization; the UI helper also checks active membership status and platform bypass roles.
- Merchant import routes no longer expose a CSV workflow that calls nonexistent merchant-scoped import endpoints. They show an explicit unavailable state and link back to the catalogue. The import navigation item was removed.

## Confirmed API/UI gap still outstanding

Merchant-scoped import endpoints such as store import-job creation, history, processing, and error retrieval are not implemented in the API. The platform-admin catalog XLSX import workflow is a separate, implemented feature and is not a substitute. The merchant UI is now honest about this limitation; implementing merchant-scoped imports remains a separate backend feature.

The mobile API service contains old merchant import client methods, but no corresponding mobile import screen was found in the route/page inventory. Treat those methods as stale client surface until the API feature is implemented or the unused methods are removed.

## Permission propagation behavior to remember

Access tokens contain permission claims. Refresh recomputes permissions from the current database role assignments, but an already-issued access token can continue to carry its previous permissions until it expires (current access-token lifetime is 15 minutes). Role-permission changes therefore are not guaranteed to revoke access immediately. Track immediate permission-version/session invalidation as a separate security-hardening item; do not claim instantaneous revocation.

## CI state at checkpoint

- Earlier run `46660492152` was for the pre-final test head `b2aed402ea8f82d5319a976cf0264b33b39f5c03`.
- Lint/typecheck, mobile analysis/tests, API unit/coverage (325 passed, 6 skipped), API integration tests, migration full apply, boundary lint, OpenAPI contract/codegen, and application build passed.
- Web tests failed because the old merchant-import recovery tests still expected the unsupported merchant import wizard/history behavior. Those tests have been updated on the final code head.
- The final code head `cfd867246efc52b8e384f00ebc4400fa2f98b630` has a queued CI run `46662487675`; its workflow now includes the new admin role editor and role-assignment tests plus the relevant existing user/role permission tests.
- Do not merge to `main` until the final code-head CI run is green, including web/admin tests and container smoke tests.

## Data safety

No production or staging database was modified as part of this audit. No schema migration was introduced by these UI/RBAC changes.

## Next actions

1. Monitor CI run `46662487675` and fix any failures on `develop`.
2. Verify all required checks are green on the final source head.
3. Reconcile `main`'s one promotion merge commit into `develop` using a normal merge (no force push).
4. Promote the audited `develop` branch to `main`.
5. Compare `preservation/pr138-remediation-2026-11-25` against the now-current `develop`, identify only unique remaining changes, and selectively extract those changes.


## Follow-up verification — merchant cancellation parity correction (2026-12-01)

A deeper route-to-screen review found a concrete merchant cancellation contract mismatch that the initial parity summary had not closed:

- Both merchant order screens called the generic `POST /v1/orders/:id/status` transition with `CANCELLED`, but the API deliberately rejects cancellation through that endpoint.
- The dedicated `POST /v1/orders/:id/cancel` endpoint originally required only `orders:cancel`, while merchant users are authorized through `merchant:orders:write`. This made the merchant cancellation UI unusable even though the service supports merchant-owned order cancellation.
- The screens submitted free-form text although the service accepts only the locked cancellation reason codes and requires explanatory notes for `OTHER`.
- Both merchant screens' cancellable status lists omitted `PAYMENT_PENDING`, `PAYMENT_CONFIRMED`, and the B.5 addition `OUT_FOR_DELIVERY`.
- The actor resolver classified `MERCHANT_OWNER` and legacy `MERCHANT_MANAGER` as merchant actors but omitted the active `MERCHANT_STAFF` role, which would mislabel cancellation audit metadata.

Corrections now committed to `develop`:
- Dedicated cancellation endpoint accepts either `orders:cancel` or `merchant:orders:write` through the existing any-of permission guard; service-level order ownership/tenant checks remain authoritative.
- Merchant order list and detail screens now call the dedicated `cancelOrder` client helper, submit only valid reason codes, collect notes for `OTHER`, and expose the exact backend-cancellable status set including B.5.
- The client helper now supports optional cancellation notes.
- `MERCHANT_STAFF` now resolves to the MERCHANT audit actor type.
- Added controller metadata coverage for buyer/merchant permission alternatives and updated cancellation status/actor unit coverage.
- Updated the parity CSV: merchant import endpoints are explicitly MISSING (merchant screens show unavailable; admin XLSX import is ADMIN/SUPER_ADMIN-only), and cancellation is ALIGNED after the fix.

The source changes and updated parity documentation are on develop. A final exact-head CI run is pending; do not promote to main until it passes all mandatory gates. Main remains unchanged. PR #138 remains closed/unmerged and its preservation branch remains intact.

Remaining documented partial/deferred areas include web buyer-org invite/member surfaces, canonical dedup workflow depth, merchant offer analytics, driver web console (deferred), admin shipping-zone oversight, carrier credential/config write actions (B.6 visibility scope), mobile promotions, admin order intervention (undefined policy), and realtime E2E verification. Immediate permission revocation remains a separate security-hardening item because already-issued access tokens can retain old permission claims until expiry. Merchant-scoped import API remains a separate backend feature; no merchant CSV import is claimed complete.


## Read-only API authorization continuation — 2 January 2027

- Architecture review confirms `DatabaseService.withActorContext()` is an opt-in transaction wrapper. It sets transaction-local actor/role/org context, reuses only an identical nested actor and rejects actor switching. It does not enable RLS and is not globally installed.
- `TenantDatabaseContextInterceptor` is deliberately opt-in. It trusts only `request.user` populated by `JwtAuthGuard`, fails closed without actor identity, revalidates active organization membership inside the transaction, and awaits the entire handler observable inside the actor transaction. Its source comment explicitly limits coverage to reviewed controllers/methods; external provider/storage operations must scope their database phases separately.
- `JwtAuthGuard` verifies the JWT, Redis denylist and durable unrevoked/non-expired session row before attaching the user. `PermissionsGuard` enforces handler/class permission metadata; if no permission metadata exists it allows the already-authenticated request, so the route inventory must distinguish intentionally authenticated-only reads from accidentally unannotated routes.
- Sampled controller/service call paths (Orders, Payments, Shipping, Merchant and Admin) show the intended layered pattern: class/route JWT and permission guards, tenant interceptor where safe, plus service-level object checks. Examples: order rejection/cancellation without the interceptor explicitly establish a user actor context and call `assertOrderAccessible`; payment-proof upload is outside the interceptor due to storage I/O but uses short user-actor DB phases; shipping controller has a class-level tenant interceptor and store/org checks; admin routes have class-level JWT/permission guards and per-route permission metadata. This is a preliminary sample, not a complete endpoint or table authorization sign-off; inspect every route and service call chain.
- Important correction to the 1 December UI/API RBAC audit: current `AdminService.updateRolePermissions()` revokes active sessions for all active members of the changed role in the same transaction; `assignRole()` and role-membership removal also revoke the affected user's active sessions in their write transaction. Since `JwtAuthGuard` checks the durable session row on every request, the old statement that a changed role's old access-token permission claims can remain effective until token expiry is superseded for these admin mutation paths. Verify all remaining role/membership mutation paths and regression tests before generalizing this conclusion.
- No confirmed authorization defect was established in the sampled paths. Do not infer safety from this sample. Continue the table-to-route-to-service mapping, especially for any route without the tenant interceptor and any direct `DatabaseService.db` use that is not visibly inside a reviewed actor scope or followed by authoritative object/tenant checks.
- No source code, tests, schema, RLS, policies, grants, roles, default ACLs, staging data, Render settings, logs, providers, workers or deployments were changed during this source review.
- Exact next action: complete the read-only endpoint/service authorization matrix for identity/sessions, merchant/catalog, orders/payments/settlements, shipping/carrier credentials, returns/reconciliation and worker/system paths. For each database operation, record the JWT/permission gate, active membership check, object ownership predicate, actor context and transaction boundary. Only then propose focused tests/code changes for confirmed gaps. Keep RLS/grant changes separately gated.

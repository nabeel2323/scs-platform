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

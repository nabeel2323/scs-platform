# Product Studio media persistence follow-up — 5 December 2026

- Repository: `nabeel2323/scs-platform`; working base: `develop`.
- Confirmed CATA-010: Product Studio media persistence used the presentation URL even when an uploaded media item had a stable `storageKey`. Existing-media rows are identified by their stored URL/object key, so comparing a display URL against the storage key could fail to deduplicate a retry.
- Grouped remediation: `persistProductStudioMedia` now prefers `storageKey`, with `url` retained as fallback for externally linked media. A regression test covers deduplication of an already persisted uploaded object and persistence of a new uploaded object's storage key.
- This bounded change does not close CATA-005 through CATA-009. In particular, edit-mode media controls remain unwired, presign validation remains a server-side security gap, and product-creation idempotency remains unimplemented.
- Local test execution was unavailable because the shell environment could not resolve GitHub. Require exact-head CI before merging. Do not report staging deployment or database mutation from this source-only work.


## 6 December 2026 — CATA-006 secure upload implementation checkpoint
- CATA-005 is no longer pending: PR #209 merged to develop as `e2a1a19a2621f39b938ac2105a8c4234f11f935c` after 10/10 exact-head CI jobs passed.
- Active branch: `fix/catalog-media-upload-security-20261206`.
- Product Studio sends product ID and file size to a product-scoped presign endpoint. Server-side checks include product edit ownership under actor context, JPEG/PNG/WebP allowlist, 5 MB cap, exact Content-Length signature, random product+actor-scoped upload key, and filename-independent object paths.
- On media attach, API rejects keys outside the authenticated product+actor scope, verifies HEAD size and MIME, reads bytes and validates the JPEG/PNG/WebP signature, copies to canonical `products/{productId}/...`, inserts the DB row, then best-effort removes the temporary object. DB insert failures trigger canonical-object cleanup. HTTP(S) external media URLs remain supported; arbitrary object keys are rejected.
- Focused API tests cover upload-key scope, MIME signature verification, presign actor context, MIME/size policy and signed upload length. Full service-level storage lifecycle tests and exact-head CI remain required; CATA-006 is OPEN.
- Develop CI #47572852909 passed all 10 application gates. Release validation skipped deployment/database/health checks because the run did not receive the read-only-audit and RBAC-seed database URL secrets. Staging is configured; this is the specific workflow secret-delivery failure observed in that run. No deployment or database mutation is confirmed.

- Additional CATA-006 tests now exercise the API service's complete promotion path: successful metadata/signature verification and canonical-key persistence, cross-product rejection before storage access, MIME/signature mismatch rejection, and canonical object cleanup when the DB insert fails. Exact-head CI is still required.


## 6 December 2026 — CATA-006 merged
- PR #210 merged to develop as `9c2864a9fcec8bfcb4958f886a1a7fe28934f240` after exact-head CI run #47576219182 passed all 10 mandatory jobs. CATA-006 is CLOSED at source/CI level.
- Product-scoped presign, actor/product key scoping, JPEG/PNG/WebP metadata and signature verification, canonical object promotion, database attachment and cleanup paths are merged.
- Develop push CI #47577769540 is in progress. No staging deployment or database mutation is confirmed.

# Product Studio media persistence follow-up — 5 December 2026

- Repository: `nabeel2323/scs-platform`; working base: `develop`.
- Confirmed CATA-010: Product Studio media persistence used the presentation URL even when an uploaded media item had a stable `storageKey`. Existing-media rows are identified by their stored URL/object key, so comparing a display URL against the storage key could fail to deduplicate a retry.
- Grouped remediation: `persistProductStudioMedia` now prefers `storageKey`, with `url` retained as fallback for externally linked media. A regression test covers deduplication of an already persisted uploaded object and persistence of a new uploaded object's storage key.
- This bounded change does not close CATA-005 through CATA-009. In particular, edit-mode media controls remain unwired, presign validation remains a server-side security gap, and product-creation idempotency remains unimplemented.
- Local test execution was unavailable because the shell environment could not resolve GitHub. Require exact-head CI before merging. Do not report staging deployment or database mutation from this source-only work.

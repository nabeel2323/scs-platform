# Merchant Onboarding and Verification — Policy Decision Record

**Date:** 3 December 2026  
**Scope:** SCS Platform merchant registration, document uploads, verification review and onboarding recovery  
**Status:** Adopted engineering defaults for implementation; jurisdiction-specific legal requirements remain unapproved and must not be inferred.

## Decision principles

1. Prefer fail-closed security controls without inventing legal requirements.
2. Keep organization identity verification distinct from store verification.
3. Preserve audit history; do not silently delete business records or overwrite reviewed evidence.
4. Persist the minimum recovery metadata needed to resume; do not persist document bytes or sensitive form payloads as wizard drafts.
5. Keep administrative read access separate from review/decision authority.
6. Never mark a document safe, valid or approved solely because the client declared its MIME type or S3 HEAD metadata matches.

## REG-009 — Required-document policy

**Interim operating decision**
- Do not hard-code a universal mandatory-document list. Requirements vary by jurisdiction, legal form and business activity, and the repository contains no approved country/business-type matrix.
- Treat the currently supported document types (Commercial Registration, Tax Certificate, Bank Letter and National ID) as evidence categories, not universally mandatory items.
- Permit onboarding submission while the matrix is pending, but do not auto-approve based on submission or document presence.
- Require an authorized reviewer to assess the evidence for the specific merchant, record a decision and give actionable revision/rejection reasons. A missing item may trigger REVISION/REJECTED only when the reviewer can state the applicable requirement.
- Add a country × legal-form × business-activity matrix as a versioned product/compliance configuration before introducing automated blocking rules.
- Record jurisdiction, matrix version and reviewer rationale in the verification audit trail when the matrix is introduced.

**Implementation boundary:** the interim policy is a manual-review control, not a claim that the current document set satisfies any country's law. Product/compliance approval is still required for the actual matrix.

## REG-010 — Onboarding recovery and retention

**Adopted engineering defaults**
- Use server-side checkpoints for created resource IDs, current workflow stage, idempotency keys and timestamps only.
- Do not store document bytes, browser File objects, passwords, access tokens or full sensitive form payloads in draft storage.
- On refresh, reload organization/store/warehouse state from authorized APIs; require the user to reselect files that were not successfully finalized.
- Make create-store, create-warehouse and document-finalization operations idempotent using actor + organization + operation key. A retry returns the original result rather than creating a duplicate.
- Expire incomplete checkpoint metadata after **30 days**. Expiry removes only checkpoint/idempotency metadata; it must not delete an organization, store, warehouse, submitted document or verification record automatically.
- Provide an explicit user-visible resume/restart path and audit checkpoint expiry. Apply existing account and tenant authorization on every resume.

**Privacy boundary:** business records created before interruption remain governed by their own retention policy. The 30-day expiry is for onboarding checkpoint metadata only.

## REG-011 — Upload limits and content validation

**Adopted engineering defaults**
- Maximum file size: **10 MiB per document**, enforced by the API and storage finalization path, not only by the UI.
- Accepted declared types remain PDF, JPEG, PNG, legacy DOC and DOCX. Extension and declared MIME type are hints, not proof.
- Validate file signatures and parse each format with bounded resource use. DOCX is ZIP-based: enforce entry-count, expanded-size and compression-ratio limits to prevent archive bombs.
- Treat every new upload as quarantined/untrusted until format validation and malware scanning succeed.
- Use an internal, isolated antivirus scanning adapter (ClamAV is the initial recommended engine) with a versioned result, scan timestamp and failure state.
- Fail closed: scanner unavailable, timeout, unsupported format, malformed file or malware finding means the document cannot enter the approved/finalized evidence set. Keep a safe retry path and a reviewer-visible failure reason; do not silently bypass scanning.
- Do not automatically delete rejected evidence immediately. Keep quarantine cleanup and retention aligned with the security/legal retention schedule; never expose quarantine object keys to merchant downloads.

**Operational dependency:** ClamAV service deployment, resource limits, signatures update policy and alerting must be completed before enabling scan-required finalization in production.

## REG-019 — Admin read versus review permissions

**Adopted access contract**
- `admin:merchants:read` grants read-only access to merchant and verification queue/detail data.
- `merchant:verification:review` grants decision authority and is required for approve/reject/revision actions.
- A reviewer permission must not be required merely to list or inspect a queue. Conversely, read permission must never authorize a decision mutation.
- Read-only detail responses must not expose storage credentials or raw quarantine keys. Document downloads remain governed by their own explicit read/download permission and tenant scope.
- Keep the legacy `GET /v1/admin/verifications` alias behavior compatible during migration; align the canonical GET queue/detail routes with read access and keep POST review routes review-gated.
- The Admin UI shows queue/detail navigation to read users; decision controls are visible and actionable only to review users.

## REG-022 — Immutable upload lifecycle

**Adopted architecture**
1. Presign a short-lived PUT only to a random, per-attempt **staging/quarantine key**. The browser never receives a write URL for a final evidence key.
2. Finalization endpoint validates caller organization/store scope before storage metadata access, then verifies object size and declared metadata.
3. Stream the object through bounded format validation and malware scanning.
4. On success, server-side copy the validated bytes to a new random **final immutable key** that has never been exposed through a presigned PUT; create the database document row only against that final key.
5. Delete the staging object after successful finalization; on partial failure, leave it quarantined for bounded retry/cleanup.
6. Merchant downloads and Admin review read only finalized keys. Replacement creates a new document/version and preserves the old audit record; never overwrite a finalized key.
7. Keep presigned URLs capped at 900 seconds and enforce the 10 MiB cap in the finalization path.

**Compatibility gate:** verify copy semantics, metadata behavior, checksum behavior and delete consistency against each supported S3-compatible provider (AWS S3, MinIO and Backblaze B2) in automated integration tests before enabling the new path. Do not claim immutability until only server credentials can write final keys and no client-signed URL targets them.

## REG-024 — Organization-wide public eligibility

**Adopted security decision**
- Buyer-facing visibility and purchase eligibility require all four conditions: store status ACTIVE, store verificationStatus VERIFIED, owning organization isActive true, and organization verificationStatus VERIFIED.
- Apply the same gate to public store lists/details, product lists/details/search, buyer-facing offer lists/rankings, saved-supplier discovery and checkout.
- Enforce the eligibility check again inside the authoritative checkout transaction while locking the store/organization rows so a concurrent rejection/revision cannot race checkout.
- When organization verification becomes IN_REVIEW, REJECTED or SUSPENDED, all of its stores and offers become unavailable to buyers immediately. Preserve store, product, offer, order and audit records; do not cascade-delete or automatically rewrite store-level historical statuses.
- Submitting an additional store does not downgrade an already VERIFIED organization. A subsequent organization-level review decision is authoritative because organization legal documents are included in that review.

**Implementation status:** confirmed gap; buyer-facing read/search/offer/checkout gates require a coordinated source/test batch. Do not mark complete until all public surfaces and transactional checkout are covered.

## Rollout and acceptance

- Implement read/review permission separation and 10 MiB server-side size enforcement first, with unit/integration tests.
- Implement immutable staging → scan → finalization as a cohesive API/storage/UI change. Do not ship a half-pipeline that allows unscanned staging objects to appear as verified documents.
- Implement onboarding checkpoints with idempotent operations and a 30-day metadata TTL; never cascade-delete business records on checkpoint expiry.
- Add jurisdiction matrix configuration only after the actual matrix and its owner/versioning process are approved.
- All changes must pass exact-head mandatory CI. No production, provider, worker, storage-object or database mutation is authorized by this decision record.

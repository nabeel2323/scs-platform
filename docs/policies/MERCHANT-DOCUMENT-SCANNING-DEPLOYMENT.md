# Merchant document scanning deployment

## Security contract

New merchant evidence is uploaded only to a random quarantine key. The API checks object size and declared metadata, reads no more than 10 MiB into a bounded buffer, validates file signatures/structure, sends the bytes to ClamAV using INSTREAM, and only then copies to a server-generated final key. Only the final key is inserted into `business_documents`. The client never receives a write URL for a final key.

## Required API configuration

- `CLAMAV_HOST`: private DNS name or private IP of the ClamAV daemon.
- `CLAMAV_PORT`: TCP port, default 3310.
- `CLAMAV_VERSION`: exact deployed scanner/signature release identifier recorded with each finalized document.

All three values must be set. Missing configuration, scanner connection failure, timeout, malformed scanner response, or malware detection blocks finalization. Do not configure a public scanner endpoint or expose the daemon to the internet.

## Deployment gate

Before enabling merchant document finalization in a deployment:

1. Deploy a maintained ClamAV daemon in an isolated private network reachable from the API only.
2. Pin and record the engine image and signature database release; update signatures on a monitored schedule.
3. Apply CPU, memory, connection and request-time limits to the scanner service.
4. Verify clean-file, EICAR test-file, timeout, daemon-unavailable and oversized-stream cases in a non-production environment.
5. Verify the API records scanner engine/version, scan timestamp and SHA-256 on every finalized document.
6. Confirm quarantine keys are not downloadable by merchants or reviewers and final keys are never client-writable.
7. Test server-side copy and deletion semantics on AWS S3, MinIO and Backblaze B2 before enabling production traffic.

Existing business documents are not automatically reclassified or deleted by this change. A cleanup worker and retention policy for abandoned quarantine intents/objects remain separate required work; do not bulk-delete objects as part of rollout.


## Quarantine retention and cleanup

The cleanup worker is disabled by default. Enable it only after the security/legal owner approves a retention period and the deployment sets both `MERCHANT_DOCUMENT_CLEANUP_WORKER_ENABLED=true` and `MERCHANT_DOCUMENT_QUARANTINE_RETENTION_DAYS=<approved positive integer>`. The interval is configurable with `MERCHANT_DOCUMENT_CLEANUP_INTERVAL_MS`.

The worker claims stale intents with PostgreSQL `FOR UPDATE SKIP LOCKED` leases, checks that no business document references the final key, then idempotently deletes only the server-generated quarantine and unreferenced final keys. Failures use bounded exponential retry and become terminal after 12 attempts. It never deletes a referenced final document or any pre-existing legacy document object. Keep it disabled while the retention value is unapproved.

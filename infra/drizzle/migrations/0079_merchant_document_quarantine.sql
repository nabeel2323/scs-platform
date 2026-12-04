-- REG-011 / REG-022: quarantine upload intents and scan evidence.
-- Forward-only; existing document rows remain intact with NULL scan metadata.
ALTER TABLE business_documents ADD COLUMN IF NOT EXISTS content_sha256 CHAR(64), ADD COLUMN IF NOT EXISTS scan_engine VARCHAR(40), ADD COLUMN IF NOT EXISTS scan_version VARCHAR(100), ADD COLUMN IF NOT EXISTS scanned_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS business_document_upload_intents (
 id UUID PRIMARY KEY, org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 store_id UUID REFERENCES stores(id) ON DELETE CASCADE, uploaded_by UUID NOT NULL REFERENCES users(id),
 staging_key VARCHAR(512) NOT NULL UNIQUE, final_storage_key VARCHAR(512) NOT NULL UNIQUE,
 file_name VARCHAR(260) NOT NULL, mime_type VARCHAR(100) NOT NULL,
 file_size BIGINT NOT NULL CHECK(file_size>0 AND file_size<=10485760),
 status VARCHAR(20) NOT NULL DEFAULT 'UPLOADING' CHECK(status IN('UPLOADING','FINALIZING','FINALIZED','CLEANUP_PENDING','CLEANING','CLEANED','FAILED')),
 attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count>=0), lease_owner VARCHAR(160), lease_expires_at TIMESTAMPTZ,
 next_attempt_at TIMESTAMPTZ, cleaned_at TIMESTAMPTZ,
 document_id UUID REFERENCES business_documents(id) ON DELETE SET NULL, last_error_code VARCHAR(80),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT chk_business_document_upload_lease_pair CHECK ((lease_owner IS NULL) = (lease_expires_at IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_business_document_upload_intents_owner ON business_document_upload_intents(uploaded_by,org_id,status);
CREATE INDEX IF NOT EXISTS idx_business_document_upload_intents_recovery ON business_document_upload_intents(status,updated_at,next_attempt_at,lease_expires_at) WHERE status IN ('UPLOADING','FINALIZING','CLEANUP_PENDING','CLEANING');
COMMENT ON TABLE business_document_upload_intents IS 'Server-owned quarantine upload intents. Final keys are never presigned to clients.';

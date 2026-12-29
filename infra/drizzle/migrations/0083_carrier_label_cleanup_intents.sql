-- 0083: durable cleanup obligations for carrier label objects whose metadata insert failed.
-- The worker is registered but remains disabled unless explicitly enabled.
CREATE TABLE carrier_label_cleanup_intents (
  id UUID PRIMARY KEY,
  event_id UUID NOT NULL,
  shipment_id UUID NOT NULL REFERENCES shipments(id) ON DELETE RESTRICT,
  storage_bucket VARCHAR(120) NOT NULL,
  storage_key VARCHAR(500) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'CLEANING', 'CLEANUP_PENDING', 'CLEANED', 'COMMITTED', 'FAILED')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at TIMESTAMPTZ,
  lease_owner VARCHAR(120),
  lease_expires_at TIMESTAMPTZ,
  last_error_code VARCHAR(80),
  cleaned_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_carrier_label_cleanup_event UNIQUE (event_id)
);

CREATE INDEX idx_carrier_label_cleanup_due
  ON carrier_label_cleanup_intents (status, next_attempt_at, lease_expires_at, created_at);

COMMENT ON TABLE carrier_label_cleanup_intents IS
  'Durable, leased cleanup obligations for carrier label objects without committed shipment label metadata.';

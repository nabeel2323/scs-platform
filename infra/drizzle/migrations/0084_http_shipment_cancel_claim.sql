-- 0084: durable ownership for synchronous carrier shipment cancellation.
-- IN_PROGRESS/UNKNOWN are deliberately not automatically reclaimed: providers
-- do not expose a common idempotency contract for cancelShipment().
ALTER TABLE shipments
  ADD COLUMN IF NOT EXISTS shipment_cancel_status VARCHAR(24),
  ADD COLUMN IF NOT EXISTS shipment_cancel_attempted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS shipment_cancel_error TEXT,
  ADD COLUMN IF NOT EXISTS shipment_cancel_idempotency_key VARCHAR(120);

CREATE INDEX IF NOT EXISTS idx_shipments_shipment_cancel_pending
  ON shipments (shipment_cancel_status, shipment_cancel_attempted_at)
  WHERE shipment_cancel_status IN ('IN_PROGRESS', 'UNKNOWN');

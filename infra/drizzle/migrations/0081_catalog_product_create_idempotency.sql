-- 0081: durable actor/store-scoped product-create idempotency.
-- The claim is committed atomically with the product row by the authenticated
-- request transaction. It is not exposed through public API routes.
CREATE TABLE IF NOT EXISTS catalog_product_idempotency (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  idempotency_key VARCHAR(128) NOT NULL,
  request_fingerprint VARCHAR(64) NOT NULL,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_catalog_product_idempotency_actor_store_key
    UNIQUE (actor_id, store_id, idempotency_key),
  CONSTRAINT ck_catalog_product_idempotency_key
    CHECK (idempotency_key ~ '^[A-Za-z0-9._:-]{8,128}$'),
  CONSTRAINT ck_catalog_product_idempotency_fingerprint
    CHECK (request_fingerprint ~ '^[a-f0-9]{64}$')
);
CREATE INDEX IF NOT EXISTS idx_catalog_product_idempotency_product
  ON catalog_product_idempotency(product_id);

ALTER TABLE catalog_product_idempotency
  ADD COLUMN IF NOT EXISTS was_deduplicated BOOLEAN NOT NULL DEFAULT FALSE;

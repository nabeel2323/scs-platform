-- 0082: allow idempotent creation of platform-global Admin catalog products.
-- Merchant creates remain scoped to their store; Admin creates may have no store.
ALTER TABLE catalog_product_idempotency
  ALTER COLUMN store_id DROP NOT NULL;

ALTER TABLE catalog_product_idempotency
  DROP CONSTRAINT IF EXISTS uq_catalog_product_idempotency_actor_store_key;

ALTER TABLE catalog_product_idempotency
  ADD COLUMN IF NOT EXISTS store_scope_id UUID
  GENERATED ALWAYS AS (
    COALESCE(store_id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) STORED;

ALTER TABLE catalog_product_idempotency
  ADD CONSTRAINT uq_catalog_product_idempotency_actor_store_key
  UNIQUE (actor_id, store_scope_id, idempotency_key);

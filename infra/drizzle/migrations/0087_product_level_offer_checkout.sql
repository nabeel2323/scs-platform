-- 0087: Support product-level offers for products that intentionally have no variants.
-- Existing variant-backed rows are backfilled before product_id becomes mandatory.
ALTER TABLE cart_items ADD COLUMN product_id UUID;
UPDATE cart_items ci
SET product_id = pv.product_id
FROM product_variants pv
WHERE ci.variant_id = pv.id AND ci.product_id IS NULL;
ALTER TABLE cart_items ALTER COLUMN product_id SET NOT NULL;
ALTER TABLE cart_items ADD CONSTRAINT cart_items_product_id_fkey
  FOREIGN KEY (product_id) REFERENCES products(id);
ALTER TABLE cart_items ALTER COLUMN variant_id DROP NOT NULL;

ALTER TABLE order_items ADD COLUMN product_id UUID;
UPDATE order_items oi
SET product_id = pv.product_id
FROM product_variants pv
WHERE oi.variant_id = pv.id AND oi.product_id IS NULL;
ALTER TABLE order_items ALTER COLUMN product_id SET NOT NULL;
ALTER TABLE order_items ADD CONSTRAINT order_items_product_id_fkey
  FOREIGN KEY (product_id) REFERENCES products(id);
ALTER TABLE order_items ALTER COLUMN variant_id DROP NOT NULL;

-- Keep legacy SQL writers and historical fixtures compatible: before product_id
-- became explicit, variant-backed rows supplied only variant_id. Derive the
-- canonical product identity at the database boundary. Product-only rows must
-- still provide product_id explicitly because they have no variant to resolve.
CREATE OR REPLACE FUNCTION set_order_line_product_id_from_variant()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.product_id IS NULL AND NEW.variant_id IS NOT NULL THEN
    SELECT pv.product_id
      INTO NEW.product_id
      FROM product_variants AS pv
     WHERE pv.id = NEW.variant_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER cart_items_product_id_from_variant
  BEFORE INSERT OR UPDATE OF product_id, variant_id ON cart_items
  FOR EACH ROW
  EXECUTE FUNCTION set_order_line_product_id_from_variant();

CREATE TRIGGER order_items_product_id_from_variant
  BEFORE INSERT OR UPDATE OF product_id, variant_id ON order_items
  FOR EACH ROW
  EXECUTE FUNCTION set_order_line_product_id_from_variant();

CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_items_product_offer
  ON cart_items (cart_id, product_id, offer_id)
  WHERE variant_id IS NULL AND offer_id IS NOT NULL;

ALTER TABLE cart_items
  ADD CONSTRAINT cart_items_variant_or_product_offer_check
  CHECK (variant_id IS NOT NULL OR offer_id IS NOT NULL);

ALTER TABLE order_items
  ADD CONSTRAINT order_items_variant_or_product_offer_check
  CHECK (variant_id IS NOT NULL OR offer_id IS NOT NULL);

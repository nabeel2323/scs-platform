-- Keep platform/global category slugs unique at the schema boundary.
-- Catalog seeding relies on this partial index for its ON CONFLICT target;
-- index DDL belongs to the migration principal, not the catalog DML principal.
-- If duplicate global slugs exist, PostgreSQL aborts this migration transaction
-- with the duplicate key values; reconcile those rows before retrying migration 0078.
CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_platform_slug
  ON public.categories (slug)
  WHERE store_id IS NULL;

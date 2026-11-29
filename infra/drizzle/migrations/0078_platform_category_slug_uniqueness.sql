-- Keep platform/global category slugs unique at the schema boundary.
-- Catalog seeding relies on this partial index for its ON CONFLICT target;
-- index DDL belongs to the migration principal, not the catalog DML principal.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.categories
    WHERE store_id IS NULL
    GROUP BY slug
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot create uq_categories_platform_slug: duplicate platform category slugs exist; reconcile duplicates before retrying migration 0078.';
  END IF;
END;
$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_categories_platform_slug
  ON public.categories (slug)
  WHERE store_id IS NULL;

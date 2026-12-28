-- 0086: Arabic is the default for newly created users and direct inserts.
-- Existing locale values are intentionally preserved; no data backfill occurs.
ALTER TABLE users ALTER COLUMN locale SET DEFAULT 'ar';

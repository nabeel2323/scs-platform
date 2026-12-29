-- 0085: idempotent in-app notifications created from transactional outbox events.
-- NULL source_event_id preserves the existing direct-notification write path.
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS source_event_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_source_event_channel_uidx
  ON notifications (user_id, source_event_id, channel);

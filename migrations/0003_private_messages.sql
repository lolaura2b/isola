-- Isola Piste: optional recipient_id for 1-to-1 private messages (NULL = group chat)
-- 100% additive and backward-compatible with active sessions
ALTER TABLE ski_messages
  ADD COLUMN IF NOT EXISTS recipient_id TEXT;

CREATE INDEX IF NOT EXISTS idx_ski_messages_recipient
  ON ski_messages(session_code, recipient_id, created_at DESC);

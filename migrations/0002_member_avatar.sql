-- Isola Piste: optional skier avatar id (100% backward-compatible with active sessions)
ALTER TABLE ski_members
  ADD COLUMN IF NOT EXISTS avatar TEXT;

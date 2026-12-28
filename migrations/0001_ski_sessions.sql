-- Isola Piste V1: server-backed friend sessions, quick pings, and group chat
CREATE TABLE IF NOT EXISTS ski_sessions (
  code TEXT PRIMARY KEY,
  admin_member_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS ski_members (
  id TEXT PRIMARY KEY,
  session_code TEXT NOT NULL REFERENCES ski_sessions(code) ON DELETE CASCADE,
  token TEXT NOT NULL,
  name TEXT NOT NULL,
  color_index INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL DEFAULT 'member',
  lon DOUBLE PRECISION,
  lat DOUBLE PRECISION,
  speed DOUBLE PRECISION,
  heading DOUBLE PRECISION,
  accuracy DOUBLE PRECISION,
  seg_name TEXT,
  seg_kind TEXT,
  gps_active BOOLEAN NOT NULL DEFAULT FALSE,
  last_fix_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kicked BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_ski_members_session ON ski_members(session_code);

CREATE TABLE IF NOT EXISTS ski_pings (
  id TEXT PRIMARY KEY,
  session_code TEXT NOT NULL REFERENCES ski_sessions(code) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  member_name TEXT NOT NULL,
  color_index INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL,
  label TEXT NOT NULL,
  lon DOUBLE PRECISION,
  lat DOUBLE PRECISION,
  seg_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ski_pings_session_time ON ski_pings(session_code, created_at DESC);

CREATE TABLE IF NOT EXISTS ski_messages (
  id TEXT PRIMARY KEY,
  session_code TEXT NOT NULL REFERENCES ski_sessions(code) ON DELETE CASCADE,
  member_id TEXT NOT NULL,
  member_name TEXT NOT NULL,
  color_index INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ski_messages_session_time ON ski_messages(session_code, created_at DESC);

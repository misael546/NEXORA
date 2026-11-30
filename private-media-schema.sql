-- Private audio uploads for the authenticated NEXORA admin panel.
-- Run once in the existing nexora-content D1 database.
CREATE TABLE IF NOT EXISTS private_media (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL CHECK(content_type = 'audio/mpeg'),
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_private_media_created ON private_media(created_at DESC);

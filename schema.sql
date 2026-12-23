-- Schema Cloudflare D1 untuk Kastil Chess (Tahap 3)
-- Jalankan dengan: wrangler d1 execute <NAMA_DB> --file=./schema.sql

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_guest INTEGER NOT NULL DEFAULT 0,
  avatar_id TEXT NOT NULL DEFAULT 'golden-knight',
  elo INTEGER NOT NULL DEFAULT 800,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  auth_token TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_auth_token ON users(auth_token);
CREATE INDEX IF NOT EXISTS idx_users_leaderboard ON users(elo DESC, wins DESC);

CREATE TABLE IF NOT EXISTS campaign_progress (
  user_id TEXT PRIMARY KEY,
  unlocked_stage INTEGER NOT NULL DEFAULT 1,
  stage_stars TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

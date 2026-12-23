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

-- Tahap 4: Tabel Multiplayer Online (Room Code & Sinkronisasi Langkah)
CREATE TABLE IF NOT EXISTS rooms (
  room_code TEXT PRIMARY KEY,
  host_id TEXT NOT NULL,
  host_name TEXT NOT NULL,
  host_avatar TEXT NOT NULL DEFAULT 'golden-knight',
  host_elo INTEGER NOT NULL DEFAULT 800,
  guest_id TEXT,
  guest_name TEXT,
  guest_avatar TEXT,
  guest_elo INTEGER,
  host_color TEXT NOT NULL DEFAULT 'w',
  fen TEXT NOT NULL,
  pgn TEXT NOT NULL DEFAULT '',
  last_move_json TEXT,
  turn TEXT NOT NULL DEFAULT 'w',
  status TEXT NOT NULL DEFAULT 'waiting',
  winner TEXT,
  end_reason TEXT,
  move_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rooms_open ON rooms(status, updated_at DESC);


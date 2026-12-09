-- らくがきタイマー（アカウント不要・描いた絵がずっと残る共有ルーム）用スキーマ
-- Neon Postgres の SQL Editor または初期化スクリプトから実行できます（API初回アクセス時にも自動作成されます）。

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  code VARCHAR(12) NOT NULL UNIQUE,
  name VARCHAR(40) NOT NULL,
  description VARCHAR(100) NOT NULL DEFAULT '',
  ttl_hours INTEGER NOT NULL DEFAULT 24 CHECK (ttl_hours BETWEEN 1 AND 168),
  cover_color VARCHAR(32),
  cover_title VARCHAR(40),
  cover_style VARCHAR(24),
  cover_strokes JSONB,
  cover_updated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS cover_color VARCHAR(32);

ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS cover_title VARCHAR(40);

ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS cover_style VARCHAR(24);

ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS cover_strokes JSONB;

ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS cover_updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS drawing_pages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  author_name VARCHAR(24) NOT NULL,
  prompt_text VARCHAR(100) NOT NULL,
  strokes JSONB NOT NULL,
  stroke_count INTEGER NOT NULL DEFAULT 0,
  duration_sec INTEGER NOT NULL DEFAULT 20,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rooms_created_at
  ON rooms (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_drawing_pages_room_active
  ON drawing_pages (room_id, expires_at DESC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_drawing_pages_expires_at
  ON drawing_pages (expires_at);

CREATE INDEX IF NOT EXISTS idx_drawing_pages_room_created_id
  ON drawing_pages (room_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS page_reactions (
  id TEXT PRIMARY KEY,
  page_id TEXT NOT NULL REFERENCES drawing_pages(id) ON DELETE CASCADE,
  kind VARCHAR(16) NOT NULL CHECK (kind IN ('like', 'heart', 'laugh', 'cry', 'question', 'clap', 'free')),
  author_name VARCHAR(24) NOT NULL,
  strokes JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_page_reactions_page_created
  ON page_reactions (page_id, created_at ASC);

-- 過去ページは削除せず永続蓄積する運用へ移行済み（ttl_hours / expires_at は互換性のため保持）

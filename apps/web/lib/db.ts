import { DatabaseSync } from 'node:sqlite'
import path from 'path'

let _db: DatabaseSync | null = null

export function getDb(): DatabaseSync {
  if (_db) return _db

  const dbPath = process.env.DATABASE_PATH ?? path.join(process.cwd(), 'studybuddy.db')
  _db = new DatabaseSync(dbPath)

  _db.exec(`PRAGMA journal_mode = WAL`)
  _db.exec(`PRAGMA foreign_keys = ON`)

  _db.exec(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      user_id    TEXT PRIMARY KEY,
      content    TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id            TEXT PRIMARY KEY,
      user_id       TEXT NOT NULL,
      summary       TEXT NOT NULL,
      message_count INTEGER NOT NULL,
      created_at    TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS sessions_user_idx
      ON sessions (user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS user_settings (
      user_id       TEXT PRIMARY KEY,
      provider      TEXT NOT NULL DEFAULT 'hosted',
      encrypted_key TEXT NOT NULL DEFAULT '',
      model         TEXT NOT NULL DEFAULT '',
      updated_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id          TEXT PRIMARY KEY,
      user_id     TEXT NOT NULL,
      filename    TEXT NOT NULL,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS documents_user_idx
      ON documents (user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS doc_chunks (
      id          TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      user_id     TEXT NOT NULL,
      chunk_index INTEGER NOT NULL,
      content     TEXT NOT NULL,
      embedding   TEXT,
      created_at  TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS doc_chunks_user_idx ON doc_chunks (user_id);
    CREATE INDEX IF NOT EXISTS doc_chunks_doc_idx ON doc_chunks (document_id);

    CREATE TABLE IF NOT EXISTS goals (
      id           TEXT PRIMARY KEY,
      user_id      TEXT NOT NULL,
      title        TEXT NOT NULL,
      detail       TEXT NOT NULL DEFAULT '',
      due_date     TEXT,
      status       TEXT NOT NULL DEFAULT 'active',
      created_at   TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE INDEX IF NOT EXISTS goals_user_idx
      ON goals (user_id, status, due_date);

    CREATE TABLE IF NOT EXISTS research_plans (
      id         TEXT PRIMARY KEY,
      user_id    TEXT NOT NULL,
      horizon    TEXT NOT NULL,
      content    TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS research_plans_user_idx
      ON research_plans (user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS room_presence (
      room_code  TEXT NOT NULL,
      user_id    TEXT NOT NULL,
      display    TEXT NOT NULL,
      last_seen  TEXT NOT NULL,
      PRIMARY KEY (room_code, user_id)
    );

    CREATE INDEX IF NOT EXISTS room_presence_idx
      ON room_presence (room_code, last_seen);

    CREATE TABLE IF NOT EXISTS hosted_usage (
      user_id TEXT NOT NULL,
      day     TEXT NOT NULL,
      count   INTEGER NOT NULL,
      PRIMARY KEY (user_id, day)
    );

    -- One row per user who has ever subscribed. Free users have no row.
    CREATE TABLE IF NOT EXISTS user_plans (
      user_id                TEXT PRIMARY KEY,
      plan                   TEXT NOT NULL DEFAULT 'free',
      stripe_customer_id     TEXT,
      stripe_subscription_id TEXT,
      subscription_status    TEXT,
      updated_at             TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `)

  // Idempotent migration: persona column added in Phase 2.5
  const cols = _db
    .prepare(`PRAGMA table_info(user_settings)`)
    .all() as unknown as { name: string }[]
  if (!cols.some((c) => c.name === 'persona')) {
    _db.exec(`ALTER TABLE user_settings ADD COLUMN persona TEXT NOT NULL DEFAULT 'coach'`)
  }

  return _db
}

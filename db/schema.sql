-- HilcoHub schema. One model, separate per-person areas, shared visibility.
CREATE TABLE IF NOT EXISTS teams (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  color TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS people (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  role          TEXT NOT NULL,
  team          TEXT NOT NULL REFERENCES teams(id),
  color         TEXT NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS items (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  owner    TEXT NOT NULL REFERENCES people(id),
  title    TEXT NOT NULL,
  deal     TEXT NOT NULL,
  stage    TEXT NOT NULL,              -- Intake | Analysis | Review | Close
  status   TEXT NOT NULL,              -- on | risk | block | done
  updated  TEXT NOT NULL,
  blocker  TEXT DEFAULT '',
  next     TEXT DEFAULT '',
  note     TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_items_owner  ON items(owner);
CREATE INDEX IF NOT EXISTS idx_items_status ON items(status);

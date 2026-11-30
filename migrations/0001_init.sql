-- One row per record (task, habit, goal, sale, milestone, setting) per owner. The newest updated_at wins.
CREATE TABLE IF NOT EXISTS records (
  owner TEXT NOT NULL,
  t TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL,
  PRIMARY KEY (owner, t, id)
);
CREATE INDEX IF NOT EXISTS records_by_rev ON records (owner, rev);

-- running change number per owner, so each device downloads only what's new
CREATE TABLE IF NOT EXISTS counters (
  owner TEXT PRIMARY KEY,
  rev INTEGER NOT NULL
);

-- Passkeys (Face ID / fingerprint / Windows Hello) registered with your setup code. One row per device.
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT,
  name TEXT,
  created_at INTEGER NOT NULL,
  last_used INTEGER
);

-- short-lived sign-in challenges
CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  kind TEXT NOT NULL,
  expires INTEGER NOT NULL
);

-- wrong setup-code attempts, to slow down guessing
CREATE TABLE IF NOT EXISTS attempts (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

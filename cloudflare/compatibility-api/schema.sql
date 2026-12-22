CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL,
  approved_at TEXT
);

CREATE INDEX IF NOT EXISTS reports_status_approved_at
  ON reports (status, approved_at DESC);

CREATE TABLE IF NOT EXISTS intake_rate (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  minute INTEGER NOT NULL,
  count INTEGER NOT NULL
);

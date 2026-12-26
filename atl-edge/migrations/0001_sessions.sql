CREATE TABLE IF NOT EXISTS owner_sessions (
  token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS login_reservations (
  attempt TEXT PRIMARY KEY, started_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS login_traffic (
  attempt TEXT PRIMARY KEY, client_hash TEXT NOT NULL, started_at INTEGER NOT NULL
);

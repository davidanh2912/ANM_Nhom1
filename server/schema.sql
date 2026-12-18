PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA synchronous=FULL;
PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY,
 email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 salt TEXT NOT NULL, verifier TEXT NOT NULL,
 kdf_salt TEXT NOT NULL, wrapped TEXT NOT NULL CHECK(json_valid(wrapped)),
 generation INTEGER NOT NULL DEFAULT 1 CHECK(generation > 0)
) STRICT;
CREATE TABLE IF NOT EXISTS vault_items (
 user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0),
 box TEXT NOT NULL CHECK(json_valid(box)),
 PRIMARY KEY(user_id,id)
) STRICT;
CREATE TABLE IF NOT EXISTS two_factor_auth (
 user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 secret TEXT NOT NULL, last_step INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS recovery_codes (
 user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 digest TEXT NOT NULL, PRIMARY KEY(user_id,digest)
) STRICT;
CREATE TABLE IF NOT EXISTS challenges (
 digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('login','enroll','recover')),
 pending TEXT, expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS challenge_owner ON challenges(user_id);
CREATE INDEX IF NOT EXISTS challenge_expiry ON challenges(expires);
CREATE TABLE IF NOT EXISTS sessions (
 id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 device TEXT NOT NULL, created INTEGER NOT NULL,
 access TEXT NOT NULL UNIQUE, access_until INTEGER NOT NULL,
 refresh TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS session_owner ON sessions(user_id,created);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS spent_refresh (
 digest TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions ON DELETE CASCADE
) STRICT;
CREATE INDEX IF NOT EXISTS spent_family ON spent_refresh(session_id);
CREATE TABLE IF NOT EXISTS audit_logs (
 id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
 event TEXT NOT NULL, time INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS audit_recent ON audit_logs(user_id,id DESC);
CREATE TABLE IF NOT EXISTS limits (
 bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS limit_expiry ON limits(expires);

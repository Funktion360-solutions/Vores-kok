-- F1.09: opaque app sessions, after 001 identity schema.
-- Only hashes of high entropy session tokens persist. UTC time from server.
CREATE TABLE app_sessions (
  token_hash BINARY(32) PRIMARY KEY,
  issuer VARBINARY(1024) NOT NULL,
  subject VARBINARY(1024) NOT NULL,
  user_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at DATETIME(6) NOT NULL,
  expires_at DATETIME(6) NOT NULL,
  revoked_at DATETIME(6) NULL,
  INDEX idx_session_expiry(expires_at),
  INDEX idx_session_user(user_id,expires_at),
  FOREIGN KEY(issuer,subject) REFERENCES identity_links(issuer,subject) ON DELETE CASCADE,
  FOREIGN KEY(user_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CHECK (expires_at > created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- omnix-migration: phase=expand transactional=true
-- One-time password resets the operator issues (cloud hosting plan 5.7, CH-9).
-- Like an invite, the token is redeemed before its user is signed in, so the row
-- holds only the token's SHA-256 digest; using it sets a new password and signs
-- the account's other sessions out.
CREATE TABLE IF NOT EXISTS omnix_auth_password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES omnix_users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_omnix_auth_password_resets_user
    ON omnix_auth_password_resets (user_id, expires_at);
COMMENT ON TABLE omnix_auth_password_resets IS
    'omnix:tenant-exempt: redeemed before sign-in, by a link the operator issued';

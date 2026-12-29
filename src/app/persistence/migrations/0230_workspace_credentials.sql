-- omnix-migration: phase=expand transactional=true
-- Each workspace's own credentials on a shared server (cloud hosting plan, step 1,
-- docs/roadmap/CLOUD_HOSTING_PLAN_2026-12-17.md). Only the cloud profile writes
-- here; a local installation keeps its keys in the OS-protected store.
--
-- A value is AES-GCM ciphertext under the server's OMNIX_SECRET_KEY, which never
-- enters the database; key_id names the key that sealed it, so the key can be
-- rotated. The ciphertext is bound to its workspace and name, so a row copied to
-- another workspace does not open.

CREATE TABLE IF NOT EXISTS omnix_workspace_secrets (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (name ~ '^[a-z][a-z0-9_]*:[a-z0-9_]+$'),
    key_id TEXT NOT NULL,
    nonce BYTEA NOT NULL CHECK (octet_length(nonce) = 12),
    ciphertext BYTEA NOT NULL,
    updated_by TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, name)
);
COMMENT ON TABLE omnix_workspace_secrets IS 'Each workspace''s own credentials, sealed with the server key (cloud profile)';

-- Row-level security, the same policy as 0106_row_level_security.sql.
ALTER TABLE omnix_workspace_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_workspace_secrets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_workspace_secrets
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

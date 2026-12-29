-- omnix-migration: phase=expand transactional=true
-- The layers of a version: its vocals, drums, bass and everything else, each as long as the song. They are made from
-- the version's own sound and can be made again, so a backup leaves them out.
CREATE TABLE IF NOT EXISTS omnix_music_layers (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    version_id TEXT NOT NULL REFERENCES omnix_music_versions(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('vocals', 'drums', 'bass', 'other')),
    audio_asset_id TEXT NOT NULL,
    audio_bytes BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (version_id, kind)
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_layers_workspace ON omnix_music_layers (workspace_id);

ALTER TABLE omnix_music_layers ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_layers FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_layers
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

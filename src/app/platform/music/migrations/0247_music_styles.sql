-- omnix-migration: phase=expand transactional=true
-- Styles learnt from the owner's own songs, and the confirmation for each recording a style was learnt from. The right
-- to use a recording in Music isn't the right to teach a model with it, so these aren't the rights records of uploads.
CREATE TABLE IF NOT EXISTS omnix_music_styles (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    form_key TEXT NOT NULL,
    name TEXT NOT NULL,
    engine_id TEXT NOT NULL,
    engine JSONB NOT NULL DEFAULT '{}'::jsonb,
    rounds INTEGER NOT NULL CHECK (rounds > 0),
    seed BIGINT NOT NULL,
    state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'making', 'ready', 'failed')),
    stage TEXT NOT NULL DEFAULT '',
    progress REAL NOT NULL DEFAULT 0,
    error_code TEXT NOT NULL DEFAULT '',
    error_message TEXT NOT NULL DEFAULT '',
    job_id TEXT NOT NULL DEFAULT '',
    asset_id TEXT,
    byte_size BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMPTZ,
    UNIQUE (workspace_id, form_key)
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_styles_workspace ON omnix_music_styles (workspace_id, created_at DESC, id);

-- version_id is empty once the version is gone; the confirmation stays as long as the style does.
CREATE TABLE IF NOT EXISTS omnix_music_style_songs (
    style_id TEXT NOT NULL REFERENCES omnix_music_styles(id) ON DELETE CASCADE,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    place INTEGER NOT NULL,
    version_id TEXT REFERENCES omnix_music_versions(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    caption TEXT NOT NULL,
    confirmed_by TEXT NOT NULL,
    confirmed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    wording TEXT NOT NULL,
    PRIMARY KEY (style_id, place)
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_style_songs_version ON omnix_music_style_songs (version_id);
CREATE INDEX IF NOT EXISTS idx_omnix_music_style_songs_workspace ON omnix_music_style_songs (workspace_id);

ALTER TABLE omnix_music_styles ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_styles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_styles
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

ALTER TABLE omnix_music_style_songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_style_songs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_style_songs
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

-- omnix-migration: phase=expand transactional=true
-- Music: songs with their versions, the requests and takes they came from, and the rights records of uploads
-- (docs/architecture/OMNIX_MUSIC_STUDIO_ROADMAP.md, section 8). Positions and lengths are samples at 48 kHz.

CREATE TABLE IF NOT EXISTS omnix_music_projects (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_projects_workspace ON omnix_music_projects (workspace_id, created_at, id);

CREATE TABLE IF NOT EXISTS omnix_music_songs (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES omnix_music_projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    current_version_id TEXT,
    favourite BOOLEAN NOT NULL DEFAULT FALSE,
    binned_at TIMESTAMPTZ,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_songs_workspace ON omnix_music_songs (workspace_id, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS idx_omnix_music_songs_project ON omnix_music_songs (project_id);

-- Who confirmed the rights to an uploaded recording. It stays as long as a version made from the upload does.
CREATE TABLE IF NOT EXISTS omnix_music_rights (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    confirmed_by TEXT NOT NULL,
    confirmed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    wording TEXT NOT NULL,
    covers JSONB NOT NULL DEFAULT '[]'::jsonb,
    file_name TEXT NOT NULL DEFAULT '',
    file_sha256 TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_rights_workspace ON omnix_music_rights (workspace_id, confirmed_at, id);

-- One request to make, edit or read music. form_key makes a double click one request.
CREATE TABLE IF NOT EXISTS omnix_music_requests (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    form_key TEXT NOT NULL,
    operation TEXT NOT NULL,
    song_id TEXT REFERENCES omnix_music_songs(id) ON DELETE CASCADE,
    source_version_id TEXT,
    project_id TEXT REFERENCES omnix_music_projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL DEFAULT '',
    inputs JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (workspace_id, form_key)
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_requests_workspace ON omnix_music_requests (workspace_id, created_at DESC, id);
CREATE INDEX IF NOT EXISTS idx_omnix_music_requests_song ON omnix_music_requests (song_id);

CREATE TABLE IF NOT EXISTS omnix_music_takes (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL REFERENCES omnix_music_requests(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    seed BIGINT NOT NULL,
    job_id TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'waiting'
        CHECK (state IN ('waiting', 'making', 'ready', 'failed', 'cancelled', 'expired')),
    stage TEXT NOT NULL DEFAULT '',
    progress DOUBLE PRECISION NOT NULL DEFAULT 0,
    error_code TEXT NOT NULL DEFAULT '',
    error_message TEXT NOT NULL DEFAULT '',
    audio_asset_id TEXT,
    audio_bytes BIGINT NOT NULL DEFAULT 0,
    length_samples BIGINT NOT NULL DEFAULT 0,
    peaks JSONB NOT NULL DEFAULT '{}'::jsonb,
    result JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMPTZ,
    UNIQUE (request_id, number)
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_takes_workspace ON omnix_music_takes (workspace_id, state, created_at, id);

-- A version never changes after it is made, except for its label. deleted_at marks one whose audio was
-- deleted while later versions still point to it.
CREATE TABLE IF NOT EXISTS omnix_music_versions (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    song_id TEXT NOT NULL REFERENCES omnix_music_songs(id) ON DELETE CASCADE,
    parent_version_id TEXT REFERENCES omnix_music_versions(id) ON DELETE SET NULL,
    number INTEGER NOT NULL,
    kind TEXT NOT NULL
        CHECK (kind IN ('create', 'redo', 'continue', 'intro', 'cover', 'trim', 'upload', 'layer', 'mix')),
    label TEXT NOT NULL DEFAULT '',
    style TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT '',
    instrumental BOOLEAN NOT NULL DEFAULT FALSE,
    lyrics JSONB NOT NULL DEFAULT '[]'::jsonb,
    tempo DOUBLE PRECISION,
    musical_key TEXT NOT NULL DEFAULT '',
    time_signature TEXT NOT NULL DEFAULT '',
    length_samples BIGINT NOT NULL,
    audio_asset_id TEXT,
    audio_bytes BIGINT NOT NULL DEFAULT 0,
    peaks JSONB NOT NULL DEFAULT '{}'::jsonb,
    take_id TEXT UNIQUE REFERENCES omnix_music_takes(id) ON DELETE SET NULL,
    request JSONB NOT NULL DEFAULT '{}'::jsonb,
    engine JSONB NOT NULL DEFAULT '{}'::jsonb,
    seed BIGINT,
    rights_id TEXT REFERENCES omnix_music_rights(id),
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (song_id, number)
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_versions_workspace ON omnix_music_versions (workspace_id, created_at, id);
CREATE INDEX IF NOT EXISTS idx_omnix_music_versions_parent ON omnix_music_versions (parent_version_id);
CREATE INDEX IF NOT EXISTS idx_omnix_music_versions_rights ON omnix_music_versions (rights_id);

CREATE TABLE IF NOT EXISTS omnix_music_regions (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    version_id TEXT NOT NULL REFERENCES omnix_music_versions(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    start_sample BIGINT NOT NULL CHECK (start_sample >= 0),
    end_sample BIGINT NOT NULL,
    source TEXT NOT NULL DEFAULT 'hand' CHECK (source IN ('hand', 'suggested', 'confirmed')),
    confidence DOUBLE PRECISION,
    CHECK (end_sample > start_sample)
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_regions_version ON omnix_music_regions (version_id, start_sample);
CREATE INDEX IF NOT EXISTS idx_omnix_music_regions_workspace ON omnix_music_regions (workspace_id);

-- Files a person asked for: an export of one version, a project backup, or a backup being restored.
CREATE TABLE IF NOT EXISTS omnix_music_exports (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('export', 'backup', 'restore')),
    form_key TEXT NOT NULL,
    version_id TEXT REFERENCES omnix_music_versions(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES omnix_music_projects(id) ON DELETE CASCADE,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    job_id TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'making', 'ready', 'failed')),
    error_message TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL DEFAULT '',
    asset_id TEXT,
    byte_size BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (workspace_id, form_key)
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_exports_workspace ON omnix_music_exports (workspace_id, created_at, id);

-- Audio nothing refers to any more. The row is written in the transaction that lets the audio go; the file is
-- removed after it, at once or by the retention worker.
CREATE TABLE IF NOT EXISTS omnix_music_discards (
    asset_id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_omnix_music_discards_workspace ON omnix_music_discards (workspace_id, created_at);

-- Row-level security, the same policy as 0106_row_level_security.sql.
ALTER TABLE omnix_music_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_projects FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_projects
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_music_songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_songs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_songs
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_music_rights ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_rights FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_rights
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_music_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_requests
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_music_takes ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_takes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_takes
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_music_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_versions
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_music_regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_regions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_regions
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_music_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_exports FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_exports
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_music_discards ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_music_discards FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON omnix_music_discards
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

-- Takes nobody kept go after 30 days (Q-M4), exported files after 7; discarded audio is removed on the next run.
INSERT INTO omnix_retention_policies (record_type, retention_days, terminal_only, enabled, metadata)
VALUES ('music_unkept_takes', 30, FALSE, TRUE, '{}'::jsonb),
       ('music_exports', 7, FALSE, TRUE, '{}'::jsonb),
       ('music_discarded_audio', 1, FALSE, TRUE, '{}'::jsonb)
ON CONFLICT DO NOTHING;

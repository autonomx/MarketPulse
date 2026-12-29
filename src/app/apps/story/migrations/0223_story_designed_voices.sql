-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-153..Q-160 (docs/rpg/design/designed-voices.md), the Storyteller's half: a character's own voice (or
-- the narrator's), made by Voice Studio's design engine from a description the chat model writes, is the project's
-- (in the Storyteller the project plays the world's part, Q-155). The columns and their life are the RPG's
-- (omnix_rpg_world_voices, 0222): queued, describing, described, designing, then ready or failed; ``voice_id`` is the
-- voice heard now and ``previous_voice_id`` the one taken off the castable list once a new one is ready.
-- ``source_id`` says what asked for it: a button (the writer) or the automatic setting.
-- The descriptions are the current voice's. A voice made again may carry the user's ``directions``, kept for the next
-- time (Q-161); the model's new descriptions wait as ``pending_*`` until their voice is ready, and the current ones
-- then become ``previous_*`` with ``previous_voice_id``, so the user can go back to the previous voice (Q-162).
CREATE TABLE IF NOT EXISTS omnix_story_designed_voices (
    workspace_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    speaker_id TEXT NOT NULL CHECK (length(speaker_id) BETWEEN 1 AND 200),
    status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'describing', 'described', 'designing', 'ready', 'failed')),
    source_id TEXT NOT NULL DEFAULT '' CHECK (length(source_id) <= 300),
    name TEXT NOT NULL DEFAULT '' CHECK (length(name) <= 200),
    design_description TEXT NOT NULL DEFAULT '' CHECK (length(design_description) <= 600),
    casting_description TEXT NOT NULL DEFAULT '' CHECK (length(casting_description) <= 200),
    inferred BOOLEAN NOT NULL DEFAULT FALSE,
    voice_id TEXT NOT NULL DEFAULT '' CHECK (length(voice_id) <= 200),
    voice_revision TEXT NOT NULL DEFAULT '' CHECK (length(voice_revision) <= 64),
    previous_voice_id TEXT NOT NULL DEFAULT '' CHECK (length(previous_voice_id) <= 200),
    error TEXT NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    directions TEXT NOT NULL DEFAULT '' CHECK (length(directions) <= 300),
    pending_design_description TEXT NOT NULL DEFAULT '' CHECK (length(pending_design_description) <= 600),
    pending_casting_description TEXT NOT NULL DEFAULT '' CHECK (length(pending_casting_description) <= 200),
    pending_inferred BOOLEAN NOT NULL DEFAULT FALSE,
    previous_design_description TEXT NOT NULL DEFAULT '' CHECK (length(previous_design_description) <= 600),
    previous_casting_description TEXT NOT NULL DEFAULT '' CHECK (length(previous_casting_description) <= 200),
    previous_inferred BOOLEAN NOT NULL DEFAULT FALSE,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    claim TEXT NOT NULL DEFAULT '' CHECK (length(claim) <= 200),
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, project_id, speaker_id),
    FOREIGN KEY (workspace_id, project_id) REFERENCES omnix_story_projects (workspace_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS omnix_story_designed_voices_waiting
    ON omnix_story_designed_voices (workspace_id, project_id, status)
    WHERE status IN ('queued', 'describing', 'described', 'designing');

-- Whether a project's characters are given voices as they join its cast (Q-159). No row: on, the default.
CREATE TABLE IF NOT EXISTS omnix_story_voice_design_settings (
    workspace_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    automatic BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, project_id),
    FOREIGN KEY (workspace_id, project_id) REFERENCES omnix_story_projects (workspace_id, id) ON DELETE CASCADE
);

-- A project's cast may now hold the character's designed voice: above an automatic one, below the writer's own
-- choice (Q-158).
ALTER TABLE omnix_story_voice_cast DROP CONSTRAINT IF EXISTS omnix_story_voice_cast_chosen_by_check;
ALTER TABLE omnix_story_voice_cast ADD CONSTRAINT omnix_story_voice_cast_chosen_by_check
    CHECK (chosen_by IN ('auto', 'designed', 'writer'));

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_story_designed_voices ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_story_designed_voices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_story_designed_voices;
CREATE POLICY tenant_isolation ON omnix_story_designed_voices
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

ALTER TABLE omnix_story_voice_design_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_story_voice_design_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_story_voice_design_settings;
CREATE POLICY tenant_isolation ON omnix_story_voice_design_settings
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

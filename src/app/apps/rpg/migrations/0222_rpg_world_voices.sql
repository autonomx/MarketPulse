-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-153..Q-160 (docs/rpg/design/designed-voices.md): a person's own voice (or the narrator's), made by Voice
-- Studio's design engine from a description the chat model writes, is the world's: one per world and speaker on this
-- install, heard in every campaign of the world, kept here outside any campaign document (presentation, like the cast,
-- 0190; never exported with the world, Q-160). A row is queued (asked for), describing (the model writes it),
-- described, designing (the engine renders it), then ready, or failed. ``voice_id`` is the voice heard now: a voice
-- asked for again keeps the old one until the new one is ready, and ``previous_voice_id`` is taken off the castable
-- list then.
-- ``source_campaign_id`` is the campaign whose document holds the person's description.
-- The descriptions are the current voice's. A voice made again may carry the user's ``directions``, kept for the next
-- time (Q-161); the model's new descriptions wait as ``pending_*`` until their voice is ready, and the current ones
-- then become ``previous_*`` with ``previous_voice_id``, so the user can go back to the previous voice (Q-162).
CREATE TABLE IF NOT EXISTS omnix_rpg_world_voices (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    world_id TEXT NOT NULL,
    speaker_id TEXT NOT NULL CHECK (length(speaker_id) BETWEEN 1 AND 300),
    status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'describing', 'described', 'designing', 'ready', 'failed')),
    source_campaign_id TEXT NOT NULL DEFAULT '' CHECK (length(source_campaign_id) <= 300),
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
    PRIMARY KEY (workspace_id, world_id, speaker_id),
    FOREIGN KEY (workspace_id, world_id) REFERENCES omnix_rpg_worlds(workspace_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS omnix_rpg_world_voices_waiting
    ON omnix_rpg_world_voices (workspace_id, world_id, status)
    WHERE status IN ('queued', 'describing', 'described', 'designing');

-- Whether a world's people are given voices as they are met (Q-159). No row: on, the default.
CREATE TABLE IF NOT EXISTS omnix_rpg_world_voice_settings (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    world_id TEXT NOT NULL,
    automatic BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, world_id),
    FOREIGN KEY (workspace_id, world_id) REFERENCES omnix_rpg_worlds(workspace_id, id) ON DELETE CASCADE
);

-- A campaign's cast may now hold the world's voice for a speaker: above the author's and an automatic one, below the
-- player's own choice (Q-158).
ALTER TABLE omnix_rpg_voice_cast DROP CONSTRAINT IF EXISTS omnix_rpg_voice_cast_chosen_by_check;
ALTER TABLE omnix_rpg_voice_cast ADD CONSTRAINT omnix_rpg_voice_cast_chosen_by_check
    CHECK (chosen_by IN ('auto', 'author', 'world', 'player'));

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_world_voices ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_world_voices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_world_voices;
CREATE POLICY tenant_isolation ON omnix_rpg_world_voices
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

ALTER TABLE omnix_rpg_world_voice_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_world_voice_settings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_world_voice_settings;
CREATE POLICY tenant_isolation ON omnix_rpg_world_voice_settings
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

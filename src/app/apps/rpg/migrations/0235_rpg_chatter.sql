-- omnix-migration: phase=expand transactional=true
-- Chatter: small talk people near the hero have in real time (docs/rpg/design/npc-chatter.md, sections 8 and 10).
-- Neither table is the campaign's state: a conversation changes nothing, and the campaign document never knows of one.
--
-- omnix_rpg_chatter has one row for each attempt, numbered by its claim: who talked, what came of it, the lines if they
-- passed, and what the model call used. An undo empties the lines and keeps the counts, or undoing would refill a
-- guest's hour. The last 40 with lines are kept, the others for an hour.
CREATE TABLE IF NOT EXISTS omnix_rpg_chatter (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    claim BIGINT NOT NULL CHECK (claim > 0),
    user_id TEXT NOT NULL DEFAULT '' CHECK (length(user_id) <= 200),
    revision BIGINT NOT NULL CHECK (revision >= 0),
    place_id TEXT NOT NULL DEFAULT '' CHECK (length(place_id) <= 300),
    speakers_jsonb JSONB NOT NULL DEFAULT '[]'::jsonb,
    subject TEXT NOT NULL DEFAULT '' CHECK (length(subject) <= 60),
    about TEXT NOT NULL DEFAULT '' CHECK (length(about) <= 300),
    thread SMALLINT NOT NULL DEFAULT 1 CHECK (thread BETWEEN 1 AND 20),
    outcome TEXT NOT NULL DEFAULT 'writing'
        CHECK (outcome IN ('writing', 'written', 'refused', 'stopped', 'stale', 'failed', 'busy', 'undone')),
    detail TEXT NOT NULL DEFAULT '' CHECK (length(detail) <= 300),
    lines_jsonb JSONB,
    called_at TIMESTAMPTZ,
    prompt_tokens INTEGER NOT NULL DEFAULT 0 CHECK (prompt_tokens >= 0),
    completion_tokens INTEGER NOT NULL DEFAULT 0 CHECK (completion_tokens >= 0),
    tokens_estimated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, campaign_id, claim)
);
CREATE INDEX IF NOT EXISTS omnix_rpg_chatter_called_by_user
    ON omnix_rpg_chatter (workspace_id, user_id, called_at) WHERE called_at IS NOT NULL;

-- One row for each campaign: the claim (one conversation at a time, whichever tab or server process asks), which pairs
-- are resting, and the failures in a row, which make it wait longer.
CREATE TABLE IF NOT EXISTS omnix_rpg_chatter_state (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    claim BIGINT NOT NULL DEFAULT 0 CHECK (claim >= 0),
    claimed_at TIMESTAMPTZ,
    running BOOLEAN NOT NULL DEFAULT FALSE,
    pairs_jsonb JSONB NOT NULL DEFAULT '{}'::jsonb,
    failures SMALLINT NOT NULL DEFAULT 0 CHECK (failures >= 0),
    failed_at TIMESTAMPTZ,
    failure TEXT NOT NULL DEFAULT '' CHECK (length(failure) <= 60),
    PRIMARY KEY (workspace_id, campaign_id)
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_chatter ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_chatter FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_chatter;
CREATE POLICY tenant_isolation ON omnix_rpg_chatter
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');
ALTER TABLE omnix_rpg_chatter_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_chatter_state FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_chatter_state;
CREATE POLICY tenant_isolation ON omnix_rpg_chatter_state
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

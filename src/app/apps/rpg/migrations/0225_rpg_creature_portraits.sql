-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-201 (docs/rpg/design/enemies.md, 13): a creature the game master designed gets a portrait, drawn by
-- code from a shape description the design model writes from the creature's public words, the first time the
-- bestiary shows it. A portrait is presentation, not the game's state: it is kept here, outside the campaign
-- document, so it changes no turn and touches no replay. A designed creature is the campaign's own (Q-194), so its
-- portrait is too (scope 'campaign:{id}', rows go with the campaign). One row per creature: pending while the model
-- works (claimed_at says since when, so a claim a stopped process left is taken again), then ready or failed.
CREATE TABLE IF NOT EXISTS omnix_rpg_creature_portraits (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    scope TEXT NOT NULL CHECK (scope ~ '^campaign:.{1,200}$'),
    definition_id TEXT NOT NULL CHECK (length(definition_id) BETWEEN 1 AND 300),
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed')),
    portrait JSONB NOT NULL DEFAULT '{}'::jsonb,
    error TEXT NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    model TEXT NOT NULL DEFAULT '' CHECK (length(model) <= 200),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, scope, definition_id)
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_creature_portraits ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_creature_portraits FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_creature_portraits;
CREATE POLICY tenant_isolation ON omnix_rpg_creature_portraits
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-26/Q-27 (docs/rpg/design/population.md): a town's people (or a city district's), made by the model
-- the first time a hero arrives and checked by code, are the world's: made once per world and unit on this install,
-- kept here outside any campaign document (never exported with the world), and copied into each campaign by a turn.
-- One row per world and unit: pending while the model works (claimed_at says since when, so a claim a stopped process
-- left is taken again; 'waiting' lists the campaigns that arrived meanwhile, each to be given the people when they
-- are ready), then ready with the package, or failed (tried again on a later arrival, after a back-off).
CREATE TABLE IF NOT EXISTS omnix_rpg_world_population (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    world_id TEXT NOT NULL,
    unit_id TEXT NOT NULL CHECK (length(unit_id) BETWEEN 1 AND 300),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed')),
    package JSONB NOT NULL DEFAULT '{}'::jsonb,
    waiting JSONB NOT NULL DEFAULT '[]'::jsonb,
    error TEXT NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    model TEXT NOT NULL DEFAULT '' CHECK (length(model) <= 200),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, world_id, unit_id),
    FOREIGN KEY (workspace_id, world_id) REFERENCES omnix_rpg_worlds(workspace_id, id) ON DELETE CASCADE
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_world_population ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_world_population FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_world_population;
CREATE POLICY tenant_isolation ON omnix_rpg_world_population
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

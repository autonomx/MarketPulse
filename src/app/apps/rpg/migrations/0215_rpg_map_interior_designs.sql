-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-16 (docs/rpg/design/maps.md): a place's inside designed from its description by the design model, the
-- first time its interior is drawn. A design is presentation, not the game's state: it is kept here, outside the
-- campaign document, so it changes no turn and touches no replay. A world's place is designed once for every campaign
-- of the world (scope 'world:{id}', rows go with the world); a place only one campaign has (one the story invented)
-- for that campaign (scope 'campaign:{id}', rows go with the campaign). One row per place: pending while the model
-- works (claimed_at says since when, so a claim a stopped process left is taken again), then ready or failed.
CREATE TABLE IF NOT EXISTS omnix_rpg_map_interior_designs (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    scope TEXT NOT NULL CHECK (scope ~ '^(world|campaign):.{1,200}$'),
    location_id TEXT NOT NULL CHECK (length(location_id) BETWEEN 1 AND 300),
    world_id TEXT,
    campaign_id TEXT REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed')),
    design JSONB NOT NULL DEFAULT '{}'::jsonb,
    error TEXT NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    model TEXT NOT NULL DEFAULT '' CHECK (length(model) <= 200),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, scope, location_id),
    CHECK ((world_id IS NULL) <> (campaign_id IS NULL)),
    FOREIGN KEY (workspace_id, world_id) REFERENCES omnix_rpg_worlds(workspace_id, id) ON DELETE CASCADE
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_map_interior_designs ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_map_interior_designs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_map_interior_designs;
CREATE POLICY tenant_isolation ON omnix_rpg_map_interior_designs
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

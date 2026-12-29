-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-129 (docs/rpg/design/item-descriptions.md): a thing of the world that came with no description is
-- described by the app's default chat model the first time its lore card is opened, once for the world, and kept
-- here, outside any campaign document: presentation, not the game's state, so it changes no turn and touches no
-- replay. One row per world, item and the item's own details (item_digest: a campaign's invented thing that shares an
-- id but not its details is described apart). Pending while the model writes (claimed_at says since when, so a claim
-- a stopped process left is taken again), then ready, or failed (tried again on a later opening, after a back-off).
CREATE TABLE IF NOT EXISTS omnix_rpg_world_item_descriptions (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    world_id TEXT NOT NULL,
    item_id TEXT NOT NULL CHECK (length(item_id) BETWEEN 1 AND 300),
    item_digest TEXT NOT NULL CHECK (length(item_digest) BETWEEN 1 AND 64),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed')),
    description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 1200),
    error TEXT NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    model TEXT NOT NULL DEFAULT '' CHECK (length(model) <= 200),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, world_id, item_id, item_digest),
    FOREIGN KEY (workspace_id, world_id) REFERENCES omnix_rpg_worlds(workspace_id, id) ON DELETE CASCADE
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_world_item_descriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_world_item_descriptions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_world_item_descriptions;
CREATE POLICY tenant_isolation ON omnix_rpg_world_item_descriptions
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

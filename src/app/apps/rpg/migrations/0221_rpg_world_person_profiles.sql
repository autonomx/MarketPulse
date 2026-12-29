-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-131 (docs/rpg/design/real-people.md, 1): a person of the world whose author wrote no profile (a bio,
-- a temperament the rules read, interests, values, a manner, what they want) is written one by the app's model from
-- their public canon, once for the world, and kept here, outside any campaign document: a campaign takes it in once,
-- as a proposal its next turn folds (PersonProfiled), so replays never read this table. One row per world and person.
-- Pending while the model writes (claimed_at says since when, so a claim a stopped process left is taken again), then
-- ready (never replaced), or failed (tried again later, after a back-off).
CREATE TABLE IF NOT EXISTS omnix_rpg_world_person_profiles (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    world_id TEXT NOT NULL,
    npc_id TEXT NOT NULL CHECK (length(npc_id) BETWEEN 1 AND 300),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed')),
    profile JSONB NOT NULL DEFAULT '{}'::jsonb,
    error TEXT NOT NULL DEFAULT '' CHECK (length(error) <= 500),
    model TEXT NOT NULL DEFAULT '' CHECK (length(model) <= 200),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, world_id, npc_id),
    FOREIGN KEY (workspace_id, world_id) REFERENCES omnix_rpg_worlds(workspace_id, id) ON DELETE CASCADE
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_world_person_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_world_person_profiles FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_world_person_profiles;
CREATE POLICY tenant_isolation ON omnix_rpg_world_person_profiles
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

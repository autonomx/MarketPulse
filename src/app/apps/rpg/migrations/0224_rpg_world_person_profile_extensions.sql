-- omnix-migration: phase=expand transactional=true
-- docs/rpg/design/party.md (State it changes, "Profiles: filling in the new fields"): a person whose profile was
-- written without a field the rules now read (their leanings, from a closed list) is asked for only that field, once
-- for the world, and it is kept here, beside the profile (an author's profile included: their values always win, so
-- an extension only fills what the author left out). A campaign takes it in once, as a proposal its next turn folds
-- (ProfileExtended), so replays never read this table. The same life as a profile's row (migration 0221).
CREATE TABLE IF NOT EXISTS omnix_rpg_world_person_profile_extensions (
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
ALTER TABLE omnix_rpg_world_person_profile_extensions ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_world_person_profile_extensions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_world_person_profile_extensions;
CREATE POLICY tenant_isolation ON omnix_rpg_world_person_profile_extensions
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

-- omnix-migration: phase=expand transactional=true
-- The world's lives (docs/rpg/design/living-world.md, section 4): the budget of a world newborn's naming, kept outside
-- the campaign document, one row per campaign, child and birth revision (a rewind's replayed birth is a new row). The
-- after-commit hook makes the row (calls_spent 0) before its job; each model call is claimed first by raising
-- calls_spent, only while below 2 and the row is waiting, and committed before the call, so no retry, crash or
-- duplicate worker makes a third. After that the newborn stays described for good. Never exported.
CREATE TABLE IF NOT EXISTS omnix_rpg_lives_names (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    child_id TEXT NOT NULL CHECK (length(child_id) BETWEEN 1 AND 300),
    birth_revision BIGINT NOT NULL CHECK (birth_revision >= 0),
    calls_spent SMALLINT NOT NULL DEFAULT 0 CHECK (calls_spent BETWEEN 0 AND 2),
    state TEXT NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'proposed', 'spent')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, campaign_id, child_id, birth_revision)
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_lives_names ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_lives_names FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_lives_names;
CREATE POLICY tenant_isolation ON omnix_rpg_lives_names
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

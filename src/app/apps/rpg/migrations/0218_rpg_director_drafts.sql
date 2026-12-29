-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-30 to Q-39 (docs/rpg/design/director-quests.md): a director's quest before it is played. A player
-- (scope 'campaign', owner the campaign) or a world's author (scope 'world', owner the world) writes a brief; a job
-- has the model write the whole story and code checks it; the draft waits here, outside any campaign document, for
-- the director to accept, regenerate, undo or discard it. Play never reads this table: a player's accept is a
-- proposal holding the package as accepted (replay folds the turn's record), and an author's is saved into the
-- world's metadata. writing while the job works (claimed_at says since when, so a claim a stopped process left is
-- taken again), then ready (package and report) or failed (report says why); 'previous' keeps the draft before the
-- last regenerate, for one undo.
CREATE TABLE IF NOT EXISTS omnix_rpg_director_drafts (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    draft_id TEXT NOT NULL CHECK (length(draft_id) BETWEEN 1 AND 80),
    scope TEXT NOT NULL CHECK (scope IN ('campaign', 'world')),
    owner_id TEXT NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 300),
    status TEXT NOT NULL DEFAULT 'writing' CHECK (status IN ('writing', 'ready', 'failed', 'discarded', 'saved')),
    brief TEXT NOT NULL CHECK (length(brief) BETWEEN 1 AND 4000),
    options JSONB NOT NULL DEFAULT '{}'::jsonb,
    note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 300),
    package JSONB NOT NULL DEFAULT '{}'::jsonb,
    report JSONB NOT NULL DEFAULT '{}'::jsonb,
    previous JSONB NOT NULL DEFAULT '{}'::jsonb,
    progress JSONB NOT NULL DEFAULT '{}'::jsonb,
    model TEXT NOT NULL DEFAULT '' CHECK (length(model) <= 200),
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, draft_id)
);

CREATE INDEX IF NOT EXISTS omnix_rpg_director_drafts_owner
    ON omnix_rpg_director_drafts (workspace_id, scope, owner_id, updated_at DESC);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_director_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_director_drafts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_director_drafts;
CREATE POLICY tenant_isolation ON omnix_rpg_director_drafts
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

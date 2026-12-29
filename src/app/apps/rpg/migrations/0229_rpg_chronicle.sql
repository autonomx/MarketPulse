-- omnix-migration: phase=expand transactional=true
-- The chronicle (docs/rpg/design/living-world.md, section 5; Q-459 to Q-463): a record of what happened, kept outside
-- the campaign document, so it changes no stored shape and no state hash, and never read by a rule.
--
-- omnix_rpg_chronicle: one row per notable committed event, written by the repository's commit_turn after its
-- conditional UPDATE of the campaign succeeded, in the turn's transaction.
-- omnix_rpg_chronicle_lines: each revision's parent (the revision before it, or the one a rewind or restore restored),
-- written by record_revision wherever a campaign's revision moves. The rows that count are those on the current
-- revision's line of descent. Compaction never touches either table; both go with their campaign and workspace.
CREATE TABLE IF NOT EXISTS omnix_rpg_chronicle (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL CHECK (revision >= 0),
    ordinal INTEGER NOT NULL CHECK (ordinal >= 0),
    day BIGINT NOT NULL DEFAULT 0,
    minute BIGINT NOT NULL DEFAULT 0,
    kind TEXT NOT NULL CHECK (length(kind) BETWEEN 1 AND 40),
    act TEXT NOT NULL DEFAULT '' CHECK (length(act) <= 40),
    subjects JSONB NOT NULL DEFAULT '[]'::jsonb,
    settlement TEXT NOT NULL DEFAULT '' CHECK (length(settlement) <= 200),
    text TEXT NOT NULL DEFAULT '' CHECK (length(text) <= 400),
    weight SMALLINT NOT NULL DEFAULT 1 CHECK (weight BETWEEN 0 AND 9),
    word_id TEXT NOT NULL DEFAULT '' CHECK (length(word_id) <= 300),
    source TEXT NOT NULL DEFAULT '' CHECK (length(source) <= 40),
    witnessed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, campaign_id, revision, ordinal)
);

CREATE TABLE IF NOT EXISTS omnix_rpg_chronicle_lines (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL CHECK (revision >= 1),
    parent BIGINT NOT NULL CHECK (parent >= 0 AND parent < revision),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, campaign_id, revision)
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_chronicle ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_chronicle FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_chronicle;
CREATE POLICY tenant_isolation ON omnix_rpg_chronicle
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

ALTER TABLE omnix_rpg_chronicle_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_chronicle_lines FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_chronicle_lines;
CREATE POLICY tenant_isolation ON omnix_rpg_chronicle_lines
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

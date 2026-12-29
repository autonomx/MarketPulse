-- omnix-migration: phase=expand transactional=true
-- Talk around the hero (docs/rpg/design/ambient-talk.md, section 8): the written lines of an overheard conversation,
-- kept outside the campaign document, one row per conversation. The after-commit hook makes the row (calls_spent 0)
-- with its job's id; each model call is claimed first by raising calls_spent, only while below 2 and not closed, and
-- committed before the call, so no retry, crash or duplicate worker makes a third. Lines are stored only where none
-- are (the first wins). Rows are pruned by the document (those it no longer lists), never by age.
CREATE TABLE IF NOT EXISTS omnix_rpg_talk_lines (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    conversation_id TEXT NOT NULL CHECK (length(conversation_id) BETWEEN 1 AND 200),
    revision BIGINT NOT NULL CHECK (revision >= 0),
    minute BIGINT NOT NULL DEFAULT 0 CHECK (minute >= 0),
    calls_spent SMALLINT NOT NULL DEFAULT 0 CHECK (calls_spent BETWEEN 0 AND 2),
    closed BOOLEAN NOT NULL DEFAULT FALSE,
    job_id TEXT NOT NULL DEFAULT '' CHECK (length(job_id) <= 300),
    lines_jsonb JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, campaign_id, conversation_id)
);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_talk_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_talk_lines FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_talk_lines;
CREATE POLICY tenant_isolation ON omnix_rpg_talk_lines
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

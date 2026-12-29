-- omnix-migration: phase=expand transactional=true
-- The prompt inspector (docs/rpg/design/takes-inspector-pacing-settings.md, part 2; Q-558, Q-559): what each of a
-- campaign's model calls was sent, what it answered and what the code made of the answer, for the workspace's operator.
--
-- omnix_rpg_prompt_inspector: the workspace's switch, off without a row. Nothing is recorded while it is off.
-- omnix_rpg_model_call_records: one row a call, written whole once and never updated, by a writer off the turn's path.
-- It is not campaign state and is in no document, revision, export or import. turn_id is the interaction id
-- (omnix_rpg_narrative_responses.turn_id), of the turn the call belongs to or, for a job's, of the turn it followed.
-- The insert itself deletes the campaign's rows past the last 30 turns or 7 days, and the workspace's past 10,000.
CREATE TABLE IF NOT EXISTS omnix_rpg_prompt_inspector (
    workspace_id TEXT PRIMARY KEY REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS omnix_rpg_model_call_records (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    turn_id TEXT,
    revision BIGINT CHECK (revision >= 0),
    kind TEXT NOT NULL CHECK (length(kind) BETWEEN 1 AND 80),
    prompt_id TEXT NOT NULL DEFAULT '',
    prompt_version TEXT NOT NULL DEFAULT '',
    request_jsonb JSONB NOT NULL,
    parts_jsonb JSONB NOT NULL,
    result_jsonb JSONB,
    outcome_jsonb JSONB NOT NULL,
    route TEXT NOT NULL DEFAULT '',
    latency_ms INTEGER,
    tokens_in INTEGER,
    tokens_out INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS omnix_rpg_model_call_records_turn_idx
    ON omnix_rpg_model_call_records (workspace_id, campaign_id, turn_id, id);
CREATE INDEX IF NOT EXISTS omnix_rpg_model_call_records_workspace_idx
    ON omnix_rpg_model_call_records (workspace_id, id DESC);
CREATE INDEX IF NOT EXISTS omnix_rpg_model_call_records_age_idx
    ON omnix_rpg_model_call_records (created_at);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_prompt_inspector ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_prompt_inspector FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_prompt_inspector;
CREATE POLICY tenant_isolation ON omnix_rpg_prompt_inspector
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

ALTER TABLE omnix_rpg_model_call_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_model_call_records FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_model_call_records;
CREATE POLICY tenant_isolation ON omnix_rpg_model_call_records
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

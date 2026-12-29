-- omnix-migration: phase=expand transactional=true
-- Another take of a turn's narration (docs/rpg/design/takes-inspector-pacing-settings.md, part 1; Q-553 to Q-557): the
-- latest turn narrated after its commit told again in other words, and which telling is the turn's from then on.
--
-- turn_id in each is the interaction's own id, as in omnix_rpg_narrative_responses, and revision is the revision the
-- turn left. Nothing here is campaign state: no table is read by a rule, and none changes the campaign document.
--
-- omnix_rpg_narration_take_requests: what the first telling was asked for, as it was sent, with the mode's unstyled
-- profile, the evidence it was given and the lore entries it linked. At most one row a campaign, its latest turn's;
-- the next commit deletes it.
-- omnix_rpg_narration_takes: one row a take number (2 to 5; the first telling is take 1 and stays in
-- omnix_rpg_narrative_responses). The row is the number's reservation: 'writing' under a lease, then 'ready', 'late'
-- or 'failed'. The next commit keeps only the chosen one.
-- omnix_rpg_narration_choice: which take the turn shows, the first without a row; fixed_at once the next turn commits.
-- omnix_rpg_narration_take_usage: one row a reserved number, for the hour's model budget; pruned by age, never by a
-- commit.
CREATE TABLE IF NOT EXISTS omnix_rpg_narration_take_requests (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    turn_id TEXT NOT NULL,
    revision BIGINT NOT NULL CHECK (revision >= 0),
    request_jsonb JSONB NOT NULL,
    default_profile_jsonb JSONB NOT NULL,
    identity_hash TEXT NOT NULL,
    evidence_jsonb JSONB NOT NULL,
    evidence_hash TEXT NOT NULL,
    linked_entry_ids TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, campaign_id, turn_id)
);

CREATE TABLE IF NOT EXISTS omnix_rpg_narration_takes (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    turn_id TEXT NOT NULL,
    take SMALLINT NOT NULL CHECK (take BETWEEN 2 AND 5),
    revision BIGINT NOT NULL CHECK (revision >= 0),
    owner_id TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('writing', 'ready', 'late', 'failed')),
    lease_until TIMESTAMPTZ,
    style TEXT NOT NULL DEFAULT '' CHECK (style IN ('', 'brief', 'vivid', 'immersive')),
    response_jsonb JSONB,
    content_hash TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMPTZ,
    PRIMARY KEY (workspace_id, campaign_id, turn_id, take),
    CHECK (status <> 'writing' OR lease_until IS NOT NULL),
    CHECK ((status = 'ready') = (response_jsonb IS NOT NULL AND content_hash IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS omnix_rpg_narration_choice (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    turn_id TEXT NOT NULL,
    take SMALLINT NOT NULL CHECK (take BETWEEN 1 AND 5),
    revision BIGINT NOT NULL CHECK (revision >= 0),
    linked_entry_ids TEXT[] NOT NULL DEFAULT '{}',
    fixed_at TIMESTAMPTZ,
    PRIMARY KEY (workspace_id, campaign_id, turn_id)
);

CREATE TABLE IF NOT EXISTS omnix_rpg_narration_take_usage (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    owner_id TEXT NOT NULL,
    campaign_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS omnix_rpg_narration_take_usage_owner_idx
    ON omnix_rpg_narration_take_usage (workspace_id, owner_id, created_at);

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_narration_take_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_narration_take_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_narration_take_requests;
CREATE POLICY tenant_isolation ON omnix_rpg_narration_take_requests
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

ALTER TABLE omnix_rpg_narration_takes ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_narration_takes FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_narration_takes;
CREATE POLICY tenant_isolation ON omnix_rpg_narration_takes
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

ALTER TABLE omnix_rpg_narration_choice ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_narration_choice FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_narration_choice;
CREATE POLICY tenant_isolation ON omnix_rpg_narration_choice
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

ALTER TABLE omnix_rpg_narration_take_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_narration_take_usage FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_narration_take_usage;
CREATE POLICY tenant_isolation ON omnix_rpg_narration_take_usage
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

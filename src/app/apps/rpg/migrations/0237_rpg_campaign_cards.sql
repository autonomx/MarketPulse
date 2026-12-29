-- omnix-migration: phase=expand transactional=true
-- The title screen's card of each campaign (docs/rpg/design/opening-screen.md, 2.2): what the hero knows of where the
-- story stopped, worked out from the saved campaign at one revision and by one version of the code that does it. A
-- cache: read when both are current, else computed again, never over a newer one. It isn't exported and goes with its
-- campaign.
CREATE TABLE IF NOT EXISTS omnix_rpg_campaign_cards (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL CHECK (revision >= 0),
    card_version INTEGER NOT NULL CHECK (card_version > 0),
    card_jsonb JSONB NOT NULL CHECK (jsonb_typeof(card_jsonb) = 'object'),
    computed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, campaign_id)
);

ALTER TABLE omnix_rpg_campaign_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_campaign_cards FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_campaign_cards;
CREATE POLICY tenant_isolation ON omnix_rpg_campaign_cards
    USING (workspace_id = current_setting('omnix.workspace_id', true)
        OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true)
        OR current_setting('omnix.system', true) = 'on');

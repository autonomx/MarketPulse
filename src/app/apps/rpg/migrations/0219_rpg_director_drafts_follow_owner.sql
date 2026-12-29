-- omnix-migration: phase=expand transactional=true
-- A director's draft goes with what owns it (docs/rpg/design/director-quests.md; RQ-8.10 retention): 0218 kept the
-- owner as one text column, a campaign's or a world's id, so deleting the campaign (the retention sweep) or the world
-- left the player's briefs, notes and whole stories behind. Each scope's owner is now a column of its own, derived
-- from scope and owner_id (nothing that writes a draft changes), with its foreign key cascading the delete. Drafts
-- whose owner is gone already are deleted first: they are exactly the text the cascade would have taken.
DELETE FROM omnix_rpg_director_drafts AS draft
 WHERE (draft.scope = 'campaign' AND NOT EXISTS (
            SELECT 1 FROM omnix_rpg_campaigns AS campaign
             WHERE campaign.workspace_id = draft.workspace_id AND campaign.id = draft.owner_id))
    OR (draft.scope = 'world' AND NOT EXISTS (
            SELECT 1 FROM omnix_rpg_worlds AS world
             WHERE world.workspace_id = draft.workspace_id AND world.id = draft.owner_id));

ALTER TABLE omnix_rpg_director_drafts
    ADD COLUMN IF NOT EXISTS campaign_id TEXT GENERATED ALWAYS AS (CASE WHEN scope = 'campaign' THEN owner_id END) STORED,
    ADD COLUMN IF NOT EXISTS world_id TEXT GENERATED ALWAYS AS (CASE WHEN scope = 'world' THEN owner_id END) STORED;

ALTER TABLE omnix_rpg_director_drafts DROP CONSTRAINT IF EXISTS omnix_rpg_director_drafts_campaign_fk;
ALTER TABLE omnix_rpg_director_drafts
    ADD CONSTRAINT omnix_rpg_director_drafts_campaign_fk FOREIGN KEY (workspace_id, campaign_id)
        REFERENCES omnix_rpg_campaigns (workspace_id, id) ON DELETE CASCADE;
ALTER TABLE omnix_rpg_director_drafts DROP CONSTRAINT IF EXISTS omnix_rpg_director_drafts_world_fk;
ALTER TABLE omnix_rpg_director_drafts
    ADD CONSTRAINT omnix_rpg_director_drafts_world_fk FOREIGN KEY (workspace_id, world_id)
        REFERENCES omnix_rpg_worlds (workspace_id, id) ON DELETE CASCADE;

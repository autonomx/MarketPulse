-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-288 to Q-291 (docs/rpg/design/looks.md, "Painted mode"): the people, creatures and item kinds a hero
-- met in a campaign of a painted world become the World Forge's campaign targets, painted only when the owner asks.
-- A campaign target is an image target of the campaign's world, scoped to the campaign: campaign_id names it, and
-- the world's own targets have none. The images are presentation, kept outside the campaign document; they go with
-- the campaign (and with the world).
ALTER TABLE omnix_rpg_world_image_targets
    ADD COLUMN IF NOT EXISTS campaign_id TEXT REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS omnix_rpg_world_image_targets_campaign_idx
    ON omnix_rpg_world_image_targets (workspace_id, campaign_id, target_id)
    WHERE campaign_id IS NOT NULL;

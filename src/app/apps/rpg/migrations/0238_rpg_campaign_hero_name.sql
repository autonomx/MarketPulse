-- omnix-migration: phase=expand transactional=true
-- The hero's name beside the campaign's title and place, so *All campaigns* can search all three
-- (docs/rpg/design/opening-screen.md, 2.2). Kept by the summary trigger of migration 0157, whose other columns stay
-- as they are; the name is read as the title screen's card reads it: the hero's sheet over what the simulation keeps.
ALTER TABLE omnix_rpg_campaigns ADD COLUMN IF NOT EXISTS hero_name TEXT;

CREATE OR REPLACE FUNCTION omnix_rpg_campaign_hero_name(doc JSONB)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT COALESCE(
        omnix_rpg_json_text(doc #> '{state,player,name}'),
        omnix_rpg_json_text(doc #> '{simulation_state,player_state,name}'))
$$;

CREATE OR REPLACE FUNCTION omnix_rpg_campaign_summary_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    doc JSONB := NEW.state_jsonb;
BEGIN
    NEW.summary_jsonb := omnix_rpg_campaign_list_summary(doc);
    NEW.turn_count := omnix_rpg_campaign_turn_count(doc);
    NEW.player_level := omnix_rpg_campaign_player_level(doc);
    NEW.location_name := omnix_rpg_campaign_location_name(doc);
    NEW.hero_name := omnix_rpg_campaign_hero_name(doc);
    RETURN NEW;
END
$$;

-- Row-level security applies to the owner too: fill in every workspace's rows.
SELECT set_config('omnix.system', 'on', true);
UPDATE omnix_rpg_campaigns
   SET hero_name = omnix_rpg_campaign_hero_name(state_jsonb)
 WHERE hero_name IS NULL;
SELECT set_config('omnix.system', '', true);

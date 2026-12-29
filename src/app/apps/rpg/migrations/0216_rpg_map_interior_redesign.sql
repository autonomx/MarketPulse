-- omnix-migration: phase=expand transactional=true
-- Roadmap §7 Q-16 (docs/rpg/design/maps.md), after 0215: a player may redesign a place for their own campaign, and
-- a world's author a world's place for its campaigns, with a note for the model ('instructions'); the design shown
-- before is kept ('previous_design'), to go back to with Undo, and stands again if the redesign fails.
ALTER TABLE omnix_rpg_map_interior_designs
    ADD COLUMN IF NOT EXISTS instructions TEXT NOT NULL DEFAULT '' CHECK (length(instructions) <= 400),
    ADD COLUMN IF NOT EXISTS previous_design JSONB;

-- omnix-migration: phase=contract transactional=true
-- The World Forge keeps its runs and topic results (0024, 0032); nothing ever wrote a proposal here, and the one class
-- that could read them is gone.
DROP TABLE IF EXISTS omnix_rpg_world_forge_proposals;

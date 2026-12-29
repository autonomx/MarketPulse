-- omnix-migration: phase=expand transactional=true
-- The story keeps its own record of how its cast and world change (Storyteller ST-8).
--
-- changes lists what a page changed: for a character, where they now are and how they stand; for the world, a
-- place, thing or fact the story established or changed. The model's changes come with the rolling summary;
-- the writer's corrections are recorded on the newest page with "by": "writer". The state at a page is the
-- visible run's changes replayed in order, so undo and branches keep their own. Every page before this has none.
--
-- dismissed_characters remembers the characters the writer dismissed (their ids and name keys), so the story
-- does not propose them again.

ALTER TABLE omnix_story_pages ADD COLUMN IF NOT EXISTS changes JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE omnix_story_projects ADD COLUMN IF NOT EXISTS dismissed_characters JSONB NOT NULL DEFAULT '[]'::jsonb;

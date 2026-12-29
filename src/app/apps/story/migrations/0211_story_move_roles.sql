-- omnix-migration: phase=expand transactional=true
-- A player's move in an interactive story can be made as one of the story's characters (Storyteller ST-7).
--
-- kind is what the move was: '' for a move made as the player (every move before this), 'say' for a line the
-- played character speaks (the line is the first block of the move's page, spoken by that character), 'do' for
-- something they do (the narrator tells it on the page), 'direct' for a note to the narrator that is never part of
-- the story (the reader keeps it in the director's notes), and 'narrate' for a passage the narrator writes on its
-- own to move the scene forward. character_id is the cast character the player played, or null.

ALTER TABLE omnix_story_moves ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT '';
ALTER TABLE omnix_story_moves ADD COLUMN IF NOT EXISTS character_id TEXT;
ALTER TABLE omnix_story_moves DROP CONSTRAINT IF EXISTS omnix_story_moves_kind_check;
ALTER TABLE omnix_story_moves ADD CONSTRAINT omnix_story_moves_kind_check
    CHECK (kind IN ('', 'say', 'do', 'direct', 'narrate'));

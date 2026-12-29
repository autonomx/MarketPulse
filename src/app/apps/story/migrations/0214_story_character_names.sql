-- omnix-migration: phase=expand transactional=true
-- A character the story knew by a description takes the name the story reveals (owner decision, 2026-12-04).
--
-- A page's change to a character may carry the name the story revealed for them ("the woman in the charcoal coat"
-- says she is Vera): the cast entry takes that name, and the old one becomes an alias, so the character's earlier
-- lines stay theirs. A name the writer set is theirs: name_locked is set when the writer adds a character or
-- changes its name, and the story never renames such a character. Every character before this is unlocked.

ALTER TABLE omnix_story_characters ADD COLUMN IF NOT EXISTS name_locked BOOLEAN NOT NULL DEFAULT FALSE;

-- omnix-migration: phase=expand transactional=true
-- Why a thing in the chronicle came about (docs/rpg/design/delayed-consequences.md, section 3; Q-869): shown to the
-- hero with the entry once they know it, and kept apart from its text, which the game master's calls read.
ALTER TABLE omnix_rpg_chronicle
    ADD COLUMN IF NOT EXISTS cause TEXT NOT NULL DEFAULT '' CHECK (length(cause) <= 400);

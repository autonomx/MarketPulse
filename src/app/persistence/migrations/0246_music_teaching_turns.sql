-- omnix-migration: phase=expand transactional=true
-- Turns on the graphics card for learning a style (docs/architecture/OMNIX_MUSIC_STUDIO_ROADMAP.md, section 11, phase 5).
--
-- 1. teaching: this request is for learning a style, which needs other memory than a song and lets every song go first.
-- 2. passed_over: a song that didn't fit when learning was given the turn. Learning steps aside for a song that comes
--    later, and not over and over for this one.

ALTER TABLE omnix_tts_music_requests ADD COLUMN IF NOT EXISTS teaching BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE omnix_tts_music_requests ADD COLUMN IF NOT EXISTS passed_over BOOLEAN NOT NULL DEFAULT FALSE;

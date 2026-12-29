-- omnix-migration: phase=expand transactional=true
-- Who asked for a piece of music: an engine's licence may cover the owner alone, and the job that makes the song runs
-- later, as nobody in particular. Empty for what was asked before this was kept.
ALTER TABLE omnix_music_requests ADD COLUMN IF NOT EXISTS asked_by TEXT NOT NULL DEFAULT '';

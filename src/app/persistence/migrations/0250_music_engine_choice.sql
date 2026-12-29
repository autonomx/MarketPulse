-- omnix-migration: phase=expand transactional=true
-- The music engine that was chosen in the Music Studio (docs/architecture/OMNIX_MUSIC_STUDIO_ROADMAP.md, section 5).
-- The graphics card and the music service are the whole computer's, so the choice stands beside the turns and not in a
-- workspace's settings. Empty: nobody has chosen, and OMNIX_MUSIC_ENGINE or the default counts.

ALTER TABLE omnix_tts_swap_state ADD COLUMN IF NOT EXISTS music_engine TEXT NOT NULL DEFAULT '';

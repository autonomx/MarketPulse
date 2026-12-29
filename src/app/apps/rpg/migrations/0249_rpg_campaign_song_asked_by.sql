-- omnix-migration: phase=expand transactional=true
-- Who asked for a song of a campaign. Its words are written first, and whoever looks at the page next moves it on, so
-- the Music Studio is told whose song it is. Empty for a song asked for before: it is then the one's who moves it on.
ALTER TABLE omnix_rpg_campaign_songs ADD COLUMN IF NOT EXISTS asked_by TEXT NOT NULL DEFAULT '';

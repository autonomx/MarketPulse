-- omnix-migration: phase=expand transactional=true
-- A song's cover: a picture its owner had painted, kept as Music's own file. While one is being painted the song names
-- the job, and when that failed it says why. Without a cover the web draws a picture from the song's style.
ALTER TABLE omnix_music_songs ADD COLUMN IF NOT EXISTS cover_asset_id TEXT;
ALTER TABLE omnix_music_songs ADD COLUMN IF NOT EXISTS cover_bytes BIGINT NOT NULL DEFAULT 0;
ALTER TABLE omnix_music_songs ADD COLUMN IF NOT EXISTS cover_job_id TEXT NOT NULL DEFAULT '';
ALTER TABLE omnix_music_songs ADD COLUMN IF NOT EXISTS cover_error TEXT NOT NULL DEFAULT '';

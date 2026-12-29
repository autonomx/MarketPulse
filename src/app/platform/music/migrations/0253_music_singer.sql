-- omnix-migration: phase=expand transactional=true
-- A version may be the song before it, sung in another voice.
ALTER TABLE omnix_music_versions DROP CONSTRAINT IF EXISTS omnix_music_versions_kind_check;
ALTER TABLE omnix_music_versions ADD CONSTRAINT omnix_music_versions_kind_check
    CHECK (kind IN ('create', 'redo', 'continue', 'intro', 'cover', 'trim', 'upload', 'layer', 'mix', 'singer'));

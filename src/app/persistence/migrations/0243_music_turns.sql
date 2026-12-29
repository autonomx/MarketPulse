-- omnix-migration: phase=expand transactional=true
-- Music's turns on the graphics card (docs/architecture/OMNIX_MUSIC_STUDIO_ROADMAP.md, section 7).
--
-- 1. The swap lease of migration 0164 gains the phases of a music turn: the voice engine is lent out to a song as it is
--    to another voice engine, by the same controller, under the same fence.
-- 2. When the last music turn ended, when somebody stopped a song, when the next turn may begin, and whether the voice
--    engine has to go for it.
-- 3. omnix_tts_music_requests: the songs that wait for a turn. They are kept apart from the requests for voice engines, so
--    a song that waits for memory or for a call holds up no voice job.

ALTER TABLE omnix_tts_swap_state DROP CONSTRAINT IF EXISTS omnix_tts_swap_state_phase_check;
ALTER TABLE omnix_tts_swap_state
    ADD CONSTRAINT omnix_tts_swap_state_phase_check
    CHECK (phase IN ('idle', 'swapping', 'active', 'restoring',
                     'music_draining', 'music_parking', 'music_parked', 'music_beside', 'music_leaving'));
ALTER TABLE omnix_tts_swap_state ADD COLUMN IF NOT EXISTS music_ended_at TIMESTAMPTZ;
ALTER TABLE omnix_tts_swap_state ADD COLUMN IF NOT EXISTS music_stopped_at TIMESTAMPTZ;
ALTER TABLE omnix_tts_swap_state ADD COLUMN IF NOT EXISTS music_not_before TIMESTAMPTZ;
ALTER TABLE omnix_tts_swap_state ADD COLUMN IF NOT EXISTS music_must_park BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS omnix_tts_music_requests (
    job_id TEXT PRIMARY KEY,
    seconds DOUBLE PRECISION NOT NULL CHECK (seconds > 0),
    -- pending: waits for a turn or is being made; done: its job ended; failed: this computer can never make it.
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'failed')),
    -- What it waits for: a code for the page, and the words for the person.
    reason TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    -- "Make it now" was pressed: the quiet minutes are skipped.
    make_now_at TIMESTAMPTZ,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_omnix_tts_music_requests_queue
    ON omnix_tts_music_requests (requested_at, job_id) WHERE status = 'pending';
COMMENT ON TABLE omnix_tts_music_requests IS 'omnix:tenant-exempt: songs that wait for the graphics card, shared by every workspace on the device';

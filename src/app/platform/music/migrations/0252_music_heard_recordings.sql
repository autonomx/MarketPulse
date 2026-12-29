-- omnix-migration: phase=expand transactional=true
-- What an engine heard in a recording is kept with it: one description that every song following it is made from, and
-- that its owner may correct. While the words of an upload are being written down it names the job.
ALTER TABLE omnix_music_versions ADD COLUMN IF NOT EXISTS heard JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE omnix_music_versions ADD COLUMN IF NOT EXISTS words_job_id TEXT NOT NULL DEFAULT '';

-- What was heard before: the last reading of the recording, or the last song that followed it alone. Where the owner
-- chose the singer, the description says what they wanted and not what was heard.
DO $$
BEGIN
    -- Row-level security applies to the owner too.
    PERFORM set_config('omnix.system', 'on', true);
    UPDATE omnix_music_versions AS version
       SET heard = found.heard
      FROM (
        SELECT DISTINCT ON (request.workspace_id, heard_version.id)
               request.workspace_id, heard_version.id AS version_id,
               CASE WHEN request.operation = 'analyze' THEN jsonb_build_object(
                        'style', take.result->>'style', 'tempo', take.result->'tempo',
                        'musical_key', coalesce(take.result->>'musical_key', ''),
                        'time_signature', coalesce(take.result->>'time_signature', ''))
                    ELSE jsonb_build_object('style', take.result->>'style') END AS heard
          FROM omnix_music_takes AS take
          JOIN omnix_music_requests AS request ON request.id = take.request_id
          JOIN omnix_music_versions AS heard_version
            ON heard_version.workspace_id = request.workspace_id
           AND heard_version.id = CASE WHEN request.operation = 'analyze' THEN request.source_version_id
                                       ELSE request.inputs->>'sounds_like' END
         WHERE coalesce(take.result->>'style', '') <> ''
           AND heard_version.deleted_at IS NULL
           AND (request.operation = 'analyze'
             OR (request.operation IN ('create', 'cover')
                 AND btrim(coalesce(request.inputs->>'style', '')) = ''
                 AND coalesce(request.inputs->>'trained_style', '') = ''
                 AND coalesce(request.inputs->>'singer', '') = ''))
         ORDER BY request.workspace_id, heard_version.id, take.finished_at DESC NULLS LAST, take.id DESC
      ) AS found
     WHERE version.workspace_id = found.workspace_id AND version.id = found.version_id AND version.heard = '{}'::jsonb;
    PERFORM set_config('omnix.system', '', true);
END $$;

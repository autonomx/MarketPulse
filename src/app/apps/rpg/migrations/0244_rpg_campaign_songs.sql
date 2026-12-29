-- omnix-migration: phase=expand transactional=true
-- Ballads: songs made of the hero's own deeds, when the player asks (docs/rpg/design/music.md, section 5). None is the
-- campaign's state: no rule reads one, and the campaign document never knows of them.
--
-- deed names the chronicle's row (its revision and ordinal), and revision is that row's, so a song of a deed that was
-- rewound away isn't sung. asked_text is what the words are written from; song_jsonb is the song as the Music Studio was
-- asked for it, kept so that only the sound is made again when only the sound failed. draft_id and request_id are the
-- Music Studio's. One song of a campaign is made at a time, which the partial index holds to.
CREATE TABLE IF NOT EXISTS omnix_rpg_campaign_songs (
    workspace_id TEXT NOT NULL REFERENCES omnix_workspaces(id) ON DELETE CASCADE,
    campaign_id TEXT NOT NULL REFERENCES omnix_rpg_campaigns(id) ON DELETE CASCADE,
    id TEXT NOT NULL CHECK (length(id) BETWEEN 1 AND 100),
    deed TEXT NOT NULL CHECK (length(deed) BETWEEN 3 AND 60),
    revision BIGINT NOT NULL CHECK (revision >= 0),
    line TEXT NOT NULL CHECK (length(line) BETWEEN 1 AND 400),
    asked_day BIGINT NOT NULL CHECK (asked_day >= 0),
    asked_text TEXT NOT NULL CHECK (length(asked_text) BETWEEN 1 AND 4000),
    state TEXT NOT NULL DEFAULT 'writing' CHECK (state IN ('writing', 'making', 'ready', 'failed')),
    attempt SMALLINT NOT NULL DEFAULT 1 CHECK (attempt BETWEEN 1 AND 1000),
    draft_id TEXT NOT NULL DEFAULT '',
    song_jsonb JSONB,
    request_id TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '' CHECK (length(message) <= 500),
    title TEXT NOT NULL DEFAULT '' CHECK (length(title) <= 200),
    words TEXT NOT NULL DEFAULT '',
    asset_id TEXT NOT NULL DEFAULT '',
    seconds DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK (seconds >= 0),
    made_with TEXT NOT NULL DEFAULT '' CHECK (length(made_with) <= 300),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (workspace_id, campaign_id, id),
    UNIQUE (workspace_id, campaign_id, deed),
    CHECK (state <> 'ready' OR asset_id <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS omnix_rpg_campaign_songs_one_at_a_time
    ON omnix_rpg_campaign_songs (workspace_id, campaign_id) WHERE state IN ('writing', 'making');

-- Row-level security, like every other table with workspace_id (WP-4.4).
ALTER TABLE omnix_rpg_campaign_songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE omnix_rpg_campaign_songs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON omnix_rpg_campaign_songs;
CREATE POLICY tenant_isolation ON omnix_rpg_campaign_songs
    USING (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on')
    WITH CHECK (workspace_id = current_setting('omnix.workspace_id', true) OR current_setting('omnix.system', true) = 'on');

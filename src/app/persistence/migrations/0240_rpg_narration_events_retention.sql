-- omnix-migration: phase=data transactional=true
-- The table rpg_narration_events swept is gone (0239_rpg_drop_narration_events), and its policy goes with it.
DELETE FROM omnix_retention_policies WHERE record_type = 'rpg_narration_events';

-- omnix-migration: phase=expand transactional=true
-- The prompt inspector's records (omnix_rpg_model_call_records, 0232) are kept 7 days. The insert deletes a played
-- campaign's older rows itself; app.apps.rpg.declarations sweeps the campaigns no longer played. The policy row is the
-- platform's table, so it is written here, not in the RPG module's migration (AL016).
INSERT INTO omnix_retention_policies (record_type, retention_days, terminal_only)
VALUES ('rpg_model_call_records', 7, FALSE)
ON CONFLICT (record_type) DO NOTHING;

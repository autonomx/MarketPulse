-- omnix-migration: phase=contract transactional=true
-- Nothing has written narration events since Q-1100, and no reader is left: the narrator's partial drafts are kept in
-- memory (narration/narration_drafts.py). Contract: older code still counts and sweeps this table.
DROP TABLE IF EXISTS omnix_rpg_narration_events;

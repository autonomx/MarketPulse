-- omnix-migration: phase=data transactional=true
-- A character a story introduces is part of its cast at once (owner decision, 2026-12-04).
--
-- Until now a character a page proposed waited on the cast as a suggestion (suggested = TRUE) until the writer
-- accepted it, or until it spoke on two pages of an interactive run. A page now adds its new characters to the
-- cast directly, and the writer edits or removes them afterwards (a removed character is remembered as dismissed
-- and not brought back). The characters still waiting join the cast here.
--
-- Data only: the column stays, so older application code reads the rows unchanged.

UPDATE omnix_story_characters SET suggested = FALSE, updated_at = clock_timestamp() WHERE suggested;

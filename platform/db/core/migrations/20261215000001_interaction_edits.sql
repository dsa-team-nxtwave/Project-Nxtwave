/*

Author : Rajveer Sharma
Date : 09 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Edit history of interactions. Every instructor can now correct any interaction (Inspect → Edit), topics and
-- subtopics included, so each saved edit is kept here: who, when, the reason (required when an SDI edits an
-- interaction they didn't take and whose student isn't theirs) and every field changed, old → new.
-- Written by the interactions service in the same transaction as the edit; read by the web app (Inspect).
-- Only adds a table: no existing table or row is changed. Edits made before this only show their last editor
-- (logs.interactions.updated_by / updated_at), as before. No foreign key to logs.interactions: a deleted
-- interaction moves to logs.deleted_interactions and its history stays.

CREATE TABLE logs.interaction_edits (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  interaction_id  text NOT NULL,
  edited_by       text NOT NULL,                 -- the editor's id in the interactions service
  edited_by_name  text NOT NULL,
  edited_at       timestamptz NOT NULL DEFAULT now(),
  reason          text NOT NULL DEFAULT '',
  -- [{ "field": "status_post_interaction", "label": "Outcome", "from": "In Progress", "to": "Cleared" }, …]
  changes         jsonb NOT NULL CHECK (jsonb_typeof(changes) = 'array')
);

CREATE INDEX interaction_edits_interaction_idx ON logs.interaction_edits (interaction_id, edited_at);

-- The interactions service writes it; the web app reads it. Nobody changes or deletes a history row.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'interactions_svc') THEN
    GRANT SELECT, INSERT ON logs.interaction_edits TO interactions_svc;
    GRANT USAGE, SELECT ON SEQUENCE logs.interaction_edits_id_seq TO interactions_svc;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT SELECT ON logs.interaction_edits TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP TABLE logs.interaction_edits;

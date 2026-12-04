/*

Author : Rajveer Sharma
Date : 04 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Extra Classes: Titan (Batch 1), Platinum (Batch 2) and Diamond (Batch 3), each with one extra class a day
-- (5:00–6:30 PM). Kept apart on purpose, in a schema of its own: nothing else reads it, it doesn't count
-- toward DSA attendance, and it doesn't use the DSA Batches list (core.top_k). Dropping the schema removes it all.
--   members: who is in which batch, from the uploaded batch sheet (re-uploading replaces the list).
--   classes: ONE row per batch per day, holding who was present and who was absent (both lists, so a later
--            upload that changes a batch doesn't change past classes). Re-saving a day updates the same row.
-- Who saved what is kept on the rows (no change-log entries, so core stays untouched).

CREATE SCHEMA extra_classes;

CREATE TABLE extra_classes.members (
  niat_id      text PRIMARY KEY REFERENCES core.students (niat_id) ON DELETE CASCADE,
  batch        smallint NOT NULL CHECK (batch BETWEEN 1 AND 3),
  uploaded_by  text NOT NULL,
  uploaded_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX members_batch_idx ON extra_classes.members (batch);

CREATE TABLE extra_classes.classes (
  batch       smallint NOT NULL CHECK (batch BETWEEN 1 AND 3),
  class_date  date NOT NULL,
  present     text[] NOT NULL DEFAULT '{}',
  absent      text[] NOT NULL DEFAULT '{}',
  marked_by   text NOT NULL,
  marked_at   timestamptz NOT NULL DEFAULT now(),
  edited_by   text,
  edited_at   timestamptz,
  PRIMARY KEY (batch, class_date),
  CHECK (NOT (present && absent))
);

-- The web app reads and writes it (nothing else does).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT USAGE ON SCHEMA extra_classes TO web_svc;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA extra_classes TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP SCHEMA extra_classes CASCADE;

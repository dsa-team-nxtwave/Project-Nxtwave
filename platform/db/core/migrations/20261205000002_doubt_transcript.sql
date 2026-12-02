/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Doubt tickets are closed by logging the doubt: the SDI pastes the transcript of the conversation
-- (no interaction form). A closed ticket needs a transcript, or the short note older tickets kept.

ALTER TABLE core.doubt_tickets ADD COLUMN transcript text CHECK (transcript IS NULL OR length(transcript) <= 100000);

-- The first migration's "closed needs a resolution" check (named by Postgres), replaced by one that
-- accepts the transcript too.
DO $$
DECLARE c text;
BEGIN
  SELECT conname INTO c FROM pg_constraint
  WHERE conrelid = 'core.doubt_tickets'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%btrim(COALESCE(resolution,%' AND pg_get_constraintdef(oid) NOT LIKE '%transcript%';
  IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE core.doubt_tickets DROP CONSTRAINT %I', c); END IF;
END $$;
ALTER TABLE core.doubt_tickets ADD CONSTRAINT doubt_tickets_logged
  CHECK (status NOT IN ('resolved', 'closed') OR length(btrim(COALESCE(transcript, resolution, ''))) > 0);

-- migrate:down
ALTER TABLE core.doubt_tickets DROP CONSTRAINT doubt_tickets_logged;
UPDATE core.doubt_tickets SET resolution = 'Doubt logged (transcript)' WHERE resolution IS NULL AND status IN ('resolved', 'closed');
ALTER TABLE core.doubt_tickets ADD CHECK (status NOT IN ('resolved', 'closed') OR length(btrim(COALESCE(resolution, ''))) > 0);
ALTER TABLE core.doubt_tickets DROP COLUMN transcript;

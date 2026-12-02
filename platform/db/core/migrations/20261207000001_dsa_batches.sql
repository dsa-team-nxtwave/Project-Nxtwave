/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- DSA batches: the "DSA For placements" batch division (2 Dec 2026) puts students in three batches,
-- Titan = Batch 1, Platinum = Batch 2, Diamond = Batch 3. core.top_k already holds the Titan batch, so
-- each row now says which batch the student is in (a student is in at most one). Contests keep reading
-- Titan as batch 1. source "sheet": placed by the batch division sheet.

ALTER TABLE core.top_k ADD COLUMN batch smallint NOT NULL DEFAULT 1 CHECK (batch BETWEEN 1 AND 3);
CREATE INDEX top_k_batch_idx ON core.top_k (batch);

ALTER TABLE core.top_k DROP CONSTRAINT top_k_source_check;
ALTER TABLE core.top_k ADD CONSTRAINT top_k_source_check CHECK (source IN ('nxtone', 'nxtrank', 'sheet'));

-- Change log: added to / removed from / moved between batches, by batch name.
CREATE OR REPLACE FUNCTION core.top_k_batch_name(b smallint) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE b WHEN 1 THEN 'Titan' WHEN 2 THEN 'Platinum' WHEN 3 THEN 'Diamond' END
$$;

CREATE OR REPLACE FUNCTION core.log_top_k() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM core.write_change('top_k', 'added', NEW.niat_id, NULL, 'Batch', NULL, core.top_k_batch_name(NEW.batch), jsonb_build_object('source', NEW.source));
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    PERFORM core.write_change('top_k', 'changed', NEW.niat_id, NULL, 'Batch', core.top_k_batch_name(OLD.batch), core.top_k_batch_name(NEW.batch), jsonb_build_object('source', NEW.source));
    RETURN NEW;
  END IF;
  PERFORM core.write_change('top_k', 'removed', OLD.niat_id, NULL, 'Batch', core.top_k_batch_name(OLD.batch), NULL, '{}');
  RETURN OLD;
END $$;
DROP TRIGGER top_k_change_log ON core.top_k;
CREATE TRIGGER top_k_change_log AFTER INSERT OR DELETE ON core.top_k
  FOR EACH ROW EXECUTE FUNCTION core.log_top_k();
CREATE TRIGGER top_k_batch_change_log AFTER UPDATE OF batch ON core.top_k
  FOR EACH ROW WHEN (OLD.batch IS DISTINCT FROM NEW.batch) EXECUTE FUNCTION core.log_top_k();

-- The web app moves students between batches.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT UPDATE ON core.top_k TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP TRIGGER top_k_batch_change_log ON core.top_k;
DELETE FROM core.top_k WHERE batch <> 1;
UPDATE core.top_k SET source = 'nxtone' WHERE source = 'sheet';
ALTER TABLE core.top_k DROP CONSTRAINT top_k_source_check;
ALTER TABLE core.top_k ADD CONSTRAINT top_k_source_check CHECK (source IN ('nxtone', 'nxtrank'));
DROP INDEX core.top_k_batch_idx;
ALTER TABLE core.top_k DROP COLUMN batch;
CREATE OR REPLACE FUNCTION core.log_top_k() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM core.write_change('top_k', 'added', NEW.niat_id, NULL, 'Top K', NULL, 'Top K', jsonb_build_object('source', NEW.source));
    RETURN NEW;
  END IF;
  PERFORM core.write_change('top_k', 'removed', OLD.niat_id, NULL, 'Top K', 'Top K', NULL, '{}');
  RETURN OLD;
END $$;
DROP FUNCTION core.top_k_batch_name(smallint);

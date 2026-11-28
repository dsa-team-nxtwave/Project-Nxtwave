/*

Author : Rajveer Sharma
Date : 28 Nov 2026
@ Nxtwave

*/

-- migrate:up
-- Teams: each SDI (instructor) reports to one Senior SDI (senior instructor). The Senior SDI's Home,
-- Interactions, Top K and My team cover their team (My students stays their own), and they can message it
-- (common/auth/team.ts). Owners and admins set it on Staff & roles. NULL = not on a team.

ALTER TABLE core.staff
  ADD COLUMN senior_id bigint REFERENCES core.staff (id) ON DELETE SET NULL,
  ADD CONSTRAINT staff_senior_not_self CHECK (senior_id IS DISTINCT FROM id);
CREATE INDEX staff_senior_idx ON core.staff (senior_id) WHERE senior_id IS NOT NULL;

-- Change log: who moved whom to which team (old and new Senior SDI by name).
CREATE OR REPLACE FUNCTION core.log_staff() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM core.write_change('staff', 'added', NULL, NEW.id, NULL, NULL, NEW.name, jsonb_build_object('email', NEW.email::text));
  ELSE
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      PERFORM core.write_change('staff', 'deleted', NULL, NEW.id, NULL, NEW.name, NULL, jsonb_build_object('email', OLD.email::text));
      RETURN NULL;
    END IF;
    IF OLD.active IS DISTINCT FROM NEW.active THEN
      PERFORM core.write_change('staff', CASE WHEN NEW.active THEN 'activated' ELSE 'deactivated' END, NULL, NEW.id, 'active', OLD.active::text, NEW.active::text);
    END IF;
    IF OLD.left_on IS DISTINCT FROM NEW.left_on THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'left_on', OLD.left_on::text, NEW.left_on::text);
    END IF;
    IF OLD.name IS DISTINCT FROM NEW.name THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'name', OLD.name, NEW.name);
    END IF;
    IF OLD.email IS DISTINCT FROM NEW.email THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'email', OLD.email::text, NEW.email::text);
    END IF;
    IF OLD.password_hash IS DISTINCT FROM NEW.password_hash THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'password', NULL, NULL);
    END IF;
    IF OLD.senior_id IS DISTINCT FROM NEW.senior_id THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'senior_sdi',
        (SELECT s.name FROM core.staff s WHERE s.id = OLD.senior_id),
        (SELECT s.name FROM core.staff s WHERE s.id = NEW.senior_id));
    END IF;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER staff_change_log ON core.staff;
CREATE TRIGGER staff_change_log AFTER INSERT OR UPDATE OF active, left_on, name, email, password_hash, deleted_at, senior_id ON core.staff
  FOR EACH ROW EXECUTE FUNCTION core.log_staff();

-- migrate:down
DROP TRIGGER staff_change_log ON core.staff;
CREATE TRIGGER staff_change_log AFTER INSERT OR UPDATE OF active, left_on, name, email, password_hash, deleted_at ON core.staff
  FOR EACH ROW EXECUTE FUNCTION core.log_staff();
CREATE OR REPLACE FUNCTION core.log_staff() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM core.write_change('staff', 'added', NULL, NEW.id, NULL, NULL, NEW.name, jsonb_build_object('email', NEW.email::text));
  ELSE
    IF OLD.deleted_at IS NULL AND NEW.deleted_at IS NOT NULL THEN
      PERFORM core.write_change('staff', 'deleted', NULL, NEW.id, NULL, NEW.name, NULL, jsonb_build_object('email', OLD.email::text));
      RETURN NULL;
    END IF;
    IF OLD.active IS DISTINCT FROM NEW.active THEN
      PERFORM core.write_change('staff', CASE WHEN NEW.active THEN 'activated' ELSE 'deactivated' END, NULL, NEW.id, 'active', OLD.active::text, NEW.active::text);
    END IF;
    IF OLD.left_on IS DISTINCT FROM NEW.left_on THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'left_on', OLD.left_on::text, NEW.left_on::text);
    END IF;
    IF OLD.name IS DISTINCT FROM NEW.name THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'name', OLD.name, NEW.name);
    END IF;
    IF OLD.email IS DISTINCT FROM NEW.email THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'email', OLD.email::text, NEW.email::text);
    END IF;
    IF OLD.password_hash IS DISTINCT FROM NEW.password_hash THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'password', NULL, NULL);
    END IF;
  END IF;
  RETURN NULL;
END $$;
DROP INDEX core.staff_senior_idx;
ALTER TABLE core.staff DROP CONSTRAINT staff_senior_not_self, DROP COLUMN senior_id;

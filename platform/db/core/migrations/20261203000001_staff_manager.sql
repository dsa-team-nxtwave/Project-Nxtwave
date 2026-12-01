-- migrate:up
/*

Author : Rajveer Sharma
Date : 03 Dec 2026
@ Nxtwave

*/

-- Managers: each Senior SDI can report to one manager (an Admin or Super admin), set on Staff & roles.
-- What it changes (interaction requests):
--   * the manager's Interaction requests open on "My Senior SDIs" (their teams); "Everyone" stays
--     one click away, so no admin loses access to anything;
--   * the 48-hour escalation goes up to the manager: when a request is still inactive 48 hours after
--     its Senior SDI was told, or at once when the inactive request is a refusal waiting for that
--     Senior SDI's decision. Each manager is told once per inactive stretch. Nothing is reassigned or closed.

ALTER TABLE core.staff
  ADD COLUMN manager_id bigint REFERENCES core.staff (id) ON DELETE SET NULL,
  ADD CONSTRAINT staff_manager_not_self CHECK (manager_id IS DISTINCT FROM id);
CREATE INDEX staff_manager_idx ON core.staff (manager_id) WHERE manager_id IS NOT NULL;

-- Change log: same as 20261128000001 plus who a Senior SDI's manager is.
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
    IF OLD.manager_id IS DISTINCT FROM NEW.manager_id THEN
      PERFORM core.write_change('staff', 'changed', NULL, NEW.id, 'manager',
        (SELECT s.name FROM core.staff s WHERE s.id = OLD.manager_id),
        (SELECT s.name FROM core.staff s WHERE s.id = NEW.manager_id));
    END IF;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER staff_change_log ON core.staff;
CREATE TRIGGER staff_change_log AFTER INSERT OR UPDATE OF active, left_on, name, email, password_hash, deleted_at, senior_id, manager_id ON core.staff
  FOR EACH ROW EXECUTE FUNCTION core.log_staff();

-- Escalations: one per level (Senior SDI, then manager) per inactive stretch.
ALTER TABLE core.interaction_request_escalations
  ADD COLUMN level text NOT NULL DEFAULT 'senior' CHECK (level IN ('senior', 'manager')),
  ADD COLUMN recipient_id bigint REFERENCES core.staff (id);
UPDATE core.interaction_request_escalations SET recipient_id = senior_id;
ALTER TABLE core.interaction_request_escalations DROP CONSTRAINT interaction_request_escalations_request_id_anchor_at_key;
ALTER TABLE core.interaction_request_escalations ADD CONSTRAINT interaction_request_escalations_once UNIQUE (request_id, anchor_at, level);

CREATE OR REPLACE FUNCTION core.escalate_inactive_interaction_requests() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE
  r record;
  msg bigint;
  done integer := 0;
  who text;
BEGIN
  -- 1. Inactive for 48 hours: tell the Senior SDI (once per inactive stretch).
  FOR r IN
    SELECT ia.request_id, ia.anchor_at, q.niat_id, q.status, s.full_name, sdi.name AS sdi_name,
           CASE WHEN sen.active AND sen.left_on IS NULL AND sen.deleted_at IS NULL THEN q.senior_id END AS senior_id
    FROM core.interaction_inactive_requests(48) ia
    JOIN core.interaction_requests q ON q.id = ia.request_id
    JOIN core.students s ON s.niat_id = q.niat_id
    JOIN core.staff sdi ON sdi.id = q.sdi_id
    LEFT JOIN core.staff sen ON sen.id = q.senior_id
    WHERE NOT EXISTS (SELECT 1 FROM core.interaction_request_escalations x WHERE x.request_id = ia.request_id AND x.anchor_at = ia.anchor_at AND x.level = 'senior')
    ORDER BY ia.anchor_at
  LOOP
    msg := NULL;
    IF r.senior_id IS NOT NULL THEN
      INSERT INTO core.messages (sender_staff_id, sender_name, subject, body, priority, require_ack, also_email, audience, audience_label)
      VALUES (NULL, 'Interaction requests',
              'No action for 48 hours: ' || r.full_name || ' (' || r.niat_id || ')',
              r.full_name || ' (' || r.niat_id || ')''s interaction request with ' || r.sdi_name || ' has had no action since '
                || to_char(r.anchor_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH24:MI') || ' IST. Status: ' || core.interaction_status_label(r.status) || '.'
                || E'\n\nOpen Interaction requests in NxtOne → Inactive requests to remind ' || r.sdi_name || ' or hand it to someone else.',
              'important', false, false,
              jsonb_build_object('mode', 'people', 'ids', jsonb_build_array(r.senior_id::text), 'source', 'interaction_requests'),
              'Interaction requests (automatic)')
      RETURNING id INTO msg;
      INSERT INTO core.message_recipients (message_id, staff_id) VALUES (msg, r.senior_id);
    END IF;
    INSERT INTO core.interaction_request_escalations (request_id, anchor_at, senior_id, recipient_id, message_id, level)
    VALUES (r.request_id, r.anchor_at, r.senior_id, r.senior_id, msg, 'senior');
    done := done + 1;
  END LOOP;

  -- 2. Up to the Senior SDI's manager: still inactive 48 hours after the Senior SDI was told, or at once
  --    when it is a refusal waiting for the Senior SDI's own decision (once per inactive stretch).
  FOR r IN
    SELECT ia.request_id, ia.anchor_at, q.niat_id, q.status, s.full_name, sdi.name AS sdi_name, sen.name AS senior_name,
           x.escalated_at AS senior_told, mgr.id AS manager_id
    FROM core.interaction_inactive_requests(48) ia
    JOIN core.interaction_requests q ON q.id = ia.request_id
    JOIN core.students s ON s.niat_id = q.niat_id
    JOIN core.staff sdi ON sdi.id = q.sdi_id
    JOIN core.staff sen ON sen.id = q.senior_id
    JOIN core.staff mgr ON mgr.id = sen.manager_id AND mgr.active AND mgr.left_on IS NULL AND mgr.deleted_at IS NULL
    JOIN core.interaction_request_escalations x ON x.request_id = ia.request_id AND x.anchor_at = ia.anchor_at AND x.level = 'senior'
    WHERE (q.status = 'pending_approval' OR x.escalated_at <= now() - interval '48 hours')
      AND NOT EXISTS (SELECT 1 FROM core.interaction_request_escalations m WHERE m.request_id = ia.request_id AND m.anchor_at = ia.anchor_at AND m.level = 'manager')
    ORDER BY ia.anchor_at
  LOOP
    who := r.full_name || ' (' || r.niat_id || ')';
    INSERT INTO core.messages (sender_staff_id, sender_name, subject, body, priority, require_ack, also_email, audience, audience_label)
    VALUES (NULL, 'Interaction requests',
            CASE WHEN r.status = 'pending_approval' THEN 'Refusal waiting for ' || r.senior_name || ': ' || who
                 ELSE 'Still no action: ' || who END,
            CASE WHEN r.status = 'pending_approval'
                 THEN r.sdi_name || '''s refusal of ' || who || '''s interaction request has waited for ' || r.senior_name || '''s decision since '
                      || to_char(r.anchor_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH24:MI') || ' IST.'
                 ELSE who || '''s interaction request with ' || r.sdi_name || ' has had no action since '
                      || to_char(r.anchor_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH24:MI') || ' IST, and ' || r.senior_name || ' was told on '
                      || to_char(r.senior_told AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH24:MI') || ' IST. Status: ' || core.interaction_status_label(r.status) || '.'
            END || E'\n\nOpen Interaction requests in NxtOne → Inactive requests to follow it up.',
            'important', false, false,
            jsonb_build_object('mode', 'people', 'ids', jsonb_build_array(r.manager_id::text), 'source', 'interaction_requests'),
            'Interaction requests (automatic)')
    RETURNING id INTO msg;
    INSERT INTO core.message_recipients (message_id, staff_id) VALUES (msg, r.manager_id);
    INSERT INTO core.interaction_request_escalations (request_id, anchor_at, senior_id, recipient_id, message_id, level)
    VALUES (r.request_id, r.anchor_at, NULL, r.manager_id, msg, 'manager');
    done := done + 1;
  END LOOP;
  RETURN done;
END $$;

-- migrate:down
CREATE OR REPLACE FUNCTION core.escalate_inactive_interaction_requests() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE
  r record;
  msg bigint;
  done integer := 0;
BEGIN
  FOR r IN
    SELECT ia.request_id, ia.anchor_at, q.niat_id, q.status, s.full_name, sdi.name AS sdi_name,
           CASE WHEN sen.active AND sen.left_on IS NULL AND sen.deleted_at IS NULL THEN q.senior_id END AS senior_id
    FROM core.interaction_inactive_requests(48) ia
    JOIN core.interaction_requests q ON q.id = ia.request_id
    JOIN core.students s ON s.niat_id = q.niat_id
    JOIN core.staff sdi ON sdi.id = q.sdi_id
    LEFT JOIN core.staff sen ON sen.id = q.senior_id
    WHERE NOT EXISTS (SELECT 1 FROM core.interaction_request_escalations x WHERE x.request_id = ia.request_id AND x.anchor_at = ia.anchor_at)
    ORDER BY ia.anchor_at
  LOOP
    msg := NULL;
    IF r.senior_id IS NOT NULL THEN
      INSERT INTO core.messages (sender_staff_id, sender_name, subject, body, priority, require_ack, also_email, audience, audience_label)
      VALUES (NULL, 'Interaction requests',
              'No action for 48 hours: ' || r.full_name || ' (' || r.niat_id || ')',
              r.full_name || ' (' || r.niat_id || ')''s interaction request with ' || r.sdi_name || ' has had no action since '
                || to_char(r.anchor_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon, HH24:MI') || ' IST. Status: ' || core.interaction_status_label(r.status) || '.'
                || E'\n\nOpen Interaction requests in NxtOne → Inactive requests to remind ' || r.sdi_name || ' or hand it to someone else.',
              'important', false, false,
              jsonb_build_object('mode', 'people', 'ids', jsonb_build_array(r.senior_id::text), 'source', 'interaction_requests'),
              'Interaction requests (automatic)')
      RETURNING id INTO msg;
      INSERT INTO core.message_recipients (message_id, staff_id) VALUES (msg, r.senior_id);
    END IF;
    INSERT INTO core.interaction_request_escalations (request_id, anchor_at, senior_id, message_id) VALUES (r.request_id, r.anchor_at, r.senior_id, msg);
    done := done + 1;
  END LOOP;
  RETURN done;
END $$;
DELETE FROM core.interaction_request_escalations WHERE level = 'manager';
ALTER TABLE core.interaction_request_escalations DROP CONSTRAINT interaction_request_escalations_once;
ALTER TABLE core.interaction_request_escalations ADD CONSTRAINT interaction_request_escalations_request_id_anchor_at_key UNIQUE (request_id, anchor_at);
ALTER TABLE core.interaction_request_escalations DROP COLUMN recipient_id, DROP COLUMN level;
DROP TRIGGER staff_change_log ON core.staff;
CREATE TRIGGER staff_change_log AFTER INSERT OR UPDATE OF active, left_on, name, email, password_hash, deleted_at, senior_id ON core.staff
  FOR EACH ROW EXECUTE FUNCTION core.log_staff();
-- Back to 20261128000001's version (it must not read manager_id once the column is gone).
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
ALTER TABLE core.staff DROP CONSTRAINT staff_manager_not_self, DROP COLUMN manager_id;

-- migrate:up
/*

Author : Rajveer Sharma
Date : 01 Dec 2026
@ Nxtwave

*/

-- Interaction requests, phase 1: the request lifecycle in one place, and history that is never lost.
--   * POSTPONED status (with the new time and the reason)
--   * allowed status changes enforced by the database (the same list as ACTIONS in
--     modules/interactions/frontend/requests/lib/lifecycle.ts; a test checks the two agree)
--   * append-only histories written by triggers, so no code path can skip them:
--       interaction_request_status_history   every status change, who and why
--       interaction_request_assignments      every responsible SDI (and their Senior SDI), oldest first
--       interaction_refusal_approvals        every Not taken and the Senior SDI's decision on it
--   * cooldown exceptions (5 days after a completed interaction, unless an exception is granted)
--   * the student's own rating of a completed interaction
--   * deleting a student no longer deletes their requests (RESTRICT instead of CASCADE)
-- Existing requests are backfilled, so every history starts complete.

-- ------------------------------------------------------------------ requests: POSTPONED
ALTER TABLE core.interaction_requests DROP CONSTRAINT interaction_requests_status_check;
ALTER TABLE core.interaction_requests ADD CONSTRAINT interaction_requests_status_check
  CHECK (status IN ('requested', 'ready', 'in_progress', 'pending_approval', 'completed', 'not_taken', 'no_show', 'postponed', 'cancelled'));
ALTER TABLE core.interaction_requests
  ADD COLUMN postponed_until timestamptz,
  ADD COLUMN postpone_reason text CHECK (length(postpone_reason) <= 500),
  ADD CONSTRAINT interaction_requests_postponed_check CHECK (status <> 'postponed' OR (postponed_until IS NOT NULL AND postpone_reason IS NOT NULL));
DROP INDEX core.interaction_requests_one_open;
CREATE UNIQUE INDEX interaction_requests_one_open ON core.interaction_requests (niat_id)
  WHERE status IN ('requested', 'ready', 'in_progress', 'pending_approval', 'postponed');
CREATE INDEX interaction_requests_postponed_idx ON core.interaction_requests (postponed_until) WHERE status = 'postponed';
-- The interaction log a Taken request points at (logs.interactions.id; another service's schema, so no foreign key).
CREATE INDEX interaction_requests_interaction_idx ON core.interaction_requests (interaction_id) WHERE interaction_id IS NOT NULL;
-- History is kept: a student with requests can't be deleted (students are marked dropped instead).
ALTER TABLE core.interaction_requests DROP CONSTRAINT interaction_requests_niat_id_fkey;
ALTER TABLE core.interaction_requests ADD CONSTRAINT interaction_requests_niat_id_fkey
  FOREIGN KEY (niat_id) REFERENCES core.students (niat_id) ON DELETE RESTRICT;

-- ------------------------------------------------------------------ allowed status changes
CREATE FUNCTION core.interaction_transition_allowed(f text, t text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE f
    WHEN 'requested'        THEN t IN ('ready', 'in_progress', 'pending_approval', 'completed', 'not_taken', 'no_show', 'postponed', 'cancelled')
    WHEN 'ready'            THEN t IN ('in_progress', 'pending_approval', 'completed', 'not_taken', 'no_show', 'postponed', 'cancelled')
    WHEN 'postponed'        THEN t IN ('requested', 'ready', 'in_progress', 'pending_approval', 'completed', 'not_taken', 'no_show', 'cancelled')
    WHEN 'in_progress'      THEN t IN ('pending_approval', 'completed', 'not_taken', 'no_show', 'postponed')
    WHEN 'pending_approval' THEN t IN ('ready', 'in_progress', 'completed', 'not_taken', 'no_show')
    ELSE false  -- completed, not_taken, no_show and cancelled are final
  END
$$;

CREATE FUNCTION core.check_interaction_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'requested' THEN
      RAISE EXCEPTION 'interaction request must start as requested, not %', NEW.status USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT core.interaction_transition_allowed(OLD.status, NEW.status) THEN
      RAISE EXCEPTION 'interaction request %: % → % is not allowed', OLD.id, OLD.status, NEW.status USING ERRCODE = 'check_violation';
    END IF;
    -- Leaving POSTPONED clears the postponed time (the reason stays in the status history).
    IF NEW.status <> 'postponed' THEN
      NEW.postponed_until := NULL;
      NEW.postpone_reason := NULL;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER interaction_requests_transition BEFORE INSERT OR UPDATE OF status ON core.interaction_requests
  FOR EACH ROW EXECUTE FUNCTION core.check_interaction_transition();

-- ------------------------------------------------------------------ histories
-- Every status change. The reason comes from the app (set_config('app.request_reason', …, true)).
CREATE TABLE core.interaction_request_status_history (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id      bigint NOT NULL REFERENCES core.interaction_requests (id) ON DELETE CASCADE,
  from_status     text,                                  -- null = raised
  to_status       text NOT NULL,
  reason          text NOT NULL DEFAULT '',
  actor_staff_id  bigint REFERENCES core.staff (id),
  actor_niat_id   text,
  actor_name      text,
  actor_role      text,
  changed_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interaction_request_status_history_request_idx ON core.interaction_request_status_history (request_id, changed_at, id);

-- Every SDI who was responsible for the request, with the Senior SDI supervising at that time.
CREATE TABLE core.interaction_request_assignments (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id           bigint NOT NULL REFERENCES core.interaction_requests (id) ON DELETE CASCADE,
  sdi_id               bigint NOT NULL REFERENCES core.staff (id),
  senior_id            bigint REFERENCES core.staff (id),
  slot_id              bigint REFERENCES core.interaction_slots (id) ON DELETE SET NULL,  -- the slot booked at that time
  assigned_at          timestamptz NOT NULL DEFAULT now(),
  ended_at             timestamptz,                                                       -- null = current
  assigned_by_staff_id bigint REFERENCES core.staff (id),
  assigned_by_name     text,
  reason               text NOT NULL DEFAULT '',
  CHECK (ended_at IS NULL OR ended_at >= assigned_at)
);
CREATE UNIQUE INDEX interaction_request_assignments_current ON core.interaction_request_assignments (request_id) WHERE ended_at IS NULL;
CREATE INDEX interaction_request_assignments_request_idx ON core.interaction_request_assignments (request_id, assigned_at, id);
CREATE INDEX interaction_request_assignments_sdi_idx ON core.interaction_request_assignments (sdi_id, assigned_at DESC);

-- Every Not taken and its approval: one row per refusal (a rejected one stays when the SDI refuses again).
CREATE TABLE core.interaction_refusal_approvals (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id      bigint NOT NULL REFERENCES core.interaction_requests (id) ON DELETE CASCADE,
  sdi_id          bigint NOT NULL REFERENCES core.staff (id),       -- the responsible SDI at the time
  not_taken_kind  text NOT NULL CHECK (not_taken_kind IN ('no_show', 'unable', 'other')),
  reason          text NOT NULL,
  requested_by    bigint REFERENCES core.staff (id),
  requested_at    timestamptz NOT NULL DEFAULT now(),
  decision        text NOT NULL DEFAULT 'pending' CHECK (decision IN ('pending', 'approved', 'rejected')),
  decided_by      bigint REFERENCES core.staff (id),
  decided_at      timestamptz,
  remark          text,
  handed_to       bigint REFERENCES core.staff (id),               -- approved and handed to another SDI
  CHECK ((decision = 'pending') = (decided_at IS NULL))
);
CREATE UNIQUE INDEX interaction_refusal_approvals_one_pending ON core.interaction_refusal_approvals (request_id) WHERE decision = 'pending';
CREATE INDEX interaction_refusal_approvals_request_idx ON core.interaction_refusal_approvals (request_id, requested_at);

CREATE FUNCTION core.track_interaction_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE
  c record;
  why text := COALESCE(NULLIF(current_setting('app.request_reason', true), ''), '');
  student text := NULLIF(current_setting('app.actor_niat_id', true), '');
BEGIN
  SELECT * INTO c FROM core.change_context();
  IF TG_OP = 'INSERT' THEN
    INSERT INTO core.interaction_request_status_history (request_id, from_status, to_status, reason, actor_staff_id, actor_niat_id, actor_name, actor_role)
    VALUES (NEW.id, NULL, NEW.status, why, c.actor_staff_id, student, c.actor_name, c.actor_role);
    INSERT INTO core.interaction_request_assignments (request_id, sdi_id, senior_id, slot_id, assigned_by_staff_id, assigned_by_name, reason)
    VALUES (NEW.id, NEW.sdi_id, NEW.senior_id, NEW.slot_id, c.actor_staff_id, c.actor_name, 'Raised (the student''s POC)');
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO core.interaction_request_status_history (request_id, from_status, to_status, reason, actor_staff_id, actor_niat_id, actor_name, actor_role)
    VALUES (NEW.id, OLD.status, NEW.status, why, c.actor_staff_id, student, c.actor_name, c.actor_role);
  END IF;

  IF NEW.sdi_id IS DISTINCT FROM OLD.sdi_id THEN
    UPDATE core.interaction_request_assignments SET ended_at = now() WHERE request_id = NEW.id AND ended_at IS NULL;
    INSERT INTO core.interaction_request_assignments (request_id, sdi_id, senior_id, slot_id, assigned_by_staff_id, assigned_by_name, reason)
    VALUES (NEW.id, NEW.sdi_id, NEW.senior_id, NEW.slot_id, c.actor_staff_id, c.actor_name, COALESCE(NULLIF(why, ''), 'Handed over'));
  END IF;

  -- A Not taken waiting for approval.
  IF NEW.status = 'pending_approval' AND OLD.status IS DISTINCT FROM 'pending_approval' AND NEW.sdi_outcome = 'not_taken' THEN
    INSERT INTO core.interaction_refusal_approvals (request_id, sdi_id, not_taken_kind, reason, requested_by, requested_at)
    VALUES (NEW.id, NEW.sdi_id, NEW.not_taken_kind, NEW.sdi_reason, NEW.outcome_by, COALESCE(NEW.outcome_at, now()));
  -- A Not taken recorded by the approver themselves: approved at once, recorded all the same.
  ELSIF NEW.status IN ('not_taken', 'no_show') AND OLD.status <> 'pending_approval' THEN
    INSERT INTO core.interaction_refusal_approvals (request_id, sdi_id, not_taken_kind, reason, requested_by, requested_at, decision, decided_by, decided_at, remark)
    VALUES (NEW.id, NEW.sdi_id, COALESCE(NEW.not_taken_kind, 'other'), COALESCE(NEW.sdi_reason, ''), NEW.outcome_by, COALESCE(NEW.outcome_at, now()),
            'approved', COALESCE(NEW.approved_by, NEW.outcome_by), COALESCE(NEW.approved_at, now()), NEW.approval_reason);
  END IF;
  -- The decision on a pending Not taken.
  IF OLD.status = 'pending_approval' AND NEW.status <> 'pending_approval' THEN
    UPDATE core.interaction_refusal_approvals
    SET decision = CASE WHEN NEW.approval_status = 'rejected' THEN 'rejected' ELSE 'approved' END,
        -- approve + hand over clears the request's approval fields (it starts afresh), so fall back to the actor and their reason
        decided_by = COALESCE(NEW.approved_by, c.actor_staff_id), decided_at = COALESCE(NEW.approved_at, now()),
        remark = COALESCE(NEW.approval_reason, NULLIF(why, '')),
        handed_to = CASE WHEN NEW.sdi_id IS DISTINCT FROM OLD.sdi_id THEN NEW.sdi_id END
    WHERE request_id = NEW.id AND decision = 'pending';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER interaction_requests_track AFTER INSERT OR UPDATE ON core.interaction_requests
  FOR EACH ROW EXECUTE FUNCTION core.track_interaction_request();

-- ------------------------------------------------------------------ cooldown exceptions
-- After a completed interaction a student waits 5 days (COOLDOWN_DAYS in lifecycle.ts) before raising
-- the next request, unless a Senior SDI or an admin grants an exception. Each exception is used once.
CREATE TABLE core.interaction_cooldown_exceptions (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  niat_id             text NOT NULL REFERENCES core.students (niat_id) ON DELETE RESTRICT,
  granted_by          bigint NOT NULL REFERENCES core.staff (id),
  reason              text NOT NULL CHECK (length(btrim(reason)) >= 3 AND length(reason) <= 1000),
  granted_at          timestamptz NOT NULL DEFAULT now(),
  valid_until         timestamptz NOT NULL,
  used_by_request_id  bigint UNIQUE REFERENCES core.interaction_requests (id) ON DELETE SET NULL,
  used_at             timestamptz,
  CHECK (valid_until > granted_at),
  CHECK (used_by_request_id IS NULL OR used_at IS NOT NULL)  -- used_at stays even if that request were ever removed
);
CREATE INDEX interaction_cooldown_exceptions_open_idx ON core.interaction_cooldown_exceptions (niat_id, valid_until) WHERE used_at IS NULL;

-- ------------------------------------------------------------------ the student's rating
CREATE TABLE core.interaction_student_ratings (
  request_id  bigint PRIMARY KEY REFERENCES core.interaction_requests (id) ON DELETE CASCADE,
  niat_id     text NOT NULL REFERENCES core.students (niat_id) ON DELETE RESTRICT,
  rating      smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     text NOT NULL DEFAULT '' CHECK (length(comment) <= 1000),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interaction_student_ratings_student_idx ON core.interaction_student_ratings (niat_id, created_at DESC);

-- ------------------------------------------------------------------ change log
ALTER TABLE core.change_log DROP CONSTRAINT change_log_entity_check;
ALTER TABLE core.change_log ADD CONSTRAINT change_log_entity_check
  CHECK (entity IN ('student_assignment', 'student', 'attendance_student', 'staff_role', 'staff', 'student_account', 'curriculum', 'top_k',
                    'student_clearance', 'interaction_slot', 'interaction_request', 'interaction_feedback', 'interaction_cooldown'));

CREATE OR REPLACE FUNCTION core.interaction_status_label(s text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE s WHEN 'requested' THEN 'Requested' WHEN 'ready' THEN 'Ready' WHEN 'in_progress' THEN 'In progress'
                WHEN 'pending_approval' THEN 'Pending approval' WHEN 'completed' THEN 'Completed' WHEN 'not_taken' THEN 'Not taken'
                WHEN 'no_show' THEN 'No-show' WHEN 'postponed' THEN 'Postponed' WHEN 'cancelled' THEN 'Cancelled' ELSE s END
$$;

CREATE FUNCTION core.log_interaction_cooldown() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM core.write_change('interaction_cooldown', 'granted', NEW.niat_id, NEW.granted_by, 'Cooldown exception', NULL,
      'Until ' || to_char(NEW.valid_until AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH24:MI'), jsonb_build_object('exception_id', NEW.id, 'reason', NEW.reason));
  ELSIF NEW.used_at IS NOT NULL AND OLD.used_at IS NULL THEN
    PERFORM core.write_change('interaction_cooldown', 'used', NEW.niat_id, NEW.granted_by, 'Cooldown exception', NULL, 'Used',
      jsonb_build_object('exception_id', NEW.id, 'request_id', NEW.used_by_request_id));
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER interaction_cooldown_change_log AFTER INSERT OR UPDATE ON core.interaction_cooldown_exceptions
  FOR EACH ROW EXECUTE FUNCTION core.log_interaction_cooldown();

-- ------------------------------------------------------------------ backfill (existing requests)
INSERT INTO core.interaction_request_status_history (request_id, from_status, to_status, reason, changed_at)
SELECT id, NULL, status, 'Recorded before status history existed', COALESCE(closed_at, outcome_at, started_at, ready_at, requested_at)
FROM core.interaction_requests ORDER BY id;
INSERT INTO core.interaction_request_assignments (request_id, sdi_id, senior_id, slot_id, assigned_at, reason)
SELECT id, sdi_id, senior_id, slot_id, requested_at, 'Recorded before assignment history existed'
FROM core.interaction_requests ORDER BY id;
INSERT INTO core.interaction_refusal_approvals (request_id, sdi_id, not_taken_kind, reason, requested_by, requested_at, decision, decided_by, decided_at, remark)
SELECT id, sdi_id, COALESCE(not_taken_kind, 'other'), COALESCE(sdi_reason, ''), outcome_by, COALESCE(outcome_at, requested_at),
       approval_status, CASE WHEN approval_status <> 'pending' THEN approved_by END,
       CASE WHEN approval_status <> 'pending' THEN COALESCE(approved_at, outcome_at, requested_at) END, approval_reason
FROM core.interaction_requests WHERE sdi_outcome = 'not_taken' AND approval_status IS NOT NULL ORDER BY id;

-- ------------------------------------------------------------------ access
-- The web app reads the histories but never edits them (the triggers write them as the owner);
-- platform/db/setup/service_roles.sql repeats this on every run.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT SELECT ON core.interaction_request_status_history, core.interaction_request_assignments, core.interaction_refusal_approvals TO web_svc;
    REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON core.interaction_request_status_history, core.interaction_request_assignments,
      core.interaction_refusal_approvals FROM web_svc;
    GRANT SELECT, INSERT, UPDATE ON core.interaction_cooldown_exceptions, core.interaction_student_ratings TO web_svc;
    GRANT USAGE, SELECT ON SEQUENCE core.interaction_cooldown_exceptions_id_seq TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP TRIGGER interaction_cooldown_change_log ON core.interaction_cooldown_exceptions;
DROP FUNCTION core.log_interaction_cooldown();
DROP TABLE core.interaction_student_ratings;
DROP TABLE core.interaction_cooldown_exceptions;
DROP TRIGGER interaction_requests_track ON core.interaction_requests;
DROP FUNCTION core.track_interaction_request();
DROP TABLE core.interaction_refusal_approvals;
DROP TABLE core.interaction_request_assignments;
DROP TABLE core.interaction_request_status_history;
DROP TRIGGER interaction_requests_transition ON core.interaction_requests;
DROP FUNCTION core.check_interaction_transition();
DROP FUNCTION core.interaction_transition_allowed(text, text);
-- Postponed requests go back to waiting (the old states have no POSTPONED).
UPDATE core.interaction_requests SET status = 'requested' WHERE status = 'postponed';
DROP INDEX core.interaction_requests_interaction_idx;
DROP INDEX core.interaction_requests_postponed_idx;
DROP INDEX core.interaction_requests_one_open;
CREATE UNIQUE INDEX interaction_requests_one_open ON core.interaction_requests (niat_id)
  WHERE status IN ('requested', 'ready', 'in_progress', 'pending_approval');
ALTER TABLE core.interaction_requests DROP CONSTRAINT interaction_requests_postponed_check, DROP COLUMN postpone_reason, DROP COLUMN postponed_until;
ALTER TABLE core.interaction_requests DROP CONSTRAINT interaction_requests_status_check;
ALTER TABLE core.interaction_requests ADD CONSTRAINT interaction_requests_status_check
  CHECK (status IN ('requested', 'ready', 'in_progress', 'pending_approval', 'completed', 'not_taken', 'no_show', 'cancelled'));
ALTER TABLE core.interaction_requests DROP CONSTRAINT interaction_requests_niat_id_fkey;
ALTER TABLE core.interaction_requests ADD CONSTRAINT interaction_requests_niat_id_fkey
  FOREIGN KEY (niat_id) REFERENCES core.students (niat_id) ON DELETE CASCADE;
CREATE OR REPLACE FUNCTION core.interaction_status_label(s text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE s WHEN 'requested' THEN 'Requested' WHEN 'ready' THEN 'Ready' WHEN 'in_progress' THEN 'In progress'
                WHEN 'pending_approval' THEN 'Pending approval' WHEN 'completed' THEN 'Completed' WHEN 'not_taken' THEN 'Not taken'
                WHEN 'no_show' THEN 'No-show' WHEN 'cancelled' THEN 'Cancelled' ELSE s END
$$;
DELETE FROM core.change_log WHERE entity = 'interaction_cooldown';
ALTER TABLE core.change_log DROP CONSTRAINT change_log_entity_check;
ALTER TABLE core.change_log ADD CONSTRAINT change_log_entity_check
  CHECK (entity IN ('student_assignment', 'student', 'attendance_student', 'staff_role', 'staff', 'student_account', 'curriculum', 'top_k',
                    'student_clearance', 'interaction_slot', 'interaction_request', 'interaction_feedback'));

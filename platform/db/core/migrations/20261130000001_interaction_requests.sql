/*

Author : Rajveer Sharma
Date : 30 Nov 2026
@ Nxtwave

*/

-- migrate:up
-- Interaction requests: a student raises a request for an interaction with their POC (their current
-- instructor in core.student_assignments), either in one of the POC's slots or in the open queue.
-- The POC starts it and records Taken (by logging the interaction) or Not taken (with a reason); the
-- POC's Senior SDI (core.staff.senior_id, copied onto the request when it is raised) approves or
-- rejects that outcome, and can send the student performance feedback.
-- Students may raise requests only when an admin has marked them Fee paid AND Approved
-- (core.student_clearance; no row = not cleared). Written by the web app only
-- (modules/interactions/frontend/requests). Every change is written to core.change_log by the triggers
-- below; each request also keeps its own history in core.interaction_request_events.

-- ------------------------------------------------------------------ clearance
CREATE TABLE core.student_clearance (
  niat_id     text PRIMARY KEY REFERENCES core.students (niat_id) ON DELETE CASCADE,
  fee_paid    boolean NOT NULL DEFAULT false,
  approved    boolean NOT NULL DEFAULT false,
  updated_by  text NOT NULL DEFAULT '',
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ slots
-- A time window a POC (host) takes requests in, on one date in IST. One host's live slots never overlap.
CREATE TABLE core.interaction_slots (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  host_staff_id  bigint NOT NULL REFERENCES core.staff (id),
  slot_date      date NOT NULL,
  start_time     time NOT NULL,
  end_time       time NOT NULL,
  capacity       smallint NOT NULL CHECK (capacity BETWEEN 1 AND 50),
  booked_count   smallint NOT NULL DEFAULT 0,
  status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'full', 'closed', 'cancelled')),
  created_by     bigint REFERENCES core.staff (id),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (end_time > start_time),
  CHECK (booked_count BETWEEN 0 AND capacity),
  CONSTRAINT interaction_slots_no_overlap EXCLUDE USING gist (
    host_staff_id WITH =,
    tsrange(slot_date + start_time, slot_date + end_time) WITH &&
  ) WHERE (status <> 'cancelled')
);
CREATE INDEX interaction_slots_host_date_idx ON core.interaction_slots (host_staff_id, slot_date);
CREATE TRIGGER interaction_slots_updated_at BEFORE UPDATE ON core.interaction_slots
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- ------------------------------------------------------------------ requests
CREATE TABLE core.interaction_requests (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  niat_id          text NOT NULL REFERENCES core.students (niat_id) ON DELETE CASCADE,
  slot_id          bigint REFERENCES core.interaction_slots (id) ON DELETE SET NULL,  -- null = open queue
  sdi_id           bigint NOT NULL REFERENCES core.staff (id),  -- the POC who takes it (copied when raised; changes on reassignment)
  senior_id        bigint REFERENCES core.staff (id),           -- that POC's Senior SDI (null = admins approve)
  level            smallint,                                    -- the student's level when raised
  student_note     text NOT NULL DEFAULT '' CHECK (length(student_note) <= 1000),
  status           text NOT NULL DEFAULT 'requested'
                   CHECK (status IN ('requested', 'ready', 'in_progress', 'pending_approval', 'completed', 'not_taken', 'no_show', 'cancelled')),
  sdi_outcome      text CHECK (sdi_outcome IN ('taken', 'not_taken')),
  sdi_reason       text,
  not_taken_kind   text CHECK (not_taken_kind IN ('no_show', 'unable', 'other')),
  interaction_id   text,                                        -- logs.interactions.id when Taken
  started_by       bigint REFERENCES core.staff (id),
  outcome_by       bigint REFERENCES core.staff (id),
  outcome_at       timestamptz,
  approval_status  text CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approval_reason  text,
  approved_by      bigint REFERENCES core.staff (id),
  approved_at      timestamptz,
  requested_at     timestamptz NOT NULL DEFAULT now(),
  ready_at         timestamptz,
  started_at       timestamptz,
  closed_at        timestamptz,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (sdi_outcome IS DISTINCT FROM 'not_taken' OR length(btrim(COALESCE(sdi_reason, ''))) >= 10),
  CHECK (sdi_outcome IS DISTINCT FROM 'taken' OR interaction_id IS NOT NULL),
  CHECK (status <> 'pending_approval' OR (sdi_outcome IS NOT NULL AND approval_status = 'pending'))
);
-- At most one open request per student.
CREATE UNIQUE INDEX interaction_requests_one_open ON core.interaction_requests (niat_id)
  WHERE status IN ('requested', 'ready', 'in_progress', 'pending_approval');
CREATE INDEX interaction_requests_status_idx ON core.interaction_requests (status, requested_at DESC);
CREATE INDEX interaction_requests_sdi_idx ON core.interaction_requests (sdi_id, status);
CREATE INDEX interaction_requests_senior_idx ON core.interaction_requests (senior_id, status, approval_status);
CREATE INDEX interaction_requests_requested_idx ON core.interaction_requests (requested_at DESC);
CREATE INDEX interaction_requests_student_idx ON core.interaction_requests (niat_id, requested_at DESC);
CREATE INDEX interaction_requests_slot_idx ON core.interaction_requests (slot_id) WHERE slot_id IS NOT NULL;
CREATE TRIGGER interaction_requests_updated_at BEFORE UPDATE ON core.interaction_requests
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- 1 to 5 Question Bank subtopics per request. Names are copied so history reads right after a rename;
-- the link is cleared (not blocked) if the Question Bank ever deletes the subtopic with its level.
CREATE TABLE core.interaction_request_topics (
  request_id   bigint NOT NULL REFERENCES core.interaction_requests (id) ON DELETE CASCADE,
  position     smallint NOT NULL CHECK (position BETWEEN 1 AND 5),
  subtopic_id  text REFERENCES core.curriculum_subtopics (id) ON DELETE SET NULL,
  level        smallint NOT NULL,
  topic        text NOT NULL,
  subtopic     text NOT NULL,
  PRIMARY KEY (request_id, position)
);
CREATE INDEX interaction_request_topics_subtopic_idx ON core.interaction_request_topics (subtopic_id);

-- Each request's history: notes, outcomes, approvals, reassignments, status changes.
-- internal = staff only (never sent to the student).
CREATE TABLE core.interaction_request_events (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id       bigint NOT NULL REFERENCES core.interaction_requests (id) ON DELETE CASCADE,
  author_staff_id  bigint REFERENCES core.staff (id),
  author_niat_id   text,
  author_name      text NOT NULL,
  author_role      text NOT NULL,
  kind             text NOT NULL CHECK (kind IN ('note', 'status', 'sdi_outcome', 'approval', 'feedback', 'reassignment')),
  message          text NOT NULL DEFAULT '' CHECK (length(message) <= 2000),
  internal         boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (author_staff_id IS NOT NULL OR author_niat_id IS NOT NULL)
);
CREATE INDEX interaction_request_events_request_idx ON core.interaction_request_events (request_id, created_at);

-- Performance feedback: student_message goes to the student; internal_note never does.
CREATE TABLE core.interaction_feedback (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id       bigint NOT NULL REFERENCES core.interaction_requests (id) ON DELETE CASCADE,
  niat_id          text NOT NULL REFERENCES core.students (niat_id) ON DELETE CASCADE,
  author_staff_id  bigint NOT NULL REFERENCES core.staff (id),
  tag              text NOT NULL CHECK (tag IN ('needs_support', 'on_track', 'strong')),
  student_message  text NOT NULL CHECK (btrim(student_message) <> '' AND length(student_message) <= 2000),
  internal_note    text NOT NULL DEFAULT '' CHECK (length(internal_note) <= 2000),
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interaction_feedback_student_idx ON core.interaction_feedback (niat_id, created_at DESC);
CREATE INDEX interaction_feedback_request_idx ON core.interaction_feedback (request_id);

-- ------------------------------------------------------------------ change log
ALTER TABLE core.change_log DROP CONSTRAINT change_log_entity_check;
ALTER TABLE core.change_log ADD CONSTRAINT change_log_entity_check
  CHECK (entity IN ('student_assignment', 'student', 'attendance_student', 'staff_role', 'staff', 'student_account', 'curriculum', 'top_k',
                    'student_clearance', 'interaction_slot', 'interaction_request', 'interaction_feedback'));

CREATE FUNCTION core.log_student_clearance() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.fee_paid THEN PERFORM core.write_change('student_clearance', 'updated', NEW.niat_id, NULL, 'Fee paid', 'No', 'Yes', '{}'); END IF;
    IF NEW.approved THEN PERFORM core.write_change('student_clearance', 'updated', NEW.niat_id, NULL, 'Approved for interactions', 'No', 'Yes', '{}'); END IF;
    RETURN NEW;
  END IF;
  IF NEW.fee_paid IS DISTINCT FROM OLD.fee_paid THEN
    PERFORM core.write_change('student_clearance', 'updated', NEW.niat_id, NULL, 'Fee paid',
      CASE WHEN OLD.fee_paid THEN 'Yes' ELSE 'No' END, CASE WHEN NEW.fee_paid THEN 'Yes' ELSE 'No' END, '{}');
  END IF;
  IF NEW.approved IS DISTINCT FROM OLD.approved THEN
    PERFORM core.write_change('student_clearance', 'updated', NEW.niat_id, NULL, 'Approved for interactions',
      CASE WHEN OLD.approved THEN 'Yes' ELSE 'No' END, CASE WHEN NEW.approved THEN 'Yes' ELSE 'No' END, '{}');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER student_clearance_change_log AFTER INSERT OR UPDATE ON core.student_clearance
  FOR EACH ROW EXECUTE FUNCTION core.log_student_clearance();

CREATE FUNCTION core.log_interaction_slot() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE
  label text := to_char(NEW.slot_date, 'DD Mon YYYY') || ' ' || to_char(NEW.start_time, 'HH24:MI') || '–' || to_char(NEW.end_time, 'HH24:MI');
  detail jsonb := jsonb_build_object('slot_id', NEW.id, 'capacity', NEW.capacity);
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM core.write_change('interaction_slot', 'added', NULL, NEW.host_staff_id, 'slot', NULL, label, detail);
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('cancelled', 'closed') THEN
    PERFORM core.write_change('interaction_slot', NEW.status, NULL, NEW.host_staff_id, 'slot', label, NULL, detail);
  ELSIF (NEW.slot_date, NEW.start_time, NEW.end_time, NEW.capacity, NEW.host_staff_id)
        IS DISTINCT FROM (OLD.slot_date, OLD.start_time, OLD.end_time, OLD.capacity, OLD.host_staff_id) THEN
    PERFORM core.write_change('interaction_slot', 'updated', NULL, NEW.host_staff_id, 'slot',
      to_char(OLD.slot_date, 'DD Mon YYYY') || ' ' || to_char(OLD.start_time, 'HH24:MI') || '–' || to_char(OLD.end_time, 'HH24:MI') || ' (' || OLD.capacity || ')',
      label || ' (' || NEW.capacity || ')', detail);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER interaction_slots_change_log AFTER INSERT OR UPDATE ON core.interaction_slots
  FOR EACH ROW EXECUTE FUNCTION core.log_interaction_slot();

-- How a request's state reads in the change log (the app's staff wording).
CREATE FUNCTION core.interaction_status_label(s text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE s WHEN 'requested' THEN 'Requested' WHEN 'ready' THEN 'Ready' WHEN 'in_progress' THEN 'In progress'
                WHEN 'pending_approval' THEN 'Pending approval' WHEN 'completed' THEN 'Completed' WHEN 'not_taken' THEN 'Not taken'
                WHEN 'no_show' THEN 'No-show' WHEN 'cancelled' THEN 'Cancelled' ELSE s END
$$;

CREATE FUNCTION core.log_interaction_request() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
DECLARE detail jsonb := jsonb_build_object('request_id', NEW.id, 'outcome', NEW.sdi_outcome, 'approval', NEW.approval_status);
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM core.write_change('interaction_request', 'raised', NEW.niat_id, NEW.sdi_id, 'Interaction request', NULL, core.interaction_status_label(NEW.status), detail);
    RETURN NEW;
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM core.write_change('interaction_request', 'status', NEW.niat_id, NEW.sdi_id, 'Interaction request',
      core.interaction_status_label(OLD.status), core.interaction_status_label(NEW.status), detail);
  END IF;
  IF NEW.sdi_id IS DISTINCT FROM OLD.sdi_id THEN
    PERFORM core.write_change('interaction_request', 'reassigned', NEW.niat_id, NEW.sdi_id, 'POC',
      (SELECT name FROM core.staff WHERE id = OLD.sdi_id), (SELECT name FROM core.staff WHERE id = NEW.sdi_id), detail);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER interaction_requests_change_log AFTER INSERT OR UPDATE ON core.interaction_requests
  FOR EACH ROW EXECUTE FUNCTION core.log_interaction_request();

-- Notes change nothing on the request row, so they get their own entry (the message stays in the request's history).
CREATE FUNCTION core.log_interaction_request_note() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  PERFORM core.write_change('interaction_request', 'note added', (SELECT niat_id FROM core.interaction_requests WHERE id = NEW.request_id),
    NEW.author_staff_id, 'note', NULL, CASE WHEN NEW.internal THEN 'internal note' ELSE 'note' END,
    jsonb_build_object('request_id', NEW.request_id));
  RETURN NEW;
END $$;
CREATE TRIGGER interaction_request_events_change_log AFTER INSERT ON core.interaction_request_events
  FOR EACH ROW WHEN (NEW.kind = 'note') EXECUTE FUNCTION core.log_interaction_request_note();

CREATE FUNCTION core.log_interaction_feedback() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, core AS $$
BEGIN
  PERFORM core.write_change('interaction_feedback', 'added', NEW.niat_id, NEW.author_staff_id, 'performance', NULL, NEW.tag,
    jsonb_build_object('request_id', NEW.request_id));
  RETURN NEW;
END $$;
CREATE TRIGGER interaction_feedback_change_log AFTER INSERT ON core.interaction_feedback
  FOR EACH ROW EXECUTE FUNCTION core.log_interaction_feedback();

-- The web app reads and writes all of it (platform/db/setup/service_roles.sql grants the same on every run).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON core.student_clearance, core.interaction_slots, core.interaction_requests,
      core.interaction_request_topics, core.interaction_request_events, core.interaction_feedback TO web_svc;
    GRANT USAGE, SELECT ON SEQUENCE core.interaction_slots_id_seq, core.interaction_requests_id_seq,
      core.interaction_request_events_id_seq, core.interaction_feedback_id_seq TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP TRIGGER interaction_feedback_change_log ON core.interaction_feedback;
DROP TRIGGER interaction_request_events_change_log ON core.interaction_request_events;
DROP TRIGGER interaction_requests_change_log ON core.interaction_requests;
DROP TRIGGER interaction_slots_change_log ON core.interaction_slots;
DROP TRIGGER student_clearance_change_log ON core.student_clearance;
DROP FUNCTION core.log_interaction_feedback();
DROP FUNCTION core.log_interaction_request_note();
DROP FUNCTION core.log_interaction_request();
DROP FUNCTION core.interaction_status_label(text);
DROP FUNCTION core.log_interaction_slot();
DROP FUNCTION core.log_student_clearance();
DROP TABLE core.interaction_feedback;
DROP TABLE core.interaction_request_events;
DROP TABLE core.interaction_request_topics;
DROP TABLE core.interaction_requests;
DROP TABLE core.interaction_slots;
DROP TABLE core.student_clearance;
DELETE FROM core.change_log WHERE entity IN ('student_clearance', 'interaction_slot', 'interaction_request', 'interaction_feedback');
ALTER TABLE core.change_log DROP CONSTRAINT change_log_entity_check;
ALTER TABLE core.change_log ADD CONSTRAINT change_log_entity_check
  CHECK (entity IN ('student_assignment', 'student', 'attendance_student', 'staff_role', 'staff', 'student_account', 'curriculum', 'top_k'));

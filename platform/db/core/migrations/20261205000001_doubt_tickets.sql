/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Doubt tickets (docs/DOUBT_TICKETS_PLAN.md): a student raises a DSA doubt as a ticket (#DSA10001 …);
-- every SDI of the student's hall (core.hall_staff) sees it, any of them accepts and starts it, and
-- closes it; the student confirms (or says they're still stuck). One ticket in progress per SDI.
-- Written by the web app only (modules/interactions/frontend/doubts); each ticket keeps its own history
-- in core.doubt_ticket_events.

-- ------------------------------------------------------------------ who works in which hall
-- Instructors and support instructors of a hall (the hall sheet). Hall names as in core.students.hall.
CREATE TABLE core.hall_staff (
  college     text NOT NULL REFERENCES core.colleges (code),
  hall        text NOT NULL CHECK (btrim(hall) <> ''),
  staff_id    bigint NOT NULL REFERENCES core.staff (id) ON DELETE CASCADE,
  kind        text NOT NULL DEFAULT 'instructor' CHECK (kind IN ('instructor', 'support')),
  added_by    text NOT NULL DEFAULT '',
  added_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (college, hall, staff_id)
);
CREATE INDEX hall_staff_staff_idx ON core.hall_staff (staff_id);

-- ------------------------------------------------------------------ tickets
-- The id is the ticket number: #DSA + id, so it starts at 10001 and never repeats.
CREATE TABLE core.doubt_tickets (
  id              bigint GENERATED ALWAYS AS IDENTITY (START WITH 10001) PRIMARY KEY,
  niat_id         text NOT NULL REFERENCES core.students (niat_id) ON DELETE CASCADE,
  college         text NOT NULL,                       -- copied when raised
  hall            text NOT NULL,
  level           smallint,
  topic           text NOT NULL CHECK (btrim(topic) <> ''),
  subtopic        text,
  question        text NOT NULL CHECK (length(btrim(question)) BETWEEN 10 AND 2000),
  link            text CHECK (link IS NULL OR length(link) <= 500),
  status          text NOT NULL DEFAULT 'open'
                  CHECK (status IN ('open', 'accepted', 'in_progress', 'resolved', 'closed', 'cancelled')),
  sdi_id          bigint REFERENCES core.staff (id),   -- who holds it (accepted onwards)
  resolution      text CHECK (resolution IS NULL OR length(resolution) <= 2000),
  interaction_id  text,                                -- logs.interactions.id when closed by logging one
  student_ack     text CHECK (student_ack IN ('cleared', 'still_stuck')),
  raised_at       timestamptz NOT NULL DEFAULT now(),
  accepted_at     timestamptz,
  started_at      timestamptz,
  resolved_at     timestamptz,
  closed_at       timestamptz,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'open' OR sdi_id IS NULL),
  CHECK (status NOT IN ('accepted', 'in_progress', 'resolved', 'closed') OR sdi_id IS NOT NULL),
  CHECK (status NOT IN ('resolved', 'closed') OR length(btrim(COALESCE(resolution, ''))) > 0)
);
-- One ticket in progress per SDI at a time.
CREATE UNIQUE INDEX doubt_tickets_one_in_progress ON core.doubt_tickets (sdi_id) WHERE status = 'in_progress';
CREATE INDEX doubt_tickets_hall_idx ON core.doubt_tickets (college, hall, status);
CREATE INDEX doubt_tickets_sdi_idx ON core.doubt_tickets (sdi_id, status);
CREATE INDEX doubt_tickets_student_idx ON core.doubt_tickets (niat_id, raised_at DESC);
CREATE INDEX doubt_tickets_status_idx ON core.doubt_tickets (status, raised_at DESC);
CREATE TRIGGER doubt_tickets_updated_at BEFORE UPDATE ON core.doubt_tickets
  FOR EACH ROW EXECUTE FUNCTION core.set_updated_at();

-- Each ticket's history, oldest first. A student or a staff member did it.
CREATE TABLE core.doubt_ticket_events (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id        bigint NOT NULL REFERENCES core.doubt_tickets (id) ON DELETE CASCADE,
  kind             text NOT NULL CHECK (kind IN ('raised', 'accepted', 'started', 'rejected', 'resolved', 'cleared', 'still_stuck', 'cancelled')),
  actor_staff_id   bigint REFERENCES core.staff (id),
  actor_niat_id    text,
  actor_name       text NOT NULL,
  message          text NOT NULL DEFAULT '' CHECK (length(message) <= 2000),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (actor_staff_id IS NOT NULL OR actor_niat_id IS NOT NULL)
);
CREATE INDEX doubt_ticket_events_ticket_idx ON core.doubt_ticket_events (ticket_id, created_at);

-- The web app reads and writes all of it.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON core.hall_staff, core.doubt_tickets, core.doubt_ticket_events TO web_svc;
    GRANT USAGE, SELECT ON SEQUENCE core.doubt_tickets_id_seq, core.doubt_ticket_events_id_seq TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP TABLE core.doubt_ticket_events;
DROP TABLE core.doubt_tickets;
DROP TABLE core.hall_staff;

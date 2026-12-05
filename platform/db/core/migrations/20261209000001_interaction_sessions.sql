/*

Author : soumya ranjan sahoo
Date : 05 Dec 2026
@ Nxtwave

*/

-- migrate:up
-- Interaction sessions: Start Interaction on the Log Interaction page opens one (ONGOING), saving the log
-- completes it (COMPLETED, with the log's id) and Cancel ends it without a log (CANCELLED). An instructor is
-- Busy exactly while they have an ONGOING session; nothing else stores availability. Every time is the
-- database clock. Only adds a table: no existing table or row is changed, and old interactions get no times.
-- Written by the web app only (modules/interactions/frontend/sessions); read by Instructor Status.

CREATE TABLE core.interaction_sessions (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  staff_id         bigint NOT NULL REFERENCES core.staff (id),
  niat_id          text NOT NULL,
  college          text NOT NULL DEFAULT '',            -- the student's college and hall when it started
  hall             text NOT NULL DEFAULT '',
  request_id       bigint,                              -- started from an interaction request
  status           text NOT NULL DEFAULT 'ONGOING' CHECK (status IN ('ONGOING', 'COMPLETED', 'CANCELLED')),
  started_at       timestamptz NOT NULL DEFAULT now(),
  ended_at         timestamptz,
  duration_seconds integer GENERATED ALWAYS AS (CASE WHEN ended_at IS NULL THEN NULL ELSE GREATEST(0, floor(extract(epoch FROM ended_at - started_at)))::integer END) STORED,
  -- The id the saved log uses (logs.interactions.id), reserved at Start: a repeated save sends the same
  -- id, which the interactions table refuses twice, so one session is never two logs.
  interaction_id   text NOT NULL UNIQUE,
  ended_by         bigint REFERENCES core.staff (id),
  cancel_reason    text NOT NULL DEFAULT '',
  CONSTRAINT interaction_sessions_ended CHECK ((status = 'ONGOING') = (ended_at IS NULL))
);

-- One ongoing interaction per instructor, across colleges: a second Start (double click, other tab or
-- device) is refused by the database.
CREATE UNIQUE INDEX interaction_sessions_one_ongoing ON core.interaction_sessions (staff_id) WHERE status = 'ONGOING';
CREATE INDEX interaction_sessions_college_started_idx ON core.interaction_sessions (college, started_at);

-- The web app reads and writes it; nobody deletes (history is kept).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT SELECT, INSERT, UPDATE ON core.interaction_sessions TO web_svc;
    GRANT USAGE, SELECT ON SEQUENCE core.interaction_sessions_id_seq TO web_svc;
  END IF;
END $$;

-- migrate:down
DROP TABLE core.interaction_sessions;

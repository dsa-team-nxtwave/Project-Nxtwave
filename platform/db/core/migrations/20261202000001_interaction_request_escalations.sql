-- migrate:up
/*

Author : Rajveer Sharma
Date : 02 Dec 2026
@ Nxtwave

*/

-- Interaction requests, phase 4: 48-hour inactivity escalation to the Senior SDI.
--
-- An open request is INACTIVE when nothing has happened on it for 48 hours. The clock starts at the
-- latest of: when it was raised; its last status change made by staff (a student checking in doesn't
-- count); when it was last handed to someone; the current SDI's last note on it; and, for a booked
-- slot or a postponed request, the appointment time itself (so a slot booked for next week is never
-- "inactive" before it is due).
--
-- core.escalate_inactive_interaction_requests() messages the request's Senior SDI once per inactive
-- stretch (Messages inbox, from "Interaction requests") and records it. It never reassigns or closes
-- anything. It is run by pg_cron every 15 minutes: scheduled below when pg_cron is already enabled,
-- otherwise enable it in Supabase (Database → Extensions → pg_cron) and run the cron.schedule line at
-- the end of this file once.

CREATE FUNCTION core.interaction_inactive_requests(p_hours integer DEFAULT 48)
RETURNS TABLE (request_id bigint, anchor_at timestamptz, due_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, core AS $$
  SELECT q.id, a.anchor, a.anchor + make_interval(hours => p_hours)
  FROM core.interaction_requests q
  LEFT JOIN core.interaction_slots sl ON sl.id = q.slot_id
  CROSS JOIN LATERAL (
    SELECT GREATEST(
      q.requested_at,
      (SELECT max(h.changed_at) FROM core.interaction_request_status_history h WHERE h.request_id = q.id AND h.actor_niat_id IS NULL),
      (SELECT max(asg.assigned_at) FROM core.interaction_request_assignments asg WHERE asg.request_id = q.id),
      (SELECT max(e.created_at) FROM core.interaction_request_events e WHERE e.request_id = q.id AND e.author_staff_id = q.sdi_id),
      CASE WHEN sl.id IS NOT NULL THEN (sl.slot_date + sl.start_time) AT TIME ZONE 'Asia/Kolkata' END,
      CASE WHEN q.status = 'postponed' THEN q.postponed_until END
    ) AS anchor
  ) a
  WHERE q.status IN ('requested', 'ready', 'in_progress', 'pending_approval', 'postponed')
    AND a.anchor + make_interval(hours => p_hours) <= now()
$$;

-- One row per escalation: a request is escalated once per inactive stretch (anchor_at); any new
-- activity moves the anchor, so it can be escalated again after another 48 hours.
CREATE TABLE core.interaction_request_escalations (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id    bigint NOT NULL REFERENCES core.interaction_requests (id) ON DELETE CASCADE,
  anchor_at     timestamptz NOT NULL,
  senior_id     bigint REFERENCES core.staff (id),              -- who was told (null: no Senior SDI, admins see it in their list)
  message_id    bigint REFERENCES core.messages (id) ON DELETE SET NULL,
  escalated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, anchor_at)
);
CREATE INDEX interaction_request_escalations_request_idx ON core.interaction_request_escalations (request_id, escalated_at DESC);

CREATE FUNCTION core.escalate_inactive_interaction_requests() RETURNS integer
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
REVOKE ALL ON FUNCTION core.escalate_inactive_interaction_requests() FROM PUBLIC;
REVOKE ALL ON FUNCTION core.interaction_inactive_requests(integer) FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'web_svc') THEN
    GRANT EXECUTE ON FUNCTION core.interaction_inactive_requests(integer) TO web_svc;
    GRANT SELECT ON core.interaction_request_escalations TO web_svc;
  END IF;
  -- Schedule the check every 15 minutes when pg_cron is enabled (Supabase: Database → Extensions).
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    EXECUTE $cron$SELECT cron.schedule('interaction-request-escalations', '*/15 * * * *', 'SELECT core.escalate_inactive_interaction_requests()')$cron$;
  END IF;
END $$;

-- If pg_cron wasn't enabled when this ran: enable it, then run once
--   SELECT cron.schedule('interaction-request-escalations', '*/15 * * * *', 'SELECT core.escalate_inactive_interaction_requests()');

-- migrate:down
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    EXECUTE $cron$SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'interaction-request-escalations'$cron$;
  END IF;
END $$;
DROP FUNCTION core.escalate_inactive_interaction_requests();
DROP TABLE core.interaction_request_escalations;
DROP FUNCTION core.interaction_inactive_requests(integer);
